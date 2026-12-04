import { z } from "zod";

import {
  OPTION_TITLES,
  SWITCH,
  parseConfig,
  toConfigJsonSchema,
} from "@/widgets/schema";

/*
 * Every switch is off by default, phrased so that off is the usual
 * behaviour. CARE's workspace editor ignores schema defaults and draws an
 * unsaved switch as off, so a default-on switch would look wrong there.
 */
export const cameraConfigSchema = z.object({
  hide_controls: z
    .boolean()
    .default(false)
    .meta({
      title: "Hide camera controls",
      description:
        "Pan, tilt, zoom and presets normally appear on hover or focus for people who can edit the encounter. Turn on to make this widget view only for everyone.",
      ...SWITCH,
    }),
  keep_camera_position: z
    .boolean()
    .default(false)
    .meta({
      title: "Leave the camera where it is",
      description:
        "Normally the camera turns to this bed's default preset when the widget opens, and everyone watching it sees it move. Turn on to never move it on open.",
      ...SWITCH,
    }),
  keep_streaming_when_hidden: z
    .boolean()
    .default(false)
    .meta({
      title: "Keep streaming when not visible",
      description:
        "Normally the stream pauses while the widget is off screen or the tab is in the background, to spare gateway bandwidth.",
      ...SWITCH,
    }),
  aspect_ratio: z
    .enum(["16:9", "4:3"])
    .default("16:9")
    .meta({
      title: "Aspect ratio",
      description: "Widescreen unless set.",
      [OPTION_TITLES]: { "16:9": "Widescreen", "4:3": "Standard (4 by 3)" },
    }),
});

export type CameraConfig = z.output<typeof cameraConfigSchema>;

export const cameraConfigJsonSchema = toConfigJsonSchema(cameraConfigSchema);

export const parseCameraConfig = (raw: unknown) =>
  parseConfig(cameraConfigSchema, raw);
