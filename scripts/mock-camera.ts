/**
 * Mock PTZ camera behind a mock gateway, used by scripts/mock-server.ts.
 *
 * Video: ffmpeg's test pattern, encoded live to fragmented MP4 and sent over
 * a WebSocket the way the gateway's stream server (RTSPtoWeb) does: one
 * binary message `0x09 + codec string`, then the init segment, then a
 * fragment per keyframe. Needs ffmpeg with libx264 on PATH.
 *
 * Control: status, relative/absolute moves and position presets, in the
 * shapes the care_teleicu_devices backend returns.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";

export interface PTZ {
  x: number;
  y: number;
  zoom: number;
}

export interface MockPreset {
  id: string;
  name: string;
  ptz: PTZ;
  sort_index: number;
  is_default: boolean;
  location: { id: string; name: string };
}

const CODEC = "avc1.42E01F";
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const camera = {
  position: { x: 0.1, y: -0.05, zoom: 0.2 } as PTZ,
  movingUntil: 0,
  presets: [] as MockPreset[],
};

export function seedPresets(
  location: { id: string; name: string },
  neighbours: { id: string; name: string }[] = [],
) {
  const preset = (
    name: string,
    ptz: PTZ,
    sort_index: number,
    is_default = false,
  ): MockPreset => ({
    id: randomUUID(),
    name,
    ptz,
    sort_index,
    is_default,
    location,
  });
  camera.presets = [
    preset("Bed view", { x: 0.1, y: -0.05, zoom: 0.2 }, 0, true),
    preset("Face close-up", { x: 0.12, y: 0.02, zoom: 0.65 }, 1),
    preset("Monitor screen", { x: 0.45, y: 0.2, zoom: 0.5 }, 2),
    preset("Door", { x: -0.7, y: 0, zoom: 0 }, 3),
    ...neighbours.flatMap((bed, index) => [
      {
        ...preset(
          "Bed view",
          { x: 0.5 + index * 0.2, y: -0.05, zoom: 0.2 },
          0,
          true,
        ),
        location: bed,
      },
      ...(index === 1
        ? [
            {
              ...preset("Patient's face", { x: 0.55, y: 0.05, zoom: 0.6 }, 1),
              location: bed,
            },
          ]
        : []),
    ]),
  ];
}

export function status() {
  const moving = Date.now() < camera.movingUntil ? "MOVING" : "IDLE";
  return {
    position: camera.position,
    moveStatus: { panTilt: moving, zoom: moving },
    error: null,
  };
}

function settle(next: PTZ) {
  camera.position = {
    x: clamp(next.x, -1, 1),
    y: clamp(next.y, -1, 1),
    zoom: clamp(next.zoom, 0, 1),
  };
  camera.movingUntil = Date.now() + 700;
}

export const relativeMove = (delta: PTZ) =>
  settle({
    x: camera.position.x + delta.x,
    y: camera.position.y + delta.y,
    zoom: camera.position.zoom + delta.zoom,
  });

export const absoluteMove = (target: PTZ) => settle(target);

// ─── Video ──────────────────────────────────────────────────────────────────

const viewers = new Set<WebSocket>();
let ffmpeg: ChildProcess | null = null;
let init: Buffer | null = null;
let pending = Buffer.alloc(0);
let moof: Buffer | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;

function codecPacket() {
  return Buffer.concat([Buffer.from([9]), Buffer.from(CODEC, "utf8")]);
}

function broadcast(fragment: Buffer) {
  for (const viewer of viewers) {
    if (viewer.readyState === viewer.OPEN) viewer.send(fragment);
  }
}

/** Splits ffmpeg's fMP4 output into boxes: init (ftyp+moov), moof+mdat. */
function onData(chunk: Buffer) {
  pending = Buffer.concat([pending, chunk]);
  while (pending.length >= 8) {
    const size = pending.readUInt32BE(0);
    if (size < 8 || pending.length < size) break;
    const box = pending.subarray(0, size);
    const type = box.toString("ascii", 4, 8);
    pending = pending.subarray(size);
    if (type === "ftyp") {
      init = Buffer.from(box);
    } else if (type === "moov") {
      init = Buffer.concat([init ?? Buffer.alloc(0), box]);
      for (const viewer of viewers) sendInit(viewer);
    } else if (type === "moof") {
      moof = Buffer.from(box);
    } else if (type === "mdat" && moof) {
      broadcast(Buffer.concat([moof, box]));
      moof = null;
    }
  }
}

function sendInit(viewer: WebSocket) {
  if (!init) return;
  viewer.send(codecPacket());
  viewer.send(init);
}

function startEncoder() {
  if (ffmpeg) return;
  init = null;
  pending = Buffer.alloc(0);
  moof = null;
  ffmpeg = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-re",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=1280x720:rate=25",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-tune",
      "zerolatency",
      "-profile:v",
      "baseline",
      "-level",
      "3.1",
      "-pix_fmt",
      "yuv420p",
      // Roughly what an ICU camera sends over the gateway, not studio quality.
      "-crf",
      "30",
      "-maxrate",
      "1500k",
      "-bufsize",
      "1500k",
      "-g",
      "25",
      "-keyint_min",
      "25",
      "-sc_threshold",
      "0",
      "-f",
      "mp4",
      "-movflags",
      "frag_keyframe+empty_moov+default_base_moof",
      "pipe:1",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  ffmpeg.stdout?.on("data", onData);
  ffmpeg.on("error", (error) => {
    console.error(`mock camera: ffmpeg unavailable (${error.message})`);
    ffmpeg = null;
  });
  ffmpeg.on("exit", () => {
    ffmpeg = null;
  });
}

export function addViewer(viewer: WebSocket) {
  if (stopTimer) clearTimeout(stopTimer);
  stopTimer = null;
  viewers.add(viewer);
  startEncoder();
  sendInit(viewer);
  viewer.on("close", () => {
    viewers.delete(viewer);
    if (viewers.size === 0) {
      stopTimer = setTimeout(() => {
        ffmpeg?.kill("SIGTERM");
        ffmpeg = null;
      }, 10_000);
    }
  });
}

export function dropViewers() {
  for (const viewer of viewers) viewer.close(1012, "mock drop");
}

export const viewerCount = () => viewers.size;
