import type {
  Observation,
  ObservationMessage,
} from "@/features/monitor/protocol";
import { type Vitals, applyMessage } from "@/features/monitor/vitals";

/**
 * - `connecting`: no data yet on this connection attempt (first load).
 * - `live`: data arrived within the last `STALE_AFTER_MS`.
 * - `stale`: the socket is open but nothing arrived for `STALE_AFTER_MS`.
 * - `reconnecting`: the socket dropped after data had flowed; retrying.
 * - `offline`: the gateway reports it cannot reach the monitor.
 */
export type FeedStatus =
  "connecting" | "live" | "stale" | "reconnecting" | "offline";

export interface FeedSnapshot {
  status: FeedStatus;
  vitals: Vitals;
  /** Whether any reading has ever arrived on this feed. */
  hasData: boolean;
  /** Epoch ms of the last message from the gateway. */
  lastMessageAt: number | null;
  /** When the next reconnect attempt fires, while waiting for one. */
  retryAt: number | null;
}

/** The gateway relays about once a second; 10 s of silence is a lost signal. */
export const STALE_AFTER_MS = 10_000;
const MAX_BACKOFF_MS = 15_000;
/** Keeps the socket through a quick remount (StrictMode, config change). */
const RELEASE_GRACE_MS = 5_000;

export interface SocketLike {
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  close(code?: number, reason?: string): void;
}

export interface FeedOptions {
  createSocket?: (url: string) => SocketLike;
  /** 0–1, for deterministic tests. */
  random?: () => number;
}

export function backoffDelay(attempt: number, random = Math.random) {
  const base = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
  return Math.round(base * (0.8 + random() * 0.4));
}

const INITIAL: FeedSnapshot = {
  status: "connecting",
  vitals: {},
  hasData: false,
  lastMessageAt: null,
  retryAt: null,
};

/**
 * One live connection to a monitor through its gateway. Reconnects with
 * jittered exponential backoff, notices silence, and exposes an immutable
 * snapshot for `useSyncExternalStore`.
 */
export class MonitorFeed {
  private socket: SocketLike | null = null;
  private snapshot: FeedSnapshot = INITIAL;
  private listeners = new Set<() => void>();
  private waveformListeners = new Set<(batch: Observation[]) => void>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private attempt = 0;
  private openedAt: number | null = null;
  private running = false;
  private readonly createSocket: (url: string) => SocketLike;
  private readonly random: () => number;

  constructor(
    readonly url: string,
    options: FeedOptions = {},
  ) {
    this.createSocket =
      options.createSocket ??
      ((target) => new WebSocket(target) as unknown as SocketLike);
    this.random = options.random ?? Math.random;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  /** Raw waveform observations, for the waveform renderer. */
  onWaveforms(listener: (batch: Observation[]) => void) {
    this.waveformListeners.add(listener);
    return () => {
      this.waveformListeners.delete(listener);
    };
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.watchdog = setInterval(() => this.checkSilence(), 1000);
    this.connect();
  }

  stop() {
    this.running = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.watchdog) clearInterval(this.watchdog);
    this.retryTimer = null;
    this.watchdog = null;
    this.dropSocket();
  }

  /** Skip the backoff wait and reconnect now. */
  retryNow = () => {
    if (!this.running) return;
    this.attempt = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.dropSocket();
    this.connect();
  };

  private set(patch: Partial<FeedSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }

  private dropSocket() {
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    socket.close(1000, "closed by client");
  }

  private connect() {
    this.openedAt = null;
    this.set({
      status: this.snapshot.hasData ? "reconnecting" : "connecting",
      retryAt: null,
    });

    let socket: SocketLike;
    try {
      socket = this.createSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.openedAt = Date.now();
    };
    socket.onmessage = (event) => this.receive(event.data);
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.scheduleReconnect();
    };
    // An error is always followed by close, which schedules the retry.
    socket.onerror = () => {};
  }

  private scheduleReconnect() {
    if (!this.running) return;
    const delay = backoffDelay(this.attempt, this.random);
    this.attempt += 1;
    this.set({
      status: this.snapshot.hasData ? "reconnecting" : "connecting",
      retryAt: Date.now() + delay,
    });
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  private receive(data: unknown) {
    let message: unknown;
    try {
      message = typeof data === "string" ? JSON.parse(data) : null;
    } catch {
      return;
    }
    if (!Array.isArray(message)) return;

    const { vitals, monitorOnline, waveforms } = applyMessage(
      this.snapshot.vitals,
      message as ObservationMessage,
    );
    this.attempt = 0;
    const offline =
      monitorOnline === false ||
      (monitorOnline === null && this.snapshot.status === "offline");
    this.set({
      vitals,
      hasData: this.snapshot.hasData || monitorOnline === true,
      lastMessageAt: Date.now(),
      status: offline ? "offline" : "live",
      retryAt: null,
    });
    if (waveforms.length) {
      for (const listener of this.waveformListeners) listener(waveforms);
    }
  }

  private checkSilence() {
    const { status, lastMessageAt } = this.snapshot;
    const now = Date.now();
    if (
      (status === "live" || status === "offline") &&
      lastMessageAt !== null &&
      now - lastMessageAt > STALE_AFTER_MS
    ) {
      this.set({ status: "stale" });
    } else if (
      status === "connecting" &&
      this.openedAt !== null &&
      now - this.openedAt > STALE_AFTER_MS
    ) {
      // Connected to the gateway, but the monitor has said nothing.
      this.set({ status: "stale" });
    }
  }
}

// ─── Shared feeds ───────────────────────────────────────────────────────────

interface Entry {
  feed: MonitorFeed;
  refs: number;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

const feeds = new Map<string, Entry>();

function entry(url: string): Entry {
  let found = feeds.get(url);
  if (!found) {
    found = { feed: new MonitorFeed(url), refs: 0, stopTimer: null };
    feeds.set(url, found);
  }
  return found;
}

/** The feed for a socket URL. Widgets watching one monitor share it. */
export function getFeed(url: string): MonitorFeed {
  return entry(url).feed;
}

export function retainFeed(url: string) {
  const found = entry(url);
  found.refs += 1;
  if (found.stopTimer) clearTimeout(found.stopTimer);
  found.stopTimer = null;
  found.feed.start();
}

export function releaseFeed(url: string) {
  const found = feeds.get(url);
  if (!found) return;
  found.refs = Math.max(0, found.refs - 1);
  if (found.refs > 0) return;
  found.stopTimer = setTimeout(() => {
    found.feed.stop();
    feeds.delete(url);
  }, RELEASE_GRACE_MS);
}
