import { z } from "zod";

import {
  OPTION_TITLES,
  SWITCH,
  parseConfig,
  toConfigJsonSchema,
} from "@/widgets/schema";

export const WAVEFORM_CHANNELS = ["ecg", "pleth", "resp"] as const;
export type WaveformChannel = (typeof WAVEFORM_CHANNELS)[number];

export const bedsideMonitorConfigSchema = z.object({
  show_waveforms: z
    .boolean()
    .default(false)
    .meta({
      title: "Show waveforms",
      description:
        "Adds a collapsible live waveform panel below the vitals. Off by default, since the numbers alone are calmer to read.",
      ...SWITCH,
    }),
  waveform_channels: z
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
      title: "Waveform channels",
      description:
        "Which traces to draw when waveforms are shown. Leave all unticked to draw every trace.",
    }),
});

export type BedsideMonitorConfig = z.output<typeof bedsideMonitorConfigSchema>;

/** The traces to draw, in monitor order. Nothing ticked means all of them. */
export const waveformChannelsOf = (config: BedsideMonitorConfig) =>
  config.waveform_channels.length === 0
    ? [...WAVEFORM_CHANNELS]
    : WAVEFORM_CHANNELS.filter((channel) =>
        config.waveform_channels.includes(channel),
      );

export const bedsideMonitorConfigJsonSchema = toConfigJsonSchema(
  bedsideMonitorConfigSchema,
);

export const parseBedsideMonitorConfig = (raw: unknown) =>
  parseConfig(bedsideMonitorConfigSchema, raw);
