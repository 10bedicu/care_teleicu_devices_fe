/**
 * Puts one channel's bursty chunks (the gateway relays a second or so of
 * samples at a time) on a shared clock, so every lane can be drawn at the
 * same x for the same moment.
 *
 * Each sample gets a time in seconds on the page clock:
 * - A chunk is assumed to end when it arrives, so its first sample is
 *   `arrival − samples / rate`.
 * - Consecutive chunks continue each other's timeline, so arrival jitter
 *   doesn't bunch or stretch the trace.
 * - Each chunk is stretched or squeezed slightly (at most ±12%) to pull that
 *   timeline back toward arrival, so a monitor whose real rate differs a
 *   little from what it declares still draws a smooth trace in real time.
 * - If the timeline still ends up too far from arrival (a badly wrong rate,
 *   a stalled socket), the chunk is re-anchored to its arrival: a short gap
 *   or overlap instead of a trace that slides away from the other lanes.
 *
 * The renderer plays every lane at the same `now − delay`, with the delay
 * sized by the slowest channel's chunks, and asks each lane for the samples
 * in the frame's time window. A lane with nothing for that window leaves a
 * gap; it never holds the others back or runs ahead of them.
 */

const MIN_DELAY_S = 0.5;
/** Some gateways batch four seconds or more per message. */
const MAX_DELAY_S = 8;
/** Drift between the continuous timeline and arrival allowed before re-anchoring. */
const MIN_DRIFT_TOLERANCE_S = 0.5;
/** How hard each second of samples pulls the timeline toward arrival. */
const DRIFT_CORRECTION_PER_S = 0.25;
/** Most a chunk is stretched or squeezed to correct drift. */
const MAX_STRETCH = 0.12;
/** Samples older than this behind the play head are dropped. */
const KEEP_BEHIND_S = 0.25;
/** Most history kept while nothing is drawing (panel paused or off screen). */
const MAX_QUEUE_S = 15;
/** Arrival gaps longer than this are outages, not the gateway's rhythm. */
const MAX_INTERVAL_S = 12;

interface Segment {
  /** Time of `samples[0]`, in seconds. */
  start: number;
  /** Seconds between samples. */
  step: number;
  samples: number[];
  /** Index of the next sample not yet handed out. */
  next: number;
}

export interface TimedSample {
  time: number;
  value: number;
}

export class Playout {
  /** Declared samples per second of the latest chunk. */
  rate = 0;
  private segments: Segment[] = [];
  /** Smoothed chunk length in seconds. */
  private chunkSeconds = 0;
  /** Smoothed time between chunk arrivals in seconds. */
  private intervalSeconds = 0;
  private lastArrival: number | null = null;
  /** End of the timeline, remembered after its samples were handed out. */
  private lastEnd: number | null = null;

  /** How often fresh samples turn up: the longer of chunk and arrival gap. */
  get cadenceSeconds() {
    return Math.max(this.chunkSeconds, this.intervalSeconds);
  }

  /**
   * How far behind real time this channel needs to play so the next chunk
   * is in before the play head gets there: one cadence, plus a quarter of
   * one (at least half a second) for arrival jitter.
   */
  get delaySeconds() {
    const cadence = this.cadenceSeconds;
    return Math.min(
      MAX_DELAY_S,
      Math.max(MIN_DELAY_S, cadence + Math.max(0.5, cadence / 4)),
    );
  }

  /** Time of the first queued sample after `time`, or null if none. */
  firstAfter(time: number): number | null {
    for (const segment of this.segments) {
      const { start, step, samples } = segment;
      const index = Math.max(
        segment.next,
        Math.floor((time - start) / step) + 1,
      );
      if (index < samples.length) return start + index * step;
    }
    return null;
  }

  /** Whether there are samples around `time` (seconds, page clock). */
  covers(time: number) {
    return this.segments.some((segment) => {
      const end = segment.start + segment.samples.length * segment.step;
      return segment.start <= time && time <= end + segment.step;
    });
  }

  /** Time just after the last queued sample, or null when nothing is queued. */
  get end(): number | null {
    const last = this.segments.at(-1);
    return last ? last.start + last.samples.length * last.step : null;
  }

  get queued() {
    return this.segments.reduce(
      (sum, segment) => sum + segment.samples.length - segment.next,
      0,
    );
  }

  /** Queues a chunk that arrived at `arrival` (seconds, page clock). */
  push(samples: number[], rate: number, arrival: number) {
    if (rate !== this.rate) this.reset(rate);
    if (samples.length === 0) return;

    const seconds = samples.length / rate;
    this.chunkSeconds = this.chunkSeconds
      ? this.chunkSeconds * 0.8 + seconds * 0.2
      : seconds;
    if (this.lastArrival !== null) {
      const gap = arrival - this.lastArrival;
      if (gap > 0 && gap <= MAX_INTERVAL_S)
        this.intervalSeconds = this.intervalSeconds
          ? this.intervalSeconds * 0.8 + gap * 0.2
          : gap;
    }
    this.lastArrival = arrival;

    const anchored = arrival - seconds;
    const continued = this.end ?? this.lastEnd;
    const tolerance = Math.max(MIN_DRIFT_TOLERANCE_S, this.cadenceSeconds / 2);
    let start = anchored;
    let step = 1 / rate;
    if (continued !== null && Math.abs(continued - anchored) <= tolerance) {
      // Positive drift: the timeline runs ahead of arrival, so squeeze.
      const drift = continued - anchored;
      const stretch = Math.max(
        -MAX_STRETCH,
        Math.min(MAX_STRETCH, -DRIFT_CORRECTION_PER_S * drift),
      );
      start = continued;
      step *= 1 + stretch;
    }

    // Re-anchoring earlier than queued data: newest wins, drop the overlap.
    this.truncateFrom(start);
    this.segments.push({ start, step, samples, next: 0 });
    this.dropBefore(arrival - MAX_QUEUE_S);
  }

  /**
   * Hands out the samples timed in (from, to], oldest first, and forgets
   * anything older. Calls `emit` rather than allocating per frame.
   */
  take(from: number, to: number, emit: (time: number, value: number) => void) {
    for (const segment of this.segments) {
      const { start, step, samples } = segment;
      // Skip what is already behind the window.
      const first = Math.max(
        segment.next,
        Math.floor((from - start) / step) + 1,
      );
      segment.next = Math.max(segment.next, Math.min(first, samples.length));
      while (segment.next < samples.length) {
        const time = start + segment.next * step;
        if (time > to) break;
        if (time > from) emit(time, samples[segment.next]);
        segment.next += 1;
      }
      if (segment.next < samples.length) break;
    }
    this.dropBefore(to - KEEP_BEHIND_S);
  }

  reset(rate = this.rate) {
    this.rate = rate;
    this.segments = [];
    this.chunkSeconds = 0;
    this.intervalSeconds = 0;
    this.lastArrival = null;
    this.lastEnd = null;
  }

  private dropBefore(time: number) {
    while (this.segments.length > 0) {
      const segment = this.segments[0];
      const done = segment.next >= segment.samples.length;
      const ended =
        segment.start + segment.samples.length * segment.step <= time;
      if (!done && !ended) break;
      this.lastEnd = segment.start + segment.samples.length * segment.step;
      this.segments.shift();
    }
  }

  private truncateFrom(time: number) {
    while (this.segments.length > 0) {
      const last = this.segments.at(-1)!;
      if (last.start >= time) {
        this.segments.pop();
        continue;
      }
      const keep = Math.ceil((time - last.start) / last.step);
      if (keep < last.samples.length) {
        last.samples = last.samples.slice(0, keep);
        last.next = Math.min(last.next, keep);
      }
      break;
    }
  }
}
