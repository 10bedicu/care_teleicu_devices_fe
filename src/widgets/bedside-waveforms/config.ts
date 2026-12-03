import { z } from "zod";

import {
  OPTION_TITLES,
  parseConfig,
  toConfigJsonSchema,
} from "@/widgets/schema";

export const WAVEFORM_CHANNELS = ["ecg", "pleth", "resp"] as const;

export const bedsideWaveformsConfigSchema = z.object({
  channels: z
    .array(
      z.enum(WAVEFORM_CHANNELS).meta({
        [OPTION_TITLES]: {
          ecg: "ECG",
          pleth: "Pleth (SpO₂)",
          resp: "Respiration",
        },
      }),
    )
    // CARE's editor shows an unsaved list with nothing ticked, so an empty
    // list means "all" rather than "none".
    .default([])
    .meta({
      title: "Channels",
      description:
        "Which traces to draw. Leave all unticked to draw every trace the monitor sends.",
    }),
});

export type BedsideWaveformsConfig = z.output<
  typeof bedsideWaveformsConfigSchema
>;

/** The traces to draw, in monitor order. Nothing ticked means all of them. */
export const waveformChannelsOf = (config: BedsideWaveformsConfig) =>
  config.channels.length === 0
    ? [...WAVEFORM_CHANNELS]
    : WAVEFORM_CHANNELS.filter((channel) => config.channels.includes(channel));

export const bedsideWaveformsConfigJsonSchema = toConfigJsonSchema(
  bedsideWaveformsConfigSchema,
);

export const parseBedsideWaveformsConfig = (raw: unknown) =>
  parseConfig(bedsideWaveformsConfigSchema, raw);
