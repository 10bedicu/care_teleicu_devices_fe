import { z } from "zod";

import type { JsonSchema } from "@/types/care";

/**
 * Widget config is declared once, in zod, and serves two jobs:
 *
 * 1. `toConfigJsonSchema` hands CARE's workspace editor a JSON Schema it can
 *    render (draft 2020-12, only the keywords care_fe's form supports).
 * 2. `parseConfig` reads whatever the workspace saved, because CARE does
 *    not validate plugin config at render time and drops `default`s.
 *
 * Labels are plain English: the editor runs each through `t()` with the text
 * as its fallback, so they always read well. Avoid ":" in labels; i18next
 * treats it as a namespace separator.
 */

/** Option labels for an enum: becomes a titled `oneOf` in the schema. */
export const OPTION_TITLES = "x-option-titles";

/** Renders a boolean as a switch row instead of a checkbox. */
export const SWITCH = { "x-ui": { control: "switch" } } as const;

type Node = Record<string, unknown>;

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Replaces `enum` + option titles with the titled `oneOf` the editor labels. */
function applyOptionTitles(node: Node): Node {
  const out: Node = { ...node };
  const titles = out[OPTION_TITLES];
  if (isNode(titles) && Array.isArray(out.enum)) {
    out.oneOf = out.enum.map((value) => ({
      const: value,
      title:
        typeof titles[String(value)] === "string"
          ? titles[String(value)]
          : String(value),
    }));
    delete out.enum;
  }
  delete out[OPTION_TITLES];

  if (isNode(out.properties)) {
    out.properties = Object.fromEntries(
      Object.entries(out.properties).map(([key, value]) => [
        key,
        isNode(value) ? applyOptionTitles(value) : value,
      ]),
    );
  }
  if (isNode(out.items)) out.items = applyOptionTitles(out.items);
  return out;
}

export function toConfigJsonSchema(schema: z.ZodObject): JsonSchema {
  const json = z.toJSONSchema(schema, {
    target: "draft-2020-12",
    io: "input",
  }) as Node;
  return applyOptionTitles(json);
}

export interface ParsedConfig<T> {
  config: T;
  /** Keys whose saved value was invalid and fell back to the default. */
  invalidKeys: string[];
}

/**
 * Parses saved workspace config. Never throws: an invalid field falls back to
 * its default and is reported, so one bad value can't take a widget down.
 * Every field in `schema` must have a default.
 */
export function parseConfig<S extends z.ZodObject>(
  schema: S,
  raw: unknown,
): ParsedConfig<z.output<S>> {
  const input = isNode(raw) ? raw : {};
  const whole = schema.safeParse(input);
  if (whole.success) return { config: whole.data, invalidKeys: [] };

  const config: Node = {};
  const invalidKeys: string[] = [];
  for (const [key, field] of Object.entries(schema.shape)) {
    const fieldSchema = field as z.ZodType;
    const result = fieldSchema.safeParse(input[key]);
    if (result.success) {
      config[key] = result.data;
    } else {
      invalidKeys.push(key);
      config[key] = fieldSchema.parse(undefined);
    }
  }
  return { config: config as z.output<S>, invalidKeys };
}
