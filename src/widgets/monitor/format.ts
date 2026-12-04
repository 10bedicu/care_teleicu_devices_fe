import type { Reading } from "@/features/monitor/vitals";

/** Alarm limits as clinicians read them: "50–120", "≥ 90", "≤ 38". */
export function formatRange(
  low: number | null,
  high: number | null,
  ceiling?: number,
): string | null {
  const hasHigh = high !== null && (ceiling === undefined || high < ceiling);
  if (low !== null && hasHigh) return `${low}–${high}`;
  if (low !== null) return `≥ ${low}`;
  if (hasHigh) return `≤ ${high}`;
  return null;
}

export function formatNumber(
  value: number | null | undefined,
  locale?: string,
  digits = 0,
): string | null {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return null;
  }
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Monitor technical alarms mapped to translation keys, when we know them. */
const ALARM_KEYS: Record<string, string> = {
  "leads off": "alarm_leads_off",
  "probe unplugged": "alarm_probe_unplugged",
  "measurement invalid": "alarm_measurement_invalid",
  "tachy cardia": "alarm_tachycardia",
};

export function alarmKey(alarm: string | null | undefined): string | null {
  if (!alarm) return null;
  return ALARM_KEYS[alarm.trim().toLowerCase()] ?? null;
}

export const hasValue = (reading: Reading | undefined): reading is Reading =>
  reading?.value !== null && reading?.value !== undefined;
