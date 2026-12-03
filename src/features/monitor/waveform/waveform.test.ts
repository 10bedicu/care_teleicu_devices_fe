import assert from "node:assert/strict";
import { test } from "node:test";

import { observation } from "@/features/monitor/test-fixtures";
import {
  channelOf,
  parseRate,
  parseSamples,
  toChunk,
} from "@/features/monitor/waveform/channel";
import {
  resolveRange,
  sampleY,
  wrapSpans,
} from "@/features/monitor/waveform/geometry";
import { Playout } from "@/features/monitor/waveform/playout";

// ─── Parsing ────────────────────────────────────────────────────────────────

test("wave names map to channels", () => {
  assert.equal(channelOf("II"), "ecg");
  assert.equal(channelOf("Lead II"), "ecg");
  assert.equal(channelOf("V5"), "ecg");
  assert.equal(channelOf("Pleth"), "pleth");
  assert.equal(channelOf("Respiration"), "resp");
  assert.equal(channelOf("CO2"), null);
  assert.equal(channelOf(null), null);
});

test("rates and samples parse leniently", () => {
  assert.equal(parseRate("250/sec"), 250);
  assert.equal(parseRate("62.5"), 62.5);
  assert.equal(parseRate("fast"), null);
  assert.deepEqual(parseSamples("1 2  3 x 4"), [1, 2, 3, 4]);
  assert.deepEqual(parseSamples(null), []);
});

test("a waveform observation becomes a chunk", () => {
  const chunk = toChunk(
    observation({
      observation_id: "waveform",
      "wave-name": "Pleth",
      "sampling rate": "125/sec",
      "data-low-limit": 0,
      "data-high-limit": 255,
      "data-baseline": 0,
      data: "10 20 30",
    }),
  );
  assert.deepEqual(chunk, {
    channel: "pleth",
    wave: "Pleth",
    rate: 125,
    low: 0,
    high: 255,
    baseline: 0,
    samples: [10, 20, 30],
  });
});

test("wave-specific observation ids work without a wave name", () => {
  const chunk = toChunk(
    observation({
      observation_id: "waveform_II",
      "sampling rate": "250/sec",
      data: "1 2",
    }),
  );
  assert.equal(chunk?.channel, "ecg");
  assert.equal(chunk?.wave, "II");
});

test("chunks without a rate or samples are dropped", () => {
  const base = {
    observation_id: "waveform" as const,
    "wave-name": "II" as const,
  };
  assert.equal(toChunk(observation({ ...base, data: "1 2" })), null);
  assert.equal(
    toChunk(observation({ ...base, "sampling rate": "250/sec", data: "" })),
    null,
  );
});

// ─── Playout ────────────────────────────────────────────────────────────────

const range = (n: number, start = 0) =>
  Array.from({ length: n }, (_, i) => start + i);

test("playout waits for a prebuffer, then releases rate × dt", () => {
  const playout = new Playout();
  playout.push(range(50), 100); // 0.5 s chunk → prebuffer 0.625 s
  assert.deepEqual(playout.take(0.1), []);
  assert.equal(playout.isBuffering, true);
  playout.push(range(50, 50), 100);
  assert.deepEqual(playout.take(0.1), range(10));
  assert.deepEqual(playout.take(0.05), range(5, 10));
  assert.equal(playout.queued, 85);
});

test("fractional samples carry over between frames", () => {
  const playout = new Playout();
  playout.push(range(100), 10); // 10 s chunk → prebuffer capped at 3 s
  // 10 Hz at 60 fps: under one sample a frame, yet none are lost.
  const sizes = Array.from({ length: 60 }, () => playout.take(1 / 60).length);
  assert.ok(sizes.every((size) => size <= 1));
  const total = sizes.reduce((a, b) => a + b, 0);
  assert.ok(total >= 9 && total <= 10, `took ${total}`);
});

test("one long chunk is held until the next arrives, to absorb jitter", () => {
  const playout = new Playout();
  playout.push(range(100), 100); // 1 s chunk → prebuffer 1.25 s
  assert.deepEqual(playout.take(0.1), []);
  playout.push(range(100, 100), 100);
  assert.equal(playout.take(0.1).length, 10);
});

test("running dry drains the queue and re-buffers", () => {
  const playout = new Playout();
  playout.push(range(50), 100);
  playout.push(range(50, 50), 100); // two 0.5 s chunks → prebuffer 0.625 s
  assert.equal(playout.take(0.5).length, 50);
  assert.equal(playout.take(1).length, 50);
  assert.equal(playout.isBuffering, true);
  assert.deepEqual(playout.take(0.1), []);
});

test("a backlog beyond the latency budget skips to recent samples", () => {
  const playout = new Playout();
  playout.push(range(50), 100);
  // A long stall: 10 s of samples pile up.
  for (let i = 1; i <= 20; i++) playout.push(range(50, i * 50), 100);
  assert.ok(playout.queued <= Math.ceil(playout.prebufferSeconds * 100) + 50);
  const next = playout.take(0.01);
  assert.ok(next[0] > 900, `expected recent samples, got ${next[0]}`);
});

test("a new sampling rate starts over", () => {
  const playout = new Playout();
  playout.push(range(100), 100);
  playout.push(range(10), 250);
  assert.equal(playout.rate, 250);
  assert.equal(playout.queued, 10);
});

// ─── Geometry ───────────────────────────────────────────────────────────────

test("samples map low to the bottom and high to the top of a lane", () => {
  const lane = { top: 100, height: 100 };
  assert.equal(sampleY(0, 0, 10, lane), 188);
  assert.equal(sampleY(10, 0, 10, lane), 112);
  assert.equal(sampleY(5, 0, 10, lane), 150);
  // Wild values stay inside the lane.
  assert.ok(sampleY(1000, 0, 10, lane) >= 100);
  assert.ok(sampleY(-1000, 0, 10, lane) <= 200);
});

test("ranges prefer the monitor's limits, then what was seen", () => {
  assert.deepEqual(resolveRange(0, 255, 10, 20), [0, 255]);
  assert.deepEqual(resolveRange(null, null, 10, 20), [9, 21]);
  assert.deepEqual(resolveRange(5, 5, Infinity, -Infinity), [0, 1]);
});

test("sweep spans split at the right edge", () => {
  assert.deepEqual(wrapSpans(90, 20, 100), [
    [90, 10],
    [0, 10],
  ]);
  assert.deepEqual(wrapSpans(10, 20, 100), [[10, 20]]);
  assert.deepEqual(wrapSpans(0, 500, 100), [[0, 100]]);
  assert.deepEqual(wrapSpans(0, 0, 100), []);
});
