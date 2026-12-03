import type { Observation } from "@/features/monitor/protocol";

/** A gateway observation with every field null, as the gateway sends it. */
export function observation(patch: Partial<Observation>): Observation {
  return {
    observation_id: "heart-rate",
    device_id: "192.168.1.14",
    "date-time": "2026-12-03 14:02:51",
    "patient-id": "MRN-0042",
    "patient-name": null,
    status: "final",
    value: null,
    unit: null,
    interpretation: null,
    "low-limit": null,
    "high-limit": null,
    systolic: null,
    diastolic: null,
    map: null,
    "wave-name": null,
    resolution: null,
    "sampling rate": null,
    "data-baseline": null,
    "data-low-limit": null,
    "data-high-limit": null,
    data: null,
    ...patch,
  };
}

export const heartRate = (
  value: number | null,
  patch: Partial<Observation> = {},
) =>
  observation({
    observation_id: "heart-rate",
    value,
    unit: "bpm",
    interpretation: "normal",
    "low-limit": 50,
    "high-limit": 120,
    ...patch,
  });
