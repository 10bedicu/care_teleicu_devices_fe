import { useCallback, useEffect, useRef, useState } from "react";

import { cameraApi } from "@/features/camera/api";
import { StreamPlayer } from "@/features/camera/mse-player";
import { streamUrls } from "@/features/camera/stream-url";
import type { CameraDevice } from "@/features/devices/types";
import { backoffDelay } from "@/lib/backoff";
import { HttpError } from "@/lib/request";

/**
 * - `paused`: not requested (off screen, background tab).
 * - `connecting`: first attempt in this session, no picture yet.
 * - `live`: frames are playing.
 * - `reconnecting`: the picture stopped and we're getting it back.
 * - `failed`: a problem retrying won't fix (see `failure`).
 */
export type StreamStatus =
  "paused" | "connecting" | "live" | "reconnecting" | "failed";

export type StreamFailure = "forbidden" | "not_configured" | "unsupported";

export interface StreamState {
  status: StreamStatus;
  failure: StreamFailure | null;
  /** Several attempts in a row have failed. */
  unreachable: boolean;
  /** When the picture first came up in this session. */
  startedAt: number | null;
  /** When the picture last stopped, while reconnecting. */
  frozeAt: number | null;
  /** When the next attempt fires, while waiting for one. */
  retryAt: number | null;
  resolution: { width: number; height: number } | null;
  /** Stalls or drops in this session, for the signal indicator. */
  interruptions: number[];
}

/** Give up on an attempt that hasn't produced a frame in this long. */
const CONNECT_TIMEOUT_MS = 12_000;

const INITIAL: StreamState = {
  status: "connecting",
  failure: null,
  unreachable: false,
  startedAt: null,
  frozeAt: null,
  retryAt: null,
  resolution: null,
  interruptions: [],
};

/**
 * Keeps a camera's live picture in `video` while `active`. Fetches a fresh
 * stream token per attempt and reconnects with backoff after stalls, drops
 * and timeouts. `onFreeze` runs just before a stopped stream is torn down,
 * so the caller can keep its last frame on screen.
 */
export function useCameraStream({
  camera,
  video,
  active,
  onFreeze,
}: {
  camera: CameraDevice;
  video: HTMLVideoElement | null;
  active: boolean;
  onFreeze?: () => void;
}) {
  const [state, setState] = useState<StreamState>(INITIAL);
  const [nonce, setNonce] = useState(0);
  const playerRef = useRef<StreamPlayer | null>(null);
  const onFreezeRef = useRef(onFreeze);
  onFreezeRef.current = onFreeze;

  const gateway = camera.care_metadata.gateway?.care_metadata;
  const streamKey = `${camera.id}|${gateway?.endpoint_address}|${gateway?.insecure}|${camera.care_metadata.stream_id}`;

  // A different camera is a new session.
  useEffect(() => setState(INITIAL), [camera.id]);

  useEffect(() => {
    if (!video) return;
    if (!active) {
      setState((s) => ({ ...s, status: "paused", retryAt: null }));
      return;
    }

    let cancelled = false;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;

    const teardown = () => {
      if (connectTimer) clearTimeout(connectTimer);
      connectTimer = null;
      playerRef.current?.destroy();
      playerRef.current = null;
    };

    const fail = (failure: StreamFailure) => {
      teardown();
      setState((s) => ({ ...s, status: "failed", failure, retryAt: null }));
    };

    const retry = () => {
      teardown();
      if (cancelled) return;
      const delay = backoffDelay(attempt);
      attempt += 1;
      setState((s) => ({
        ...s,
        status: s.startedAt ? "reconnecting" : "connecting",
        unreachable: attempt >= 2,
        retryAt: Date.now() + delay,
      }));
      retryTimer = setTimeout(connect, delay);
    };

    const freeze = () => {
      onFreezeRef.current?.();
      setState((s) =>
        s.status === "live"
          ? {
              ...s,
              frozeAt: Date.now(),
              interruptions: [...s.interruptions, Date.now()].slice(-10),
            }
          : s,
      );
    };

    async function connect() {
      retryTimer = null;
      setState((s) => ({
        ...s,
        status: s.startedAt ? "reconnecting" : "connecting",
        failure: null,
        retryAt: null,
      }));

      let token: string;
      try {
        token = (await cameraApi.streamToken(camera.id)).token;
      } catch (error) {
        if (cancelled) return;
        if (error instanceof HttpError && error.status === 403) {
          return fail("forbidden");
        }
        if (error instanceof HttpError && error.status === 400) {
          return fail("not_configured");
        }
        return retry();
      }
      if (cancelled) return;

      const urls = streamUrls(camera, token);
      if (urls.kind !== "ok") return fail("not_configured");

      const player = new StreamPlayer(video!, urls, (event) => {
        if (cancelled || playerRef.current !== player) return;
        if (event.type === "playing") {
          if (connectTimer) clearTimeout(connectTimer);
          attempt = 0;
          setState((s) => ({
            ...s,
            status: "live",
            unreachable: false,
            startedAt: s.startedAt ?? Date.now(),
            frozeAt: null,
            retryAt: null,
          }));
        } else if (event.type === "resolution") {
          setState((s) => ({
            ...s,
            resolution: { width: event.width, height: event.height },
          }));
        } else if (event.type === "ended" && event.reason === "unsupported") {
          fail("unsupported");
        } else {
          freeze();
          retry();
        }
      });
      playerRef.current = player;
      player.start();
      connectTimer = setTimeout(() => {
        if (playerRef.current === player) retry();
      }, CONNECT_TIMEOUT_MS);
    }

    void connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      teardown();
    };
    // streamKey stands for the camera fields the stream depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, active, streamKey, nonce]);

  const reconnect = useCallback(() => setNonce((n) => n + 1), []);
  const latency = useCallback(() => playerRef.current?.latency() ?? null, []);

  return { ...state, reconnect, latency };
}
