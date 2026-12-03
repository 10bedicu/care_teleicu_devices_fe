import assert from "node:assert/strict";
import { test } from "node:test";

import { formatDuration } from "@/lib/time";

test("durations pick the largest whole unit", () => {
  assert.equal(formatDuration(42_000, "en"), "42 sec");
  assert.equal(formatDuration(12 * 60_000 + 5_000, "en"), "12 min");
  assert.equal(formatDuration(3 * 3_600_000, "en"), "3 hr");
  assert.equal(formatDuration(3 * 86_400_000, "en"), "3 days");
  assert.equal(formatDuration(-5_000, "en"), "0 sec");
});
