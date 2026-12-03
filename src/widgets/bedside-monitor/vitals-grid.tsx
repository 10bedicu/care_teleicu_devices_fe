import { Clock, Heart } from "lucide-react";
import type { CSSProperties } from "react";

import type { Vitals } from "@/features/monitor/vitals";
import { useTranslation } from "@/lib/i18n";
import { formatDuration, useNow } from "@/lib/time";
import { cn } from "@/lib/utils";
import {
  alarmKey,
  formatNumber,
  formatRange,
  hasValue,
} from "@/widgets/bedside-monitor/format";
import { VitalTile } from "@/widgets/bedside-monitor/vital-tile";

/** Blood pressure older than this is called out: it may no longer hold. */
const NIBP_OLD_AFTER_MS = 60 * 60_000;

/**
 * Identity colours, shared with the waveform traces in Phase 2. Literal
 * class names so Tailwind generates them.
 */
const ACCENT = {
  hr: "bg-emerald-500",
  spo2: "bg-cyan-500",
  nibp: "bg-rose-500",
  rr: "bg-amber-500",
  temp: "bg-violet-500",
} as const;

export function VitalsGrid({
  vitals,
  dimmed,
  animate,
}: {
  vitals: Vitals;
  /** Values are not current (signal lost or reconnecting). */
  dimmed: boolean;
  /** Let the heart beat (only while live). */
  animate: boolean;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const num = (value: number | null | undefined, digits = 0) =>
    formatNumber(value, locale, digits);
  const alarmText = (alarm: string | null | undefined) => {
    const key = alarmKey(alarm);
    return key ? t(key) : (alarm ?? null);
  };
  const range = (low: number | null, high: number | null, ceiling?: number) => {
    const text = formatRange(low, high, ceiling);
    return text ? t("alarm_range", { range: text }) : null;
  };

  const { hr, pr, spo2, rr, t1, t2, nibp } = vitals;

  // Heart rate comes from the ECG. Without one (no ECG, or leads off) the
  // pulse from the SpO₂ probe is still worth showing, labelled as such.
  const pulseOnly = !hr && hasValue(pr);
  const heart = pulseOnly ? pr : hr;
  const beat =
    animate && hasValue(heart) && heart.value! > 0
      ? ({ "--beat": `${60 / heart.value!}s` } as CSSProperties)
      : null;

  const now = useNow(30_000, !!nibp?.measuredAt);
  const nibpAge = nibp?.measuredAt ? now - nibp.measuredAt : null;
  const nibpOld = nibpAge !== null && nibpAge > NIBP_OLD_AFTER_MS;

  return (
    <dl
      className={cn(
        "m-0 grid grid-cols-2 gap-2 transition-opacity duration-300 @3xl/clinical-panel:grid-cols-[repeat(2,minmax(0,1fr))_minmax(0,1.5fr)_repeat(2,minmax(0,1fr))]",
        dimmed && "opacity-55",
      )}
    >
      <VitalTile
        label={pulseOnly ? t("pulse_rate") : t("heart_rate")}
        unit={heart?.unit ?? "bpm"}
        accent={ACCENT.hr}
        value={num(heart?.value)}
        flag={heart?.flag}
        alarm={alarmText(heart?.alarm)}
        detail={
          pulseOnly
            ? t("pulse_from_spo2_probe")
            : hr?.value === null && hasValue(pr)
              ? t("pulse_from_spo2_detail", { value: num(pr.value) })
              : range(heart?.low ?? null, heart?.high ?? null)
        }
        adornment={
          beat && (
            <Heart
              aria-hidden="true"
              style={beat}
              className="size-4 self-center fill-rose-500 text-rose-500 motion-safe:animate-teleicu-heartbeat"
            />
          )
        }
      />

      <VitalTile
        label={t("spo2")}
        unit={spo2?.unit ?? "%"}
        accent={ACCENT.spo2}
        value={num(spo2?.value)}
        flag={spo2?.flag}
        alarm={alarmText(spo2?.alarm)}
        detail={[
          !pulseOnly &&
            hasValue(pr) &&
            t("pulse_rate_short", { value: num(pr.value) }),
          range(spo2?.low ?? null, spo2?.high ?? null, 100),
        ]
          .filter(Boolean)
          .join(" · ")}
      />

      <VitalTile
        className="col-span-2 @3xl/clinical-panel:col-span-1"
        label={t("nibp")}
        unit={nibp?.systolic.unit ?? "mmHg"}
        accent={ACCENT.nibp}
        value={
          nibp && hasValue(nibp.systolic) && hasValue(nibp.diastolic)
            ? `${num(nibp.systolic.value)}/${num(nibp.diastolic.value)}`
            : null
        }
        flag={nibp ? (nibp.systolic.flag ?? nibp.diastolic.flag) : null}
        alarm={alarmText(nibp?.systolic.alarm)}
        detail={
          (hasValue(nibp?.mean) || nibpAge !== null) && (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              {hasValue(nibp?.mean) && (
                <span className="font-medium text-muted-foreground">
                  {t("mean_pressure", { value: num(nibp!.mean.value) })}
                </span>
              )}
              {nibpAge !== null && (
                <span
                  className={cn(
                    "inline-flex min-w-0 items-center gap-1",
                    nibpOld && "font-medium text-warning-800",
                  )}
                >
                  <Clock className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {nibpAge < 60_000
                      ? t("measured_just_now")
                      : t("measured_ago", {
                          time: formatDuration(nibpAge, locale),
                        })}
                  </span>
                </span>
              )}
            </span>
          )
        }
      />

      <VitalTile
        size="md"
        label={t("respiratory_rate")}
        unit={rr?.unit ?? "/min"}
        accent={ACCENT.rr}
        value={num(rr?.value)}
        flag={rr?.flag}
        alarm={alarmText(rr?.alarm)}
        detail={range(rr?.low ?? null, rr?.high ?? null)}
      />

      <VitalTile
        size="md"
        label={t("temperature")}
        unit={t1?.unit ?? "°C"}
        accent={ACCENT.temp}
        value={num(t1?.value, 1)}
        flag={t1?.flag}
        alarm={alarmText(t1?.alarm)}
        detail={
          hasValue(t2) && hasValue(t1)
            ? t("temperature_secondary", {
                t2: num(t2.value, 1),
                delta: num(Math.abs(t1.value! - t2.value!), 1),
              })
            : range(t1?.low ?? null, t1?.high ?? null)
        }
      />
    </dl>
  );
}
