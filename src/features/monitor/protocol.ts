/**
 * Messages the TeleICU gateway sends on `wss://<gateway>/observations/<ip>`.
 * Mirrors `middleware/observation/types.py` in ohcnetwork/teleicu_gateway:
 * each message is a JSON array of observations for one monitor, serialised
 * with field aliases and `null` for missing values.
 *
 * Self-contained on purpose: scripts/mock-server.ts imports it too.
 */

export type ObservationId =
  | "heart-rate"
  | "ST"
  | "SpO2"
  | "pulse-rate"
  | "respiratory-rate"
  | "body-temperature1"
  | "body-temperature2"
  | "blood-pressure"
  | "waveform"
  | "device-connection"
  | "waveform_II"
  | "waveform_Pleth"
  | "waveform_Respiration";

export type Interpretation = "normal" | "low" | "high" | "NA";

/**
 * Known `status` values. Anything starting with "Message-" is a technical
 * alarm from the monitor (leads off, probe unplugged…).
 */
export type ObservationStatus =
  | "final"
  | "Message-Leads Off"
  | "Message-Measurement Invalid"
  | "Message-Tachy Cardia"
  | "Message-Probe Unplugged"
  | "Connected"
  | "Disconnected"
  | (string & {});

export type WaveName =
  | "I"
  | "II"
  | "III"
  | "Lead I"
  | "Lead II"
  | "Lead III"
  | "aVR"
  | "aVL"
  | "aVF"
  | "V1"
  | "V2"
  | "V3"
  | "V4"
  | "V5"
  | "V6"
  | "Pleth"
  | "Respiration";

export interface BloodPressureComponent {
  value: number | null;
  unit: string | null;
  interpretation: Interpretation | null;
  "low-limit": number | null;
  "high-limit": number | null;
}

export interface Observation {
  observation_id: ObservationId;
  /** The monitor's address, the same one in the socket path. */
  device_id: string;
  /** Gateway local time, "YYYY-MM-DD HH:MM:SS", no time zone. */
  "date-time": string;
  "patient-id": string;
  "patient-name": string | null;
  status: ObservationStatus | null;
  value: number | null;
  unit: string | null;
  interpretation: Interpretation | null;
  "low-limit": number | null;
  "high-limit": number | null;
  systolic: BloodPressureComponent | null;
  diastolic: BloodPressureComponent | null;
  map: BloodPressureComponent | null;
  "wave-name": WaveName | null;
  resolution: string | null;
  /** e.g. "250/sec". */
  "sampling rate": string | null;
  "data-baseline": number | null;
  "data-low-limit": number | null;
  "data-high-limit": number | null;
  /** Space-separated integer samples. */
  data: string | null;
}

export type ObservationMessage = Observation[];
