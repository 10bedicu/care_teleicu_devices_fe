import assert from "node:assert/strict";
import { test } from "node:test";

import { observation } from "@/features/monitor/test-fixtures";
import {
  channelOf,
  mergeChunks,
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
import { WaveformRenderer } from "@/features/monitor/waveform/renderer";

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

test("a message's chunks of one wave are joined in order", () => {
  const chunk = (wave: string, rate: number, samples: number[]) => ({
    channel: channelOf(wave)!,
    wave,
    rate,
    low: 0,
    high: 255,
    baseline: null,
    samples,
  });
  // As care-teleicu-gateway sends them: a second per observation, four
  // seconds per message, waves interleaved.
  const merged = mergeChunks([
    chunk("II", 250, [1, 2]),
    chunk("Pleth", 100, [10]),
    chunk("II", 250, [3, 4]),
    chunk("Pleth", 100, [11]),
    chunk("V5", 250, [9]),
  ]);
  assert.deepEqual(
    merged.map((c) => [c.wave, c.samples]),
    [
      ["II", [1, 2, 3, 4]],
      ["Pleth", [10, 11]],
      ["V5", [9]],
    ],
  );
});

// ─── Playout ────────────────────────────────────────────────────────────────

const range = (n: number, start = 0) =>
  Array.from({ length: n }, (_, i) => start + i);

/** Everything a playout hands out for (from, to], as [time, value] pairs. */
function takeAll(playout: Playout, from: number, to: number) {
  const out: [number, number][] = [];
  playout.take(from, to, (time, value) => out.push([time, value]));
  return out;
}

const close = (a: number, b: number, epsilon = 1e-9) =>
  Math.abs(a - b) < epsilon;

test("a chunk is timed to end when it arrives", () => {
  const playout = new Playout();
  playout.push(range(100), 100, 10); // 1 s of samples arriving at t = 10
  const samples = takeAll(playout, 8, 11);
  assert.equal(samples.length, 100);
  assert.ok(close(samples[0][0], 9));
  assert.ok(close(samples[99][0], 9.99));
});

test("consecutive chunks continue one timeline despite arrival jitter", () => {
  const playout = new Playout();
  playout.push(range(100), 100, 10);
  playout.push(range(100, 100), 100, 11.3); // 0.3 s late
  const samples = takeAll(playout, 8, 12);
  assert.equal(samples.length, 200);
  // No gap where the late chunk joins: it follows on at 10.00.
  assert.ok(close(samples[100][0], 10));
  assert.equal(samples[100][1], 100);
});

test("only the frame's time window is handed out, oldest first", () => {
  const playout = new Playout();
  playout.push(range(100), 100, 10);
  const first = takeAll(playout, 9, 9.1);
  assert.deepEqual(
    first.map(([, value]) => value),
    range(10, 1),
  );
  const next = takeAll(playout, 9.1, 9.2);
  assert.deepEqual(
    next.map(([, value]) => value),
    range(10, 11),
  );
});

test("channels with different rates share one timeline", () => {
  const ecg = new Playout();
  const resp = new Playout();
  for (let second = 1; second <= 5; second++) {
    ecg.push(range(250), 250, second);
    resp.push(range(25), 25, second);
  }
  // One frame window: both lanes hand out exactly that stretch of time.
  const from = 3.2;
  const to = 3.4;
  const a = takeAll(ecg, from, to);
  const b = takeAll(resp, from, to);
  assert.ok(a.every(([time]) => time > from && time <= to + 1e-9));
  assert.ok(b.every(([time]) => time > from && time <= to + 1e-9));
  assert.equal(a.length, 50);
  assert.equal(b.length, 5);
});

/** Largest spacing between consecutive samples handed out in a window. */
function largestGap(playout: Playout, from: number, to: number) {
  let previous: number | null = null;
  let gap = 0;
  playout.take(from, to, (time) => {
    if (previous !== null) gap = Math.max(gap, time - previous);
    previous = time;
  });
  return gap;
}

for (const [label, perSecond] of [
  ["more", 106],
  ["less", 94],
] as const) {
  test(`a monitor sending ${label} than it declares stays smooth and on time`, () => {
    const playout = new Playout();
    // Declares 100 Hz; really sends `perSecond` samples a second.
    for (let second = 1; second <= 60; second++) {
      playout.push(range(perSecond), 100, second);
      if (second >= 20) {
        const end = playout.end!;
        assert.ok(
          Math.abs(end - second) <= 0.35,
          `timeline ${end.toFixed(2)} s at arrival ${second} s`,
        );
      }
      // Hand out each second as it plays, checking for holes.
      if (second >= 20) {
        const gap = largestGap(playout, second - 2, second - 1);
        assert.ok(gap <= 0.0125, `gap of ${gap.toFixed(3)} s`);
      }
    }
  });
}

test("a badly wrong rate re-anchors, never drifts away", () => {
  const playout = new Playout();
  // Declares 100 Hz but sends 140 samples a second: beyond correction.
  for (let second = 1; second <= 60; second++) {
    playout.push(range(140), 100, second);
    assert.ok(Math.abs(playout.end! - second) <= 0.6);
  }
});

test("nothing queued for a window means nothing drawn: a gap", () => {
  const playout = new Playout();
  playout.push(range(100), 100, 10);
  assert.deepEqual(takeAll(playout, 10.5, 11), []);
});

test("delay covers a chunk and its jitter, within limits", () => {
  const playout = new Playout();
  playout.push(range(100), 100, 1);
  assert.ok(close(playout.delaySeconds, 1.5));
  const small = new Playout();
  small.push(range(10), 100, 1);
  assert.ok(close(small.delaySeconds, 0.6));
  const huge = new Playout();
  huge.push(range(2000), 100, 1);
  assert.equal(huge.delaySeconds, 8);
});

test("a gateway that batches seconds per message plays without gaps", () => {
  // care-teleicu-gateway: a message about every 4.1 s holding ~4 s of each
  // wave (after joining its one-second observations).
  const playout = new Playout();
  let arrival = 0;
  for (let message = 0; message < 15; message++) {
    arrival += 4 + (message % 3) * 0.15;
    playout.push(range(1000), 250, arrival);
  }
  const delay = playout.delaySeconds;
  assert.ok(delay > 4.5 && delay < 6, `delay ${delay.toFixed(2)} s`);
  // Until the next message (up to 4.3 s later) the play head, `delay`
  // behind real time, is always inside queued data.
  for (let now = arrival; now <= arrival + 4.3; now += 0.1)
    assert.ok(
      playout.covers(now - delay),
      `no data ${(now - arrival).toFixed(1)} s after a message`,
    );
});

test("covers says whether there is data at a moment", () => {
  const playout = new Playout();
  playout.push(range(100), 100, 10);
  assert.equal(playout.covers(9.5), true);
  assert.equal(playout.covers(10.5), false);
  assert.equal(playout.covers(8.5), false);
});

test("history is capped while nothing is drawing", () => {
  const playout = new Playout();
  for (let second = 1; second <= 60; second++)
    playout.push(range(100), 100, second);
  assert.ok(playout.queued <= 1600, `${playout.queued} queued`);
});

test("a new sampling rate starts over", () => {
  const playout = new Playout();
  playout.push(range(100), 100, 1);
  playout.push(range(10), 250, 2);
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

// ─── Renderer ───────────────────────────────────────────────────────────────

/** A canvas whose 2D context records strokes and erases. */
function fakeCanvas() {
  const calls: { op: string; x: number }[] = [];
  const ctx = {
    setTransform() {},
    beginPath() {},
    stroke() {},
    clearRect(x: number) {
      calls.push({ op: "clear", x });
    },
    moveTo(x: number) {
      calls.push({ op: "move", x });
    },
    lineTo(x: number) {
      calls.push({ op: "line", x });
    },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  return { canvas: canvas as unknown as HTMLCanvasElement, calls };
}

test("the cursor holds while no lane has data and resumes where it stopped", () => {
  const { canvas, calls } = fakeCanvas();
  let now = 0;
  const renderer = new WaveformRenderer(canvas, undefined, 100, () => now);
  renderer.setLanes(["ecg", "pleth"], {});
  renderer.resize(1000, 200, 1);
  const chunk = (channel: "ecg" | "pleth", wave: string) => ({
    channel,
    wave,
    rate: 100,
    low: 0,
    high: 100,
    baseline: null,
    samples: range(100).map((i) => i % 100),
  });
  const frames = (until: number) => {
    for (; now < until; now += 1 / 60) renderer.draw(now);
  };

  now = 1;
  renderer.push(chunk("ecg", "II"), 1);
  renderer.push(chunk("pleth", "Pleth"), 1);
  frames(3); // Plays the second of data, then has nothing more.
  const lastLine = calls.filter((c) => c.op === "line").at(-1)!.x;
  const before = calls.length;
  frames(3.5); // Still nothing: the cursor must not move or erase.
  assert.equal(calls.length, before, "drew or erased with no data");

  renderer.push(chunk("ecg", "II"), 3.5);
  renderer.push(chunk("pleth", "Pleth"), 3.5);
  frames(6);
  const resumed = calls.slice(before).find((c) => c.op !== "clear")!;
  assert.ok(
    Math.abs(resumed.x - lastLine) <= 2,
    `resumed at ${resumed.x.toFixed(1)}, stopped at ${lastLine.toFixed(1)}`,
  );
});

test("the sweep starts at the left edge, whenever it starts", () => {
  for (const start of [1, 7.3, 1234.56]) {
    const { canvas, calls } = fakeCanvas();
    let now = start;
    const renderer = new WaveformRenderer(canvas, undefined, 100, () => now);
    renderer.setLanes(["ecg"], {});
    renderer.resize(1000, 100, 1);
    renderer.push(
      {
        channel: "ecg",
        wave: "II",
        rate: 100,
        low: 0,
        high: 100,
        baseline: null,
        samples: range(100),
      },
      start,
    );
    for (; now < start + 3; now += 1 / 60) renderer.draw(now);
    const first = calls.find((call) => call.op !== "clear")!;
    assert.ok(first.x < 2, `started at x ${first.x.toFixed(1)} (t0 ${start})`);
  }
});
