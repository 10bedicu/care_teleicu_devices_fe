const MAX_BACKOFF_MS = 15_000;

/** Exponential backoff from 1 s to 15 s with ±20% jitter. */
export function backoffDelay(attempt: number, random = Math.random) {
  const base = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
  return Math.round(base * (0.8 + random() * 0.4));
}
