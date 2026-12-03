const two = (n: number) => String(n).padStart(2, "0");

/** "02:45:05" — hours, minutes, seconds since the feed came up. */
export function formatElapsed(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${two(h)}:${two(m)}:${two(s)}`;
}
