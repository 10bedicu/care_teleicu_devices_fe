import { ArrowDownRight, ArrowUpRight, TriangleAlert } from "lucide-react";
import { type ReactNode, memo } from "react";

import type { Flag } from "@/features/monitor/vitals";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";

/** Shown in place of a value the monitor isn't reporting. */
export const NO_VALUE = "–";

export interface VitalTileProps {
  label: string;
  unit?: string | null;
  /** Identity colour, shared with the waveform of the same parameter. */
  accent: string;
  value: ReactNode;
  flag?: Flag;
  /** Technical alarm text; replaces the detail line. */
  alarm?: string | null;
  detail?: ReactNode;
  /** Sits right after the value (the beating heart). */
  adornment?: ReactNode;
  size?: "lg" | "md";
  className?: string;
}

/**
 * One vital, light and quiet by default. Out-of-range values take the same
 * amber treatment as core's vitals table (tint, arrow, "High"/"Low" in
 * words), so they read without relying on colour.
 */
export const VitalTile = memo(function VitalTile({
  label,
  unit,
  accent,
  value,
  flag,
  alarm,
  detail,
  adornment,
  size = "lg",
  className,
}: VitalTileProps) {
  const { t } = useTranslation();
  const flagged = !!flag;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-lg border px-3 pt-2.5 pb-3",
        flagged
          ? "border-warning-200 bg-warning-50"
          : "border-soft-border bg-soft-background",
        className,
      )}
    >
      <dt className="flex min-w-0 items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold",
            flagged ? "text-warning-900" : "text-soft-foreground",
          )}
        >
          <span
            aria-hidden="true"
            className={cn("size-2 shrink-0 rounded-[3px]", accent)}
          />
          <span className="truncate">{label}</span>
        </span>
        {flag ? (
          <Badge
            variant="warning"
            size="xs"
            className="font-semibold uppercase"
          >
            {flag === "high" ? <ArrowUpRight /> : <ArrowDownRight />}
            {flag === "high" ? t("flag_high") : t("flag_low")}
          </Badge>
        ) : (
          unit && (
            <span className="shrink-0 text-xs text-placeholder-foreground">
              {unit}
            </span>
          )
        )}
      </dt>
      <dd
        className={cn(
          "m-0 flex min-w-0 items-baseline gap-2 leading-none tracking-tight tabular-nums",
          size === "lg"
            ? "text-[2.75rem] @max-[22rem]/clinical-panel:text-[2.25rem]"
            : "text-[2rem]",
          flagged
            ? "font-bold text-warning-900"
            : "font-semibold text-foreground",
        )}
      >
        {value ?? (
          <span
            className="text-placeholder-foreground"
            aria-label={t("no_value")}
          >
            {NO_VALUE}
          </span>
        )}
        {flagged && unit && (
          <span className="text-xs font-medium tracking-normal text-warning-800">
            {unit}
          </span>
        )}
        {adornment}
      </dd>
      {alarm ? (
        <dd className="m-0 flex min-w-0 items-center gap-1 text-xs font-medium text-warning-800">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{alarm}</span>
        </dd>
      ) : (
        detail && (
          <dd
            className={cn(
              "m-0 truncate text-xs tabular-nums",
              flagged ? "text-warning-800" : "text-soft-foreground",
            )}
          >
            {detail}
          </dd>
        )
      )}
    </div>
  );
});
