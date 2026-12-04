import assert from "node:assert/strict";
import { test } from "node:test";

import { WIDGET_TITLES } from "@/widgets/titles";

test("every widget names itself for CARE's workspace editor", () => {
  for (const [name, text] of Object.entries(WIDGET_TITLES)) {
    assert.ok(text.title && text.description, `${name} is missing text`);
    // CARE passes both through t(), which reads ":" as a namespace separator.
    assert.ok(!text.title.includes(":"), `${name} title has a ":"`);
    assert.ok(!text.description.includes(":"), `${name} description has a ":"`);
  }
});
