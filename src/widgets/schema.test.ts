import assert from "node:assert/strict";
import { test } from "node:test";

import {
  bedsideMonitorConfigJsonSchema,
  parseBedsideMonitorConfig,
} from "@/widgets/bedside-monitor/config";
import {
  cameraConfigJsonSchema,
  parseCameraConfig,
} from "@/widgets/camera/config";

type Node = Record<string, unknown>;
const props = (schema: Node) => schema.properties as Record<string, Node>;

test("camera schema is an object the workspace editor can render", () => {
  assert.equal(cameraConfigJsonSchema.type, "object");
  const p = props(cameraConfigJsonSchema);
  assert.equal(p.show_controls.type, "boolean");
  assert.equal(p.show_controls.title, "Show camera controls");
  assert.deepEqual(p.show_controls["x-ui"], { control: "switch" });
  assert.equal(p.show_controls.default, true);
});

test("enums become titled oneOf options and keep their type", () => {
  const aspect = props(cameraConfigJsonSchema).aspect_ratio;
  assert.equal(aspect.type, "string");
  assert.equal(aspect.enum, undefined);
  assert.deepEqual(aspect.oneOf, [
    { const: "16:9", title: "Widescreen" },
    { const: "4:3", title: "Standard (4 by 3)" },
  ]);
  assert.equal(aspect["x-option-titles"], undefined);
});

test("array of enums gets titled items for the checkbox list", () => {
  const channels = props(bedsideMonitorConfigJsonSchema).waveform_channels;
  assert.equal(channels.type, "array");
  const items = channels.items as Node;
  assert.equal(items.type, "string");
  assert.equal((items.oneOf as Node[]).length, 3);
});

test("no keyword the editor rejects", () => {
  const text = JSON.stringify([
    cameraConfigJsonSchema,
    bedsideMonitorConfigJsonSchema,
  ]);
  for (const keyword of ['"$ref"', '"anyOf"', '"allOf"', '"if"']) {
    assert.ok(!text.includes(keyword), `schema uses ${keyword}`);
  }
});

test("empty config resolves to defaults", () => {
  assert.deepEqual(parseBedsideMonitorConfig({}).config, {
    show_waveforms: false,
    waveform_channels: ["ecg", "pleth", "resp"],
  });
  assert.deepEqual(parseCameraConfig(undefined).invalidKeys, []);
});

test("one bad field falls back alone and is reported", () => {
  const { config, invalidKeys } = parseCameraConfig({
    show_controls: false,
    aspect_ratio: "21:9",
  });
  assert.equal(config.show_controls, false);
  assert.equal(config.aspect_ratio, "16:9");
  assert.deepEqual(invalidKeys, ["aspect_ratio"]);
});
