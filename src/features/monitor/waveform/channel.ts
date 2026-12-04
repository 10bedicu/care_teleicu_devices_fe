import type { Observation, WaveName } from "@/features/monitor/protocol";

export type WaveChannel = "ecg" | "pleth" | "resp";

const ECG_LEADS = new Set<string>([
  "I",
  "II",
  "III",
  "Lead I",
  "Lead II",
  "Lead III",
  "aVR",
  "aVL",
  "aVF",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
]);

/** Lead II is the monitoring lead clinicians expect to see first. */
export const PREFERRED_ECG_LEADS = new Set(["II", "Lead II"]);

export function channelOf(
  waveName: WaveName | string | null | undefined,
): WaveChannel | null {
  if (!waveName) return null;
  if (ECG_LEADS.has(waveName)) return "ecg";
  if (waveName === "Pleth") return "pleth";
  if (waveName === "Respiration") return "resp";
  return null;
}

/** Waveform observation ids that carry the wave in the id itself. */
const ID_WAVE_NAMES: Record<string, WaveName> = {
  waveform_II: "II",
  waveform_Pleth: "Pleth",
  waveform_Respiration: "Respiration",
};

export interface WaveChunk {
  channel: WaveChannel;
  /** The lead or wave name as the monitor sent it ("II", "Pleth"…). */
  wave: string;
  /** Samples per second. */
  rate: number;
  /** Raw value range the monitor promises; null when it gave none. */
  low: number | null;
  high: number | null;
  baseline: number | null;
  samples: number[];
}

/** "250/sec", "250", "250 Hz" → 250. */
export function parseRate(text: string | null | undefined): number | null {
  const value = Number.parseFloat(text ?? "");
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function parseSamples(data: string | null | undefined): number[] {
  if (!data) return [];
  const out: number[] = [];
  for (const token of data.split(/\s+/)) {
    if (!token) continue;
    const value = Number(token);
    if (Number.isFinite(value)) out.push(value);
  }
  return out;
}

/** A gateway waveform observation as a drawable chunk, or null. */
export function toChunk(observation: Observation): WaveChunk | null {
  const wave =
    observation["wave-name"] ?? ID_WAVE_NAMES[observation.observation_id];
  const channel = channelOf(wave);
  const rate = parseRate(observation["sampling rate"]);
  if (!wave || !channel || !rate) return null;
  const samples = parseSamples(observation.data);
  if (samples.length === 0) return null;
  return {
    channel,
    wave,
    rate,
    low: observation["data-low-limit"],
    high: observation["data-high-limit"],
    baseline: observation["data-baseline"],
    samples,
  };
}

/**
 * Joins a message's consecutive chunks of the same wave into one. Gateways
 * may batch several seconds per message, one observation per second; they
 * all arrive together, and played as separate chunks each would be timed to
 * end at that same arrival, overwriting the one before.
 */
export function mergeChunks(chunks: WaveChunk[]): WaveChunk[] {
  const merged: WaveChunk[] = [];
  const byWave = new Map<string, WaveChunk>();
  for (const chunk of chunks) {
    const key = `${chunk.wave}@${chunk.rate}`;
    const open = byWave.get(key);
    if (open) {
      open.samples = [...open.samples, ...chunk.samples];
      open.low = chunk.low ?? open.low;
      open.high = chunk.high ?? open.high;
      continue;
    }
    const copy = { ...chunk, samples: [...chunk.samples] };
    byWave.set(key, copy);
    merged.push(copy);
  }
  return merged;
}
