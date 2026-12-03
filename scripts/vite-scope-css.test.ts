import assert from "node:assert/strict";
import { test } from "node:test";
import postcss from "postcss";

import {
  scopePostcssPlugin,
  scopeSelector,
  splitSelectors,
} from "./vite-scope-css";

test("splitSelectors keeps commas inside functional pseudo-classes", () => {
  assert.deepEqual(splitSelectors(".a, :where(.b, .c) > .d, .e"), [
    ".a",
    ":where(.b, .c) > .d",
    ".e",
  ]);
});

test("scopeSelector prefixes each selector and leaves root-like ones", () => {
  assert.equal(
    scopeSelector(".flex, :root, .hover\\:x:hover", ".teleicu"),
    ".teleicu .flex, :root, .teleicu .hover\\:x:hover",
  );
});

test("a class sharing the scope's prefix still gets scoped", () => {
  assert.equal(
    scopeSelector(".teleicu-ecg-paper", ".teleicu"),
    ".teleicu .teleicu-ecg-paper",
  );
  assert.equal(scopeSelector(".teleicu .flex", ".teleicu"), ".teleicu .flex");
  assert.equal(scopeSelector(".teleicu:hover", ".teleicu"), ".teleicu:hover");
});

test("plugin scopes utilities but not theme, base or keyframes", async () => {
  const css = `
@layer theme { :root { --color-red-500: red; } }
@layer base { *, ::before { box-sizing: border-box; } }
@layer utilities {
  .flex { display: flex; }
  .hover\\:bg-red:hover { @media (hover: hover) { background: red; } }
}
@keyframes spin { to { transform: rotate(360deg); } }
.custom { color: blue; }
`;
  const out = (
    await postcss([scopePostcssPlugin(".teleicu")]).process(css, {
      from: undefined,
    })
  ).css;
  assert.match(out, /:root \{ --color-red-500/);
  assert.match(out, /\*, ::before \{ box-sizing/);
  assert.match(out, /\.teleicu \.flex \{/);
  assert.match(out, /\.teleicu \.hover\\:bg-red:hover \{/);
  assert.match(out, /to \{ transform/);
  assert.match(out, /\.teleicu \.custom \{/);
});
