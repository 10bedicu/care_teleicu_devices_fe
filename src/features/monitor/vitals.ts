import type {
  Interpretation,
  Observation,
  ObservationId,
  ObservationMessage,
} from "@/features/monitor/protocol";

/** Whether a value sits outside the monitor's alarm limits. */
export type Flag = "high" | "low" | null;

export interface Reading {
  value: number | null;
  unit: string | null;
  low: number | null;
  high: number | null;
  flag: Flag;
  /** Technical alarm from the monitor ("Leads Off", "Probe Unplugged"…). */
  alarm: string | null;
  /** When the monitor measured it (epoch ms), from the gateway's clock. */
  measuredAt: number | null;
}

export interface BloodPressure {
  systolic: Reading;
  diastolic: Reading;
  mean: Reading;
  measuredAt: number | null;
}

export type ScalarVital = "hr" | "pr" | "spo2" | "rr" | "t1" | "t2";

export type Vitals = Partial<Record<ScalarVital, Reading>> & {
  nibp?: BloodPressure;
};

const SCALARS: Partial<Record<ObservationId, ScalarVital>> = {
  "heart-rate": "hr",
  "pulse-rate": "pr",
  SpO2: "spo2",
  "respiratory-rate": "rr",
  "body-temperature1": "t1",
  "body-temperature2": "t2",
};

/**
 * The gateway sends local wall-clock time without a zone
 * ("2026-12-03 14:02:51"). Read it as the browser's local time, which is
 * right whenever the gateway and the viewer share a time zone.
 */
export function parseGatewayTime(
  text: string | null | undefined,
): number | null {
  const match = text?.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/,
  );
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match.map(Number);
  const time = new Date(y, mo - 1, d, h, mi, s).getTime();
  return Number.isNaN(time) ? null : time;
}

export function flagOf(
  value: number | null,
  low: number | null,
  high: number | null,
  interpretation: Interpretation | null,
): Flag {
  if (value === null) return null;
  if (interpretation === "high" || interpretation === "low") {
    return interpretation;
  }
  if (high !== null && value > high) return "high";
  if (low !== null && value < low) return "low";
  return null;
}

/** "Message-Leads Off" → "Leads Off"; normal statuses → null. */
export function technicalAlarm(
  status: string | null | undefined,
): string | null {
  if (!status?.startsWith("Message-")) return null;
  return status.slice("Message-".length).trim() || null;
}

/** HL7 units as clinicians write them: "deg C" → "°C". */
export function displayUnit(unit: string | null | undefined): string | null {
  if (!unit) return null;
  return unit.replace(
    /^deg\s*([CF])$/i,
    (_, scale: string) => `°${scale.toUpperCase()}`,
  );
}

function sameReading(a: Reading | undefined, b: Reading): boolean {
  return (
    !!a &&
    a.value === b.value &&
    a.unit === b.unit &&
    a.low === b.low &&
    a.high === b.high &&
    a.flag === b.flag &&
    a.alarm === b.alarm &&
    a.measuredAt === b.measuredAt
  );
}

function reading(
  source: Pick<
    Observation,
    "value" | "unit" | "interpretation" | "low-limit" | "high-limit"
  >,
  alarm: string | null,
  measuredAt: number | null,
): Reading {
  const value = typeof source.value === "number" ? source.value : null;
  const low = source["low-limit"] ?? null;
  const high = source["high-limit"] ?? null;
  return {
    value,
    unit: displayUnit(source.unit),
    low,
    high,
    flag: flagOf(value, low, high, source.interpretation ?? null),
    alarm,
    measuredAt,
  };
}

export interface AppliedMessage {
  vitals: Vitals;
  /** false when the gateway reports the monitor disconnected, true when it
   *  relays data, null when the message says neither. */
  monitorOnline: boolean | null;
  waveforms: Observation[];
}

/**
 * Folds one gateway message into the current readings. Unchanged readings
 * keep their identity, so memoised tiles skip re-rendering.
 */
export function applyMessage(
  previous: Vitals,
  message: ObservationMessage,
): AppliedMessage {
  const vitals: Vitals = { ...previous };
  const waveforms: Observation[] = [];
  let monitorOnline: boolean | null = null;

  for (const observation of message) {
    if (!observation || typeof observation !== "object") continue;
    const id = observation.observation_id;

    if (observation.status === "Disconnected") {
      monitorOnline = false;
      continue;
    }
    if (id === "device-connection") {
      if (observation.status === "Connected") monitorOnline = true;
      continue;
    }
    if (id === "waveform" || id?.startsWith("waveform_")) {
      waveforms.push(observation);
      monitorOnline ??= true;
      continue;
    }

    const measuredAt = parseGatewayTime(observation["date-time"]);
    const alarm = technicalAlarm(observation.status);

    if (id === "blood-pressure") {
      const { systolic, diastolic, map } = observation;
      if (!systolic || !diastolic) continue;
      const next: BloodPressure = {
        systolic: reading(systolic, alarm, measuredAt),
        diastolic: reading(diastolic, alarm, measuredAt),
        mean: reading(
          map ?? {
            value: null,
            unit: null,
            interpretation: null,
            "low-limit": null,
            "high-limit": null,
          },
          alarm,
          measuredAt,
        ),
        measuredAt,
      };
      const prev = previous.nibp;
      const unchanged =
        prev &&
        sameReading(prev.systolic, next.systolic) &&
        sameReading(prev.diastolic, next.diastolic) &&
        sameReading(prev.mean, next.mean);
      vitals.nibp = unchanged ? prev : next;
      monitorOnline ??= true;
      continue;
    }

    const key = SCALARS[id];
    if (!key) continue;
    const next = reading(observation, alarm, measuredAt);
    // A reading's age matters only for intermittent vitals; the stream's age
    // is tracked by the feed. Ignore measuredAt churn on continuous ones.
    const prev = previous[key];
    vitals[key] =
      prev && sameReading(prev, { ...next, measuredAt: prev.measuredAt })
        ? prev
        : next;
    monitorOnline ??= true;
  }

  return { vitals, monitorOnline, waveforms };
}
