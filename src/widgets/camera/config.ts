import { z } from "zod";

import {
  OPTION_TITLES,
  SWITCH,
  parseConfig,
  toConfigJsonSchema,
} from "@/widgets/schema";

export const cameraConfigSchema = z.object({
  show_controls: z
    .boolean()
    .default(true)
    .meta({
      title: "Show camera controls",
      description:
        "Pan, tilt, zoom and preset controls appear on hover or focus. People who can't edit the encounter never see them.",
      ...SWITCH,
    }),
  move_to_preset_on_open: z
    .boolean()
    .default(true)
    .meta({
      title: "Point the camera at this bed when opened",
      description:
        "Moves the camera to the bed's default preset. Everyone watching that camera sees it move.",
      ...SWITCH,
    }),
  pause_when_hidden: z
    .boolean()
    .default(true)
    .meta({
      title: "Pause video when not visible",
      description:
        "Stops the stream while the widget is off screen or the tab is in the background, to spare gateway bandwidth.",
      ...SWITCH,
    }),
  aspect_ratio: z
    .enum(["16:9", "4:3"])
    .default("16:9")
    .meta({
      title: "Aspect ratio",
      [OPTION_TITLES]: { "16:9": "Widescreen", "4:3": "Standard (4 by 3)" },
    }),
});

export type CameraConfig = z.output<typeof cameraConfigSchema>;

export const cameraConfigJsonSchema = toConfigJsonSchema(cameraConfigSchema);

export const parseCameraConfig = (raw: unknown) =>
  parseConfig(cameraConfigSchema, raw);
