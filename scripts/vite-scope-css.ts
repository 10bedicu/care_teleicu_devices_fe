import type { AtRule, Container, Plugin as PostcssPlugin, Rule } from "postcss";
import type { Plugin } from "vite";

/** Layers whose rules stay global: tokens, resets and @property fallbacks. */
const GLOBAL_LAYERS = new Set(["theme", "base", "properties"]);

/** At-rules whose child "rules" are not selectors (keyframe steps, etc.). */
const OPAQUE_AT_RULES = new Set([
  "keyframes",
  "-webkit-keyframes",
  "property",
  "font-face",
  "counter-style",
  "page",
]);

const ROOT_LIKE = /^(?::root|:host|html|body)\b/;

/** Split a selector list on top-level commas (ignores commas inside `()`/`[]`). */
export function splitSelectors(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of selector) {
    if (char === "(" || char === "[") depth++;
    if (char === ")" || char === "]") depth--;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function scopeSelector(selector: string, scope: string): string {
  // Already scoped only if it starts with the scope class itself, not with a
  // longer class that shares its prefix (.teleicu vs .teleicu-ecg-paper).
  const escaped = scope.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const scoped = new RegExp(`^${escaped}(?![\\w-])`);
  return splitSelectors(selector)
    .map((part) =>
      ROOT_LIKE.test(part) || scoped.test(part) ? part : `${scope} ${part}`,
    )
    .join(", ");
}

function shouldScope(rule: Rule): boolean {
  let parent: Container | undefined = rule.parent;
  while (parent && parent.type !== "root") {
    // Nested rules inherit the scope of the rule they sit in.
    if (parent.type === "rule") return false;
    if (parent.type === "atrule") {
      const atRule = parent as AtRule;
      const name = atRule.name.toLowerCase();
      if (OPAQUE_AT_RULES.has(name)) return false;
      if (name === "layer" && GLOBAL_LAYERS.has(atRule.params.trim())) {
        return false;
      }
    }
    parent = parent.parent as Container | undefined;
  }
  return true;
}

export function scopePostcssPlugin(scope: string): PostcssPlugin {
  return {
    postcssPlugin: "teleicu-scope",
    Once(root) {
      root.walkRules((rule) => {
        if (shouldScope(rule))
          rule.selector = scopeSelector(rule.selector, scope);
      });
    },
  };
}

/**
 * Rewrites the built stylesheet so every utility and component rule only
 * matches inside `scope`. Runs after Tailwind, which `css.postcss` can't see.
 */
export function scopeCss(scope: string): Plugin {
  return {
    name: "teleicu-scope-css",
    enforce: "post",
    async generateBundle(_options, bundle) {
      const postcss = (await import("postcss")).default;
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (asset.type !== "asset" || !fileName.endsWith(".css")) continue;
        const result = await postcss([scopePostcssPlugin(scope)]).process(
          String(asset.source),
          { from: fileName },
        );
        asset.source = result.css;
      }
    },
  };
}
