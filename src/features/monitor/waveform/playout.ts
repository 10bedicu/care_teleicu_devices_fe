/**
 * Turns bursty chunks (the gateway relays a second or so of samples at a
 * time) into a steady stream for the sweep.
 *
 * Samples wait in a queue until it holds a little more than one chunk; from
 * then on the renderer takes exactly `rate × dt` samples per frame. If the
 * queue runs dry the trace pauses and re-buffers instead of inventing data;
 * if it grows past the latency budget (a background tab, a burst) the oldest
 * samples are dropped so the trace stays close to real time.
 */

const MIN_PREBUFFER_S = 0.4;
const MAX_PREBUFFER_S = 3;
/** How far past the prebuffer the queue may grow before we skip ahead. */
const MAX_EXTRA_LAG_S = 2;

export class Playout {
  rate = 0;
  private queue: number[] = [];
  private head = 0;
  private carry = 0;
  private buffering = true;
  /** Smoothed chunk length in seconds; sizes the prebuffer. */
  private chunkSeconds = 0;

  get queued() {
    return this.queue.length - this.head;
  }

  get isBuffering() {
    return this.buffering;
  }

  /** Seconds of samples held back before drawing starts. */
  get prebufferSeconds() {
    return Math.min(
      MAX_PREBUFFER_S,
      Math.max(MIN_PREBUFFER_S, this.chunkSeconds * 1.25),
    );
  }

  push(samples: number[], rate: number) {
    if (rate !== this.rate) this.reset(rate);
    if (samples.length === 0) return;

    const seconds = samples.length / rate;
    this.chunkSeconds = this.chunkSeconds
      ? this.chunkSeconds * 0.8 + seconds * 0.2
      : seconds;

    for (const sample of samples) this.queue.push(sample);

    const limit = Math.ceil(
      (this.prebufferSeconds + MAX_EXTRA_LAG_S) * this.rate,
    );
    if (this.queued > limit) {
      // Fell behind: keep just a prebuffer's worth of the newest samples.
      this.head = this.queue.length - Math.ceil(this.prebufferSeconds * rate);
      this.compact();
    }
  }

  /** The samples to draw for a frame that lasted `dt` seconds. */
  take(dt: number): number[] {
    if (!this.rate) return [];
    if (this.buffering) {
      if (this.queued < this.prebufferSeconds * this.rate) return [];
      this.buffering = false;
      this.carry = 0;
    }

    const wanted = this.rate * dt + this.carry;
    let count = Math.floor(wanted);
    this.carry = wanted - count;
    if (count >= this.queued) {
      // Ran dry: draw what's left, then wait for a prebuffer again.
      count = this.queued;
      this.buffering = true;
      this.carry = 0;
    }
    const out = this.queue.slice(this.head, this.head + count);
    this.head += count;
    this.compact();
    return out;
  }

  reset(rate = this.rate) {
    this.rate = rate;
    this.queue = [];
    this.head = 0;
    this.carry = 0;
    this.buffering = true;
    this.chunkSeconds = 0;
  }

  private compact() {
    if (this.head > 4096 && this.head > this.queue.length / 2) {
      this.queue = this.queue.slice(this.head);
      this.head = 0;
    }
  }
}
