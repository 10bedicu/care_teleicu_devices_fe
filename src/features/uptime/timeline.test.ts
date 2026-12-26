import assert from "node:assert/strict";
import { test } from "node:test";

import type { UptimeEvent, UptimeStatus } from "@/features/uptime/api";
import {
  daysAgo,
  formatPercent,
  formatSpan,
  periodsIn,
  segmentsIn,
  summarize,
  toPeriods,
} from "@/features/uptime/timeline";

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 23, 12, 0);

/** An event that began `startMin` minutes before NOW. */
function event(
  status: UptimeStatus,
  startMin: number,
  checkedMin = 0,
  reason = "ok",
): UptimeEvent {
  return {
    id: `${status}-${startMin}`,
    status,
    reason,
    timestamp: new Date(NOW - startMin * MIN).toISOString(),
    last_checked_at: new Date(NOW - checkedMin * MIN).toISOString(),
    gateway: null,
  };
}

test("periods run from each change to the next, oldest first", () => {
  const periods = toPeriods(
    [event("up", 10), event("down", 30, 10), event("up", 100, 30)],
    NOW,
    false,
  );
  assert.deepEqual(
    periods.map((p) => [p.status, (NOW - p.start) / MIN, (NOW - p.end) / MIN]),
    [
      ["up", 100, 30],
      ["down", 30, 10],
      ["up", 10, 0],
    ],
  );
  assert.equal(periods.at(-1)?.ongoing, true);
  assert.equal(periods.at(0)?.ongoing, false);
});

test("a stale current period ends at its last check", () => {
  const [period] = toPeriods([event("up", 300, 120)], NOW, true);
  assert.equal((NOW - period.end) / MIN, 120);
});

test("segments fill time before the first change and after the last check", () => {
  const periods = toPeriods([event("up", 50, 20)], NOW, true);
  const segments = segmentsIn(periods, NOW - 60 * MIN, NOW);
  assert.deepEqual(
    segments.map((s) => [s.kind, (s.end - s.start) / MIN]),
    [
      ["no_data", 10],
      ["up", 30],
      ["no_data", 20],
    ],
  );
});

test("segments clip periods to the window", () => {
  const periods = toPeriods([event("up", 5), event("down", 90, 5)], NOW, false);
  const segments = segmentsIn(periods, NOW - 60 * MIN, NOW);
  assert.deepEqual(
    segments.map((s) => [s.kind, (s.end - s.start) / MIN]),
    [
      ["down", 55],
      ["up", 5],
    ],
  );
});

test("uptime leaves unknown and missing time out", () => {
  const periods = toPeriods(
    [event("up", 30), event("unknown", 40, 30), event("down", 50, 40)],
    NOW,
    false,
  );
  const summary = summarize(segmentsIn(periods, NOW - 60 * MIN, NOW));
  assert.equal(summary.upMs, 30 * MIN);
  assert.equal(summary.downMs, 10 * MIN);
  assert.equal(summary.unknownMs, 10 * MIN);
  assert.equal(summary.percent, 75);
});

test("uptime is unknown when no time is known", () => {
  const periods = toPeriods([event("unknown", 30)], NOW, false);
  assert.equal(summarize(segmentsIn(periods, NOW - 60, NOW)).percent, null);
});

test("table rows are the periods in the window, newest first", () => {
  const periods = toPeriods(
    [event("up", 10), event("down", 30, 10), event("up", 2000, 30)],
    NOW,
    false,
  );
  const rows = periodsIn(periods, NOW - 1440 * MIN, NOW);
  assert.deepEqual(
    rows.map((p) => p.status),
    ["up", "down", "up"],
  );
  assert.equal(periodsIn(periods, NOW - 5 * MIN, NOW).length, 1);
});

test("percent rounds down to one decimal so any downtime stays below 100%", () => {
  assert.equal(formatPercent(99.96, "en"), "99.9%");
  assert.equal(formatPercent(99.07, "en"), "99.0%");
  assert.equal(formatPercent(100, "en"), "100%");
  assert.equal(formatPercent(75, "en"), "75.0%");
});

test("spans show the two largest units", () => {
  assert.equal(formatSpan(12 * MIN, "en"), "12 min");
  assert.equal(formatSpan(205 * MIN, "en"), "3 hr 25 min");
  assert.equal(formatSpan(120 * MIN, "en"), "2 hr");
  assert.equal(formatSpan((3 * 1440 + 7 * 60 + 5) * MIN, "en"), "3 days 7 hr");
});

test("days ago counts calendar days", () => {
  const noon = new Date(2026, 11, 23, 12, 0).getTime();
  assert.equal(daysAgo(new Date(2026, 11, 23, 0, 5).getTime(), noon), 0);
  assert.equal(daysAgo(new Date(2026, 11, 22, 23, 55).getTime(), noon), 1);
  assert.equal(daysAgo(new Date(2026, 11, 19, 15, 0).getTime(), noon), 4);
});
