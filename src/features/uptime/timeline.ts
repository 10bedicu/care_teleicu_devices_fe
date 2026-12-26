import type { UptimeEvent, UptimeStatus } from "@/features/uptime/api";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const UPTIME_WINDOWS = [
  { key: "24h", ms: DAY },
  { key: "7d", ms: 7 * DAY },
  { key: "30d", ms: 30 * DAY },
] as const;

export type UptimeWindowKey = (typeof UPTIME_WINDOWS)[number]["key"];

/** One status, from when it began until the next change. */
export interface Period {
  status: UptimeStatus;
  reason: string;
  start: number;
  end: number;
  /** The device's current status. */
  ongoing: boolean;
}

/**
 * Turns change events (in any order) into periods, oldest first. The current
 * period lasts until `now`, or only until the last check when checks have
 * stopped, so that time isn't counted as up.
 */
export function toPeriods(
  events: UptimeEvent[],
  now: number,
  stale: boolean,
): Period[] {
  const sorted = [...events].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
  );
  return sorted.map((event, index) => {
    const next = sorted.at(index + 1);
    const lastChecked = Date.parse(event.last_checked_at);
    return {
      status: event.status,
      reason: event.reason,
      start: Date.parse(event.timestamp),
      end: next
        ? Date.parse(next.timestamp)
        : stale
          ? lastChecked
          : Math.max(now, lastChecked),
      ongoing: !next,
    };
  });
}

export type SegmentKind = UptimeStatus | "no_data";

export interface Segment {
  kind: SegmentKind;
  start: number;
  end: number;
}

/** Lays periods on `[from, to]`, filling time no check covers with "no_data". */
export function segmentsIn(
  periods: Period[],
  from: number,
  to: number,
): Segment[] {
  const segments: Segment[] = [];
  let cursor = from;
  for (const period of periods) {
    const start = Math.max(period.start, from);
    const end = Math.min(period.end, to);
    if (end <= start) continue;
    if (start > cursor) {
      segments.push({ kind: "no_data", start: cursor, end: start });
    }
    segments.push({ kind: period.status, start, end });
    cursor = end;
  }
  if (cursor < to) segments.push({ kind: "no_data", start: cursor, end: to });
  return segments;
}

export interface UptimeSummary {
  upMs: number;
  downMs: number;
  unknownMs: number;
  /** Up time over known time (up and down); null when none is known. */
  percent: number | null;
}

export function summarize(segments: Segment[]): UptimeSummary {
  let upMs = 0;
  let downMs = 0;
  let unknownMs = 0;
  for (const { kind, start, end } of segments) {
    if (kind === "up") upMs += end - start;
    else if (kind === "down") downMs += end - start;
    else if (kind === "unknown") unknownMs += end - start;
  }
  const known = upMs + downMs;
  return {
    upMs,
    downMs,
    unknownMs,
    percent: known > 0 ? (upMs / known) * 100 : null,
  };
}

/** Periods that overlap `[from, to]`, newest first. */
export function periodsIn(periods: Period[], from: number, to: number) {
  return periods.filter((p) => p.end > from && p.start < to).reverse();
}

/**
 * One decimal, rounded down, so a device with any downtime never shows 100%.
 * A full 100% drops the decimal.
 */
export function formatPercent(percent: number, locale?: string) {
  const floored = Math.floor(percent * 10) / 10;
  return new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: floored === 100 ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(floored / 100);
}

/** "3 hr 25 min", "2 days 7 hr", "12 min": the two largest units. */
export function formatSpan(ms: number, locale?: string) {
  const unit = (value: number, name: "minute" | "hour" | "day") =>
    new Intl.NumberFormat(locale, {
      style: "unit",
      unit: name,
      unitDisplay: "short",
    }).format(value);
  const minutes = Math.max(0, Math.round(ms / MINUTE));
  if (minutes < 60) return unit(minutes, "minute");
  if (minutes < 24 * 60) {
    const rest = minutes % 60;
    const hours = unit(Math.floor(minutes / 60), "hour");
    return rest ? `${hours} ${unit(rest, "minute")}` : hours;
  }
  const days = unit(Math.floor(minutes / (24 * 60)), "day");
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  return hours ? `${days} ${unit(hours, "hour")}` : days;
}

/** 0 for a time today, 1 for yesterday, and so on, in local time. */
export function daysAgo(time: number, now: number) {
  const startOfDay = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  return Math.round((startOfDay(now) - startOfDay(time)) / DAY);
}
