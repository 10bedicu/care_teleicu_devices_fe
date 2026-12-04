import { z } from "zod";

import { parseConfig, toConfigJsonSchema } from "@/widgets/schema";

/**
 * The readings widget has nothing to configure: waveforms moved to their own
 * widget. An empty schema still gives CARE's editor something to validate.
 */
export const bedsideMonitorConfigSchema = z.object({});

export const bedsideMonitorConfigJsonSchema = toConfigJsonSchema(
  bedsideMonitorConfigSchema,
);

export const parseBedsideMonitorConfig = (raw: unknown) =>
  parseConfig(bedsideMonitorConfigSchema, raw);
