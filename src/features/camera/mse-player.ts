/**
 * Plays a camera's live stream from the gateway's stream server.
 *
 * Protocol (RTSPtoWeb MSE): binary WebSocket messages. The first is
 * `0x09` followed by the codec string; the rest are fragmented MP4 (init
 * segment, then media fragments) for a SourceBuffer.
 *
 * Where Media Source Extensions are missing (older iOS Safari), falls back
 * to the same stream over HLS.
 */

export type PlayerEvent =
  | { type: "playing" }
  | { type: "resolution"; width: number; height: number }
  /** No data, or no progress, for a while; the caller reconnects. */
  | { type: "stalled" }
  | { type: "ended"; reason: "closed" | "error" | "unsupported" };

/** Keep playback this close to live; seek forward if it drifts further. */
export const MAX_LATENCY_S = 1.5;
const LIVE_EDGE_OFFSET_S = 0.2;
/** Buffer kept behind the playhead; older media is evicted. */
const KEEP_BEHIND_S = 10;
const STALL_AFTER_MS = 6000;

export const CODEC_PACKET = 9;

/** The codec string from the stream's first message, or null. */
export function parseCodecPacket(bytes: Uint8Array): string | null {
  if (bytes.length < 2 || bytes[0] !== CODEC_PACKET) return null;
  return new TextDecoder().decode(bytes.subarray(1)).trim() || null;
}

/** Where to seek to get back to live, or null if close enough already. */
export function liveEdgeSeek(
  bufferedEnd: number,
  currentTime: number,
): number | null {
  return bufferedEnd - currentTime > MAX_LATENCY_S
    ? Math.max(0, bufferedEnd - LIVE_EDGE_OFFSET_S)
    : null;
}

type MediaSourceCtor = typeof MediaSource;

function mediaSourceCtor(): { ctor: MediaSourceCtor; managed: boolean } | null {
  const scope = globalThis as unknown as {
    ManagedMediaSource?: MediaSourceCtor;
    MediaSource?: MediaSourceCtor;
  };
  if (scope.ManagedMediaSource) {
    return { ctor: scope.ManagedMediaSource, managed: true };
  }
  if (scope.MediaSource) return { ctor: scope.MediaSource, managed: false };
  return null;
}

export class StreamPlayer {
  private socket: WebSocket | null = null;
  private source: MediaSource | null = null;
  private buffer: SourceBuffer | null = null;
  private queue: Uint8Array[] = [];
  private objectUrl: string | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private lastDataAt = 0;
  private lastProgressAt = 0;
  private lastTime = -1;
  private destroyed = false;
  private playing = false;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly urls: { mse: string; hls: string },
    private readonly emit: (event: PlayerEvent) => void,
  ) {}

  start() {
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.addEventListener("playing", this.onPlaying);
    this.video.addEventListener("loadedmetadata", this.onResolution);
    this.video.addEventListener("resize", this.onResolution);
    const now = Date.now();
    this.lastDataAt = now;
    this.lastProgressAt = now;
    this.watchdog = setInterval(this.checkHealth, 1000);

    const support = mediaSourceCtor();
    if (support) this.startMse(support.ctor, support.managed);
    else this.startHls();
  }

  /** How far behind live the playhead is, in seconds. */
  latency(): number | null {
    const { buffered, currentTime } = this.video;
    if (!buffered.length) return null;
    return Math.max(0, buffered.end(buffered.length - 1) - currentTime);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.watchdog) clearInterval(this.watchdog);
    this.video.removeEventListener("playing", this.onPlaying);
    this.video.removeEventListener("loadedmetadata", this.onResolution);
    this.video.removeEventListener("resize", this.onResolution);
    this.video.removeEventListener("error", this.onHlsError);

    if (this.socket) {
      this.socket.onopen = this.socket.onmessage = null;
      this.socket.onclose = this.socket.onerror = null;
      this.socket.close(1000, "closed by client");
      this.socket = null;
    }
    try {
      if (this.buffer?.updating) this.buffer.abort();
      if (this.source?.readyState === "open") this.source.endOfStream();
    } catch {
      // Already torn down by the browser.
    }
    this.buffer = null;
    this.source = null;
    this.queue = [];
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.srcObject = null;
    this.video.load();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }

  // ─── MSE ────────────────────────────────────────────────────────────────

  private startMse(Ctor: MediaSourceCtor, managed: boolean) {
    const source = new Ctor();
    this.source = source;
    if (managed) {
      // Safari's ManagedMediaSource plays only with remote playback off.
      this.video.disableRemotePlayback = true;
      this.video.srcObject = source as unknown as MediaProvider;
    } else {
      this.objectUrl = URL.createObjectURL(source);
      this.video.src = this.objectUrl;
    }
    source.addEventListener("sourceopen", () => this.openSocket(Ctor), {
      once: true,
    });
  }

  private openSocket(Ctor: MediaSourceCtor) {
    if (this.destroyed) return;
    const socket = new WebSocket(this.urls.mse);
    socket.binaryType = "arraybuffer";
    this.socket = socket;
    socket.onmessage = (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      this.lastDataAt = Date.now();
      const bytes = new Uint8Array(event.data);
      if (!this.buffer) {
        const codec = parseCodecPacket(bytes);
        if (codec) this.createBuffer(Ctor, codec);
        return;
      }
      this.queue.push(bytes);
      this.pump();
    };
    socket.onclose = () => this.end("closed");
    socket.onerror = () => this.end("error");
  }

  private createBuffer(Ctor: MediaSourceCtor, codec: string) {
    const mime = `video/mp4; codecs="${codec}"`;
    if (!this.source || !Ctor.isTypeSupported(mime)) {
      this.end("unsupported");
      return;
    }
    try {
      this.buffer = this.source.addSourceBuffer(mime);
      this.buffer.mode = "segments";
      this.buffer.addEventListener("updateend", this.afterAppend);
    } catch {
      this.end("unsupported");
    }
  }

  private pump = () => {
    const buffer = this.buffer;
    if (!buffer || buffer.updating || this.queue.length === 0) return;
    const chunks = this.queue;
    this.queue = [];
    const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
    const data = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.byteLength;
    }
    try {
      buffer.appendBuffer(data);
    } catch (error) {
      if ((error as DOMException).name === "QuotaExceededError") {
        // Full: drop what's behind us and try this data again next time.
        this.queue.unshift(data);
        this.evict(true);
      } else {
        this.end("error");
      }
    }
  };

  private afterAppend = () => {
    const { video } = this;
    const { buffered } = video;
    if (buffered.length) {
      const seek = liveEdgeSeek(
        buffered.end(buffered.length - 1),
        video.currentTime,
      );
      if (seek !== null) video.currentTime = seek;
    }
    if (video.paused) void video.play().catch(() => {});
    if (!this.evict(false)) this.pump();
  };

  /** Removes media well behind the playhead. Returns true if it started. */
  private evict(force: boolean): boolean {
    const buffer = this.buffer;
    if (!buffer || buffer.updating || !buffer.buffered.length) return false;
    const start = buffer.buffered.start(0);
    const until = this.video.currentTime - (force ? 1 : KEEP_BEHIND_S);
    if (until - start < (force ? 0.5 : 5)) return false;
    try {
      buffer.remove(start, until);
      return true;
    } catch {
      return false;
    }
  }

  // ─── HLS fallback ───────────────────────────────────────────────────────

  private startHls() {
    this.video.addEventListener("error", this.onHlsError);
    this.video.src = this.urls.hls;
    void this.video.play().catch(() => {});
  }

  private onHlsError = () => this.end("error");

  // ─── Health ─────────────────────────────────────────────────────────────

  private onPlaying = () => {
    this.lastProgressAt = Date.now();
    if (!this.playing) {
      this.playing = true;
      this.emit({ type: "playing" });
    }
  };

  private onResolution = () => {
    const { videoWidth: width, videoHeight: height } = this.video;
    if (width && height) this.emit({ type: "resolution", width, height });
  };

  private checkHealth = () => {
    if (this.destroyed) return;
    const now = Date.now();
    const time = this.video.currentTime;
    if (time !== this.lastTime) {
      this.lastTime = time;
      this.lastProgressAt = now;
    }
    const usesSocket = this.socket !== null;
    const starved = usesSocket && now - this.lastDataAt > STALL_AFTER_MS;
    const frozen = this.playing && now - this.lastProgressAt > STALL_AFTER_MS;
    if (starved || frozen) {
      this.playing = false;
      this.emit({ type: "stalled" });
    }
  };

  private end(reason: "closed" | "error" | "unsupported") {
    if (this.destroyed) return;
    this.playing = false;
    this.emit({ type: "ended", reason });
  }
}
