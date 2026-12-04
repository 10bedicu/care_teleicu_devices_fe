import type {
  WaveChannel,
  WaveChunk,
} from "@/features/monitor/waveform/channel";
import {
  type LaneBox,
  resolveRange,
  sampleY,
  wrapSpans,
} from "@/features/monitor/waveform/geometry";
import { Playout } from "@/features/monitor/waveform/playout";

/** 25 mm/s at the CSS reference 96 px per inch. */
export const MM_PER_SECOND_25 = (25 * 96) / 25.4;

/** Blank band kept ahead of the cursor, as on a bedside monitor. */
const ERASE_GAP_PX = 14;
/** The play head eases toward a new delay at most this much faster or slower than real time. */
const MAX_SLEW = 0.08;
/** A stall longer than this (a paused panel, a background tab) restarts the sweep. */
const MAX_FRAME_S = 2;
/** Consecutive samples further apart than this many steps are not joined… */
const JOIN_STEPS = 3;
/** …but always join across a frame or two, such as either side of a pause. */
const MIN_JOIN_S = 0.06;
/** A lane with nothing drawn for this long says it's waiting. */
const WAITING_AFTER_S = 1;
const RANGE_WINDOW = 12;

interface Lane {
  channel: WaveChannel;
  color: string;
  playout: Playout;
  /** The last point drawn (sweep time, x, y), to join the next one to. */
  last: { sweep: number; x: number; y: number } | null;
  /** Frame time the lane last drew a sample. */
  drawnAt: number | null;
  low: number | null;
  high: number | null;
  recentMins: number[];
  recentMaxes: number[];
}

export type WaitingMap = Partial<Record<WaveChannel, boolean>>;

/**
 * Draws live waveforms as a classic sweep. Every lane shares one play head
 * and one speed, and a sample's x comes from its time, so the same moment
 * sits at the same x in every lane: an R wave and the pulse it causes line
 * up, and no lane can drift ahead of another.
 *
 * When no lane has anything to draw, the cursor holds still (time runs on,
 * the sweep doesn't) and carries on from the same spot when data returns,
 * so a late batch or a pause in the feed leaves no blank stretch. A lane
 * missing data while others flow shows a gap. The cursor erases a short
 * band ahead of itself and wraps; only newly played samples are drawn each
 * frame, and the grid underneath is CSS.
 */
export class WaveformRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private lanes: Lane[] = [];
  private width = 0;
  private height = 0;
  private frame: number | null = null;
  private lastFrame: number | null = null;
  /** Page-clock time (s) the sweep has drawn up to. */
  private playHead: number | null = null;
  private delay = 0;
  /** Seconds the cursor has held still; the sweep runs on `time − held`. */
  private held = 0;
  private holding = false;
  private lastWaiting = "";

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onWaitingChange?: (waiting: WaitingMap) => void,
    private readonly pxPerSecond = MM_PER_SECOND_25,
    private readonly now = () => performance.now() / 1000,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.ctx = ctx;
  }

  /** Sets which lanes to draw and their colours, keeping buffered data. */
  setLanes(
    channels: WaveChannel[],
    colors: Partial<Record<WaveChannel, string>>,
  ) {
    const previous = new Map(this.lanes.map((lane) => [lane.channel, lane]));
    this.lanes = channels.map((channel) => {
      const kept = previous.get(channel);
      return {
        channel,
        color: colors[channel] ?? "#e5e5e5",
        playout: kept?.playout ?? new Playout(),
        last: null,
        drawnAt: null,
        low: kept?.low ?? null,
        high: kept?.high ?? null,
        recentMins: kept?.recentMins ?? [],
        recentMaxes: kept?.recentMaxes ?? [],
      };
    });
    this.restart();
    this.reportWaiting(this.now(), true);
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.restart();
  }

  /** Clears the canvas; the next frame starts a fresh sweep at the left. */
  private restart() {
    this.playHead = null;
    for (const lane of this.lanes) lane.last = null;
    this.clear();
  }

  push(chunk: WaveChunk, arrival = this.now()) {
    const lane = this.lanes.find((l) => l.channel === chunk.channel);
    if (!lane) return;
    lane.low = chunk.low;
    lane.high = chunk.high;
    let min = Infinity;
    let max = -Infinity;
    for (const sample of chunk.samples) {
      if (sample < min) min = sample;
      if (sample > max) max = sample;
    }
    lane.recentMins = [...lane.recentMins, min].slice(-RANGE_WINDOW);
    lane.recentMaxes = [...lane.recentMaxes, max].slice(-RANGE_WINDOW);
    lane.playout.push(chunk.samples, chunk.rate, arrival);
  }

  /** Forgets buffered samples for a channel (the ECG lead changed). */
  resetChannel(channel: WaveChannel) {
    const lane = this.lanes.find((l) => l.channel === channel);
    if (!lane) return;
    lane.playout.reset(0);
    lane.last = null;
    lane.recentMins = [];
    lane.recentMaxes = [];
  }

  start() {
    if (this.frame !== null) return;
    this.lastFrame = null;
    this.frame = requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.lastFrame = null;
  }

  /** Where on the canvas a moment is drawn. Shared by every lane. */
  xOf(time: number) {
    if (!this.width) return 0;
    const x = ((time - this.held) * this.pxPerSecond) % this.width;
    return x < 0 ? x + this.width : x;
  }

  private tick = (time: number) => {
    this.draw(time / 1000);
    this.frame = requestAnimationFrame(this.tick);
  };

  private clear() {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  /** The delay every lane plays at: enough for the slowest channel. */
  private targetDelay() {
    let delay = 0;
    for (const lane of this.lanes) {
      if (lane.playout.rate) delay = Math.max(delay, lane.playout.delaySeconds);
    }
    return delay;
  }

  /** Draws everything up to `frameTime − delay`. Public for tests. */
  draw(frameTime = this.now()) {
    if (!this.width || !this.height || this.lanes.length === 0) return;
    const target = this.targetDelay();
    if (!target) return;

    const elapsed = this.lastFrame === null ? 0 : frameTime - this.lastFrame;
    this.lastFrame = frameTime;

    if (this.playHead === null || elapsed > MAX_FRAME_S) {
      // First frame, or back from a stall: start fresh at the target
      // delay, with the cursor at the left edge.
      this.delay = target;
      this.playHead = frameTime - target;
      this.held = this.playHead;
      this.holding = false;
      this.clear();
      for (const lane of this.lanes) lane.last = null;
      return;
    }

    // Ease toward a changed delay by playing slightly slower or faster,
    // never jumping, so the sweep stays continuous.
    const drift = target - this.delay;
    const ease = Math.max(-MAX_SLEW, Math.min(MAX_SLEW, drift / elapsed || 0));
    this.delay += ease * elapsed;
    let from = this.playHead;
    const to = Math.max(from, frameTime - this.delay);
    this.playHead = to;
    if (to === from) return;

    // The earliest sample any lane has after the play head.
    let next: number | null = null;
    for (const lane of this.lanes) {
      const first = lane.playout.firstAfter(from);
      if (first !== null && (next === null || first < next)) next = first;
    }

    if (next === null || next > to) {
      // Nothing to draw in any lane: hold the cursor where it is.
      this.held += to - from;
      this.holding = true;
      this.reportWaiting(frameTime);
      return;
    }
    if (this.holding) {
      // Data is back: carry on from where the cursor stopped.
      this.held += next - from;
      from = next - 1e-6;
      this.holding = false;
    }

    const { ctx } = this;
    for (const [start, run] of wrapSpans(
      this.xOf(from),
      (to - from) * this.pxPerSecond + ERASE_GAP_PX,
      this.width,
    )) {
      ctx.clearRect(start, 0, run, this.height);
    }

    const laneHeight = this.height / this.lanes.length;
    this.lanes.forEach((lane, index) =>
      this.drawLane(
        lane,
        { top: index * laneHeight, height: laneHeight },
        from,
        to,
        frameTime,
      ),
    );
    this.reportWaiting(frameTime);
  }

  private drawLane(
    lane: Lane,
    box: LaneBox,
    from: number,
    to: number,
    frameTime: number,
  ) {
    const { ctx } = this;
    const [low, high] = resolveRange(
      lane.low,
      lane.high,
      Math.min(...lane.recentMins),
      Math.max(...lane.recentMaxes),
    );
    const joinGap = lane.playout.rate
      ? Math.max(MIN_JOIN_S, JOIN_STEPS / lane.playout.rate)
      : MIN_JOIN_S;

    ctx.strokeStyle = lane.color;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();

    let previous = lane.last;
    let drew = false;
    lane.playout.take(from, to, (time, value) => {
      const sweep = time - this.held;
      const x = this.xOf(time);
      const y = sampleY(value, low, high, box);
      const joined =
        previous !== null &&
        sweep - previous.sweep <= joinGap &&
        x >= previous.x;
      if (joined) {
        if (!drew) ctx.moveTo(previous!.x, previous!.y);
        ctx.lineTo(x, y);
      } else {
        // A gap in this lane's data, or the sweep wrapped: a new stroke.
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.01, y);
      }
      previous = { sweep, x, y };
      drew = true;
    });
    ctx.stroke();
    lane.last = previous;
    if (drew) lane.drawnAt = frameTime;
  }

  private reportWaiting(frameTime = this.now(), force = false) {
    if (!this.onWaitingChange) return;
    const waiting: WaitingMap = {};
    for (const lane of this.lanes) {
      waiting[lane.channel] =
        lane.drawnAt === null || frameTime - lane.drawnAt > WAITING_AFTER_S;
    }
    const key = JSON.stringify(waiting);
    if (!force && key === this.lastWaiting) return;
    this.lastWaiting = key;
    this.onWaitingChange(waiting);
  }
}
