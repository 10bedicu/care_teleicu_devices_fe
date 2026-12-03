/** Fraction of a lane kept clear above and below the trace. */
export const LANE_PADDING = 0.12;

export interface LaneBox {
  top: number;
  height: number;
}

/**
 * Maps a raw sample to a y coordinate inside its lane: `low` sits at the
 * bottom padding, `high` at the top. Values a little outside the promised
 * range still show; wild ones are clamped to the lane.
 */
export function sampleY(
  value: number,
  low: number,
  high: number,
  lane: LaneBox,
): number {
  const span = high - low || 1;
  const norm = Math.min(1.15, Math.max(-0.15, (value - low) / span));
  const usable = lane.height * (1 - 2 * LANE_PADDING);
  return lane.top + lane.height * LANE_PADDING + (1 - norm) * usable;
}

/**
 * A usable value range: the monitor's limits when they make sense, else the
 * range of the samples seen so far, else a unit range.
 */
export function resolveRange(
  low: number | null,
  high: number | null,
  seenMin: number,
  seenMax: number,
): [number, number] {
  if (low !== null && high !== null && high > low) return [low, high];
  if (
    Number.isFinite(seenMin) &&
    Number.isFinite(seenMax) &&
    seenMax > seenMin
  ) {
    const margin = (seenMax - seenMin) * 0.1;
    return [seenMin - margin, seenMax + margin];
  }
  return [0, 1];
}

/**
 * Splits the sweep span [from, from + distance) on a `width`-wide canvas
 * into the pieces that don't cross the right edge, for clearing ahead of
 * the cursor.
 */
export function wrapSpans(
  from: number,
  distance: number,
  width: number,
): [number, number][] {
  if (width <= 0 || distance <= 0) return [];
  const spans: [number, number][] = [];
  let start = ((from % width) + width) % width;
  let left = Math.min(distance, width);
  while (left > 0) {
    const run = Math.min(left, width - start);
    spans.push([start, run]);
    left -= run;
    start = 0;
  }
  return spans;
}
