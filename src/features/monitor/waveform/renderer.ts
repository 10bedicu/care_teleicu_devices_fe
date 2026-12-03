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

export interface LaneSpec {
  channel: WaveChannel;
  /** Sweep speed in CSS pixels per second. */
  pxPerSecond: number;
}

/** 25 mm/s at the CSS reference 96 px per inch. */
export const MM_PER_SECOND_25 = (25 * 96) / 25.4;

/** Blank band kept ahead of the cursor, as on a bedside monitor. */
const ERASE_GAP_PX = 14;
/** Longest frame we honour; anything longer is a stall, not a sweep. */
const MAX_FRAME_S = 0.1;
const RANGE_WINDOW = 12;

interface Lane {
  spec: LaneSpec;
  color: string;
  playout: Playout;
  /** Cursor position in CSS pixels. */
  x: number;
  lastY: number | null;
  low: number | null;
  high: number | null;
  recentMins: number[];
  recentMaxes: number[];
  waiting: boolean;
}

export type WaitingMap = Partial<Record<WaveChannel, boolean>>;

/**
 * Draws live waveforms as a classic sweep: each lane's cursor runs left to
 * right, erasing a short gap ahead of itself, and wraps. Only the newly
 * arrived segment is drawn each frame; the grid underneath is CSS.
 */
export class WaveformRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private lanes: Lane[] = [];
  private width = 0;
  private height = 0;
  private frame: number | null = null;
  private lastTime: number | null = null;
  private lastWaiting = "";

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onWaitingChange?: (waiting: WaitingMap) => void,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.ctx = ctx;
  }

  /** Sets which lanes to draw and their colours, keeping buffered data. */
  setLanes(specs: LaneSpec[], colors: Partial<Record<WaveChannel, string>>) {
    const previous = new Map(
      this.lanes.map((lane) => [lane.spec.channel, lane]),
    );
    this.lanes = specs.map((spec) => {
      const kept = previous.get(spec.channel);
      return {
        spec,
        color: colors[spec.channel] ?? "#e5e5e5",
        playout: kept?.playout ?? new Playout(),
        x: 0,
        lastY: null,
        low: kept?.low ?? null,
        high: kept?.high ?? null,
        recentMins: kept?.recentMins ?? [],
        recentMaxes: kept?.recentMaxes ?? [],
        waiting: true,
      };
    });
    this.clear();
    this.reportWaiting(true);
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const lane of this.lanes) {
      lane.x = 0;
      lane.lastY = null;
    }
    this.clear();
  }

  push(chunk: WaveChunk) {
    const lane = this.lanes.find((l) => l.spec.channel === chunk.channel);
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
    lane.playout.push(chunk.samples, chunk.rate);
  }

  /** Forgets buffered samples for a channel (the ECG lead changed). */
  resetChannel(channel: WaveChannel) {
    const lane = this.lanes.find((l) => l.spec.channel === channel);
    if (!lane) return;
    lane.playout.reset(0);
    lane.recentMins = [];
    lane.recentMaxes = [];
  }

  start() {
    if (this.frame !== null) return;
    this.lastTime = null;
    this.frame = requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.lastTime = null;
  }

  private tick = (time: number) => {
    const dt =
      this.lastTime === null
        ? 0
        : Math.min(MAX_FRAME_S, (time - this.lastTime) / 1000);
    this.lastTime = time;
    this.draw(dt);
    this.frame = requestAnimationFrame(this.tick);
  };

  private clear() {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  private draw(dt: number) {
    if (!this.width || !this.height || this.lanes.length === 0) return;
    const laneHeight = this.height / this.lanes.length;
    const { ctx } = this;

    this.lanes.forEach((lane, index) => {
      const samples = lane.playout.take(dt);
      lane.waiting = lane.playout.isBuffering && samples.length === 0;
      if (samples.length === 0) return;

      const box: LaneBox = { top: index * laneHeight, height: laneHeight };
      const step = lane.spec.pxPerSecond / lane.playout.rate;
      const [low, high] = resolveRange(
        lane.low,
        lane.high,
        Math.min(...lane.recentMins),
        Math.max(...lane.recentMaxes),
      );

      for (const [start, run] of wrapSpans(
        lane.x,
        samples.length * step + ERASE_GAP_PX,
        this.width,
      )) {
        ctx.clearRect(start, box.top, run, box.height);
      }

      ctx.strokeStyle = lane.color;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();

      let x = lane.x;
      if (lane.lastY !== null) ctx.moveTo(x, lane.lastY);
      let started = lane.lastY !== null;
      for (const sample of samples) {
        const y = sampleY(sample, low, high, box);
        x += step;
        if (x >= this.width) {
          ctx.stroke();
          ctx.beginPath();
          x -= this.width;
          ctx.moveTo(x, y);
          started = true;
        } else if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
        lane.lastY = y;
      }
      ctx.stroke();
      lane.x = x;
    });

    this.reportWaiting();
  }

  private reportWaiting(force = false) {
    if (!this.onWaitingChange) return;
    const waiting: WaitingMap = {};
    for (const lane of this.lanes) waiting[lane.spec.channel] = lane.waiting;
    const key = JSON.stringify(waiting);
    if (!force && key === this.lastWaiting) return;
    this.lastWaiting = key;
    this.onWaitingChange(waiting);
  }
}
