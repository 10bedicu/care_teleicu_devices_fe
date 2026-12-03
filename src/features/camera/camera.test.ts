import assert from "node:assert/strict";
import { test } from "node:test";

import {
  MAX_LATENCY_S,
  liveEdgeSeek,
  parseCodecPacket,
} from "@/features/camera/mse-player";
import {
  moveDelta,
  moveForKey,
  nextStep,
  samePosition,
} from "@/features/camera/ptz";
import { cameraEndpoint, streamUrls } from "@/features/camera/stream-url";
import type { CameraDevice, GatewayDevice } from "@/features/devices/types";
import { formatElapsed } from "@/widgets/camera/format";

const gateway = (endpoint: string | null, insecure = false): GatewayDevice => ({
  id: "gw",
  registered_name: "GW",
  status: "active",
  availability_status: "available",
  care_type: "gateway",
  care_metadata: { endpoint_address: endpoint, insecure },
});

const camera = (
  metadata: Partial<CameraDevice["care_metadata"]> = {},
): CameraDevice => ({
  id: "cam",
  registered_name: "CAM-ICU-04",
  status: "active",
  availability_status: "available",
  care_type: "camera",
  care_metadata: {
    type: "ONVIF",
    endpoint_address: "192.168.1.64",
    stream_id: "cam-icu-04",
    gateway: gateway("gw.icu.example"),
    ...metadata,
  },
});

// ─── Stream URLs ────────────────────────────────────────────────────────────

test("secure gateways stream over wss, with the token", () => {
  const urls = streamUrls(camera(), "tok en", "https:");
  assert.equal(urls.kind, "ok");
  if (urls.kind !== "ok") return;
  assert.equal(
    urls.mse,
    "wss://gw.icu.example/stream/cam-icu-04/channel/0/mse?uuid=cam-icu-04&channel=0&token=tok+en",
  );
  assert.equal(
    urls.hls,
    "https://gw.icu.example/stream/cam-icu-04/channel/0/hls/live/index.m3u8?uuid=cam-icu-04&channel=0&token=tok+en",
  );
});

test("insecure gateways use ws, except where the page forbids it", () => {
  const device = camera({ gateway: gateway("10.0.0.5:8080", true) });
  const urls = streamUrls(device, "t", "http:");
  assert.ok(urls.kind === "ok" && urls.mse.startsWith("ws://10.0.0.5:8080/"));
  assert.deepEqual(cameraEndpoint(device, "https:"), {
    kind: "insecure_blocked",
    gateway: "10.0.0.5:8080",
  });
});

test("missing gateway or stream id is reported", () => {
  assert.equal(cameraEndpoint(camera({ gateway: null })).kind, "no_gateway");
  assert.equal(cameraEndpoint(camera({ stream_id: " " })).kind, "no_stream");
});

// ─── Player helpers ─────────────────────────────────────────────────────────

test("the codec packet is 0x09 followed by the codec string", () => {
  const bytes = new Uint8Array([9, ...new TextEncoder().encode("avc1.42E01F")]);
  assert.equal(parseCodecPacket(bytes), "avc1.42E01F");
  assert.equal(parseCodecPacket(new Uint8Array([0, 0, 0, 24])), null);
  assert.equal(parseCodecPacket(new Uint8Array([9])), null);
});

test("playback jumps back to live only when it has drifted", () => {
  assert.equal(liveEdgeSeek(10, 9.5), null);
  assert.equal(liveEdgeSeek(10, 10 - MAX_LATENCY_S - 0.1), 9.8);
});

// ─── PTZ ────────────────────────────────────────────────────────────────────

test("moves are signed deltas scaled down by the step", () => {
  assert.deepEqual(moveDelta("left", 1), { x: -0.1, y: 0, zoom: 0 });
  assert.deepEqual(moveDelta("up", 2), { x: 0, y: 0.05, zoom: 0 });
  assert.deepEqual(moveDelta("zoom_out", 4), { x: 0, y: 0, zoom: -0.025 });
  assert.equal(nextStep(1), 2);
  assert.equal(nextStep(16), 1);
});

test("keys map to moves", () => {
  assert.equal(moveForKey("ArrowLeft"), "left");
  assert.equal(moveForKey("="), "zoom_in");
  assert.equal(moveForKey("-"), "zoom_out");
  assert.equal(moveForKey("a"), null);
});

test("positions within rounding noise are the same view", () => {
  const a = { x: 0.1, y: -0.05, zoom: 0.2 };
  assert.ok(samePosition(a, { x: 0.102, y: -0.05, zoom: 0.2 }));
  assert.ok(!samePosition(a, { x: 0.2, y: -0.05, zoom: 0.2 }));
});

test("elapsed time reads as hh:mm:ss", () => {
  assert.equal(formatElapsed(0), "00:00:00");
  assert.equal(formatElapsed((2 * 3600 + 45 * 60 + 5) * 1000), "02:45:05");
});
