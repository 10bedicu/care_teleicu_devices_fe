import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Activity, TriangleAlert } from "lucide-react";
import { useState } from "react";

import {
  type UptimeStatus,
  fetchUptimeWindow,
  uptimeApi,
  uptimeKeys,
} from "@/features/uptime/api";
import {
  type Period,
  type SegmentKind,
  UPTIME_WINDOWS,
  type UptimeWindowKey,
  daysAgo,
  formatPercent,
  formatSpan,
  periodsIn,
  segmentsIn,
  summarize,
  toPeriods,
} from "@/features/uptime/timeline";
import { type TranslationKey, useTranslation } from "@/lib/i18n";
import { HttpError } from "@/lib/request";
import { formatDuration, useNow } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { DeviceShowCardProps } from "@/types/care";
import { devicePath } from "@/widgets/monitor/setup-notice";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { DeviceCard } from "@/components/device-card";

import { gatewayIdOf } from "@/devices/gateway-id";

const REFRESH_MS = 60_000;
const ROWS_SHOWN = 10;

const STATUS_STYLE: Record<UptimeStatus, { pill: string; dot: string }> = {
  up: {
    pill: "border-green-200 bg-green-50 text-green-700",
    dot: "bg-green-600",
  },
  down: { pill: "border-red-200 bg-red-50 text-red-700", dot: "bg-red-600" },
  unknown: {
    pill: "border-neutral-200 bg-neutral-100 text-neutral-700",
    dot: "bg-neutral-400",
  },
};

// Up and down differ in lightness as well as hue.
const SEGMENT_STYLE: Record<SegmentKind, string> = {
  up: "bg-green-500",
  down: "min-w-0.5 bg-red-700",
  unknown: "min-w-0.5 bg-neutral-400",
  no_data:
    "bg-[image:repeating-linear-gradient(45deg,#d4d4d4_0_2px,#fafafa_2px_5px)]",
};

const STATUS_KEYS: Record<UptimeStatus, TranslationKey> = {
  up: "uptime_status_up",
  down: "uptime_status_down",
  unknown: "uptime_status_unknown",
};

const WINDOW_KEYS: Record<
  UptimeWindowKey,
  { label: TranslationKey; title: TranslationKey; short: TranslationKey }
> = {
  "24h": {
    label: "uptime_window_24h",
    title: "uptime_window_title_24h",
    short: "uptime_window_short_24h",
  },
  "7d": {
    label: "uptime_window_7d",
    title: "uptime_window_title_7d",
    short: "uptime_window_short_7d",
  },
  "30d": {
    label: "uptime_window_30d",
    title: "uptime_window_title_30d",
    short: "uptime_window_short_30d",
  },
};

const REASON_KEYS: Record<string, TranslationKey> = {
  timeout: "uptime_reason_timeout",
  connection_error: "uptime_reason_connection_error",
  request_error: "uptime_reason_request_error",
  invalid_response: "uptime_reason_invalid_response",
  gateway_down: "uptime_reason_gateway_down",
  gateway_auth: "uptime_reason_gateway_auth",
  not_configured: "uptime_reason_not_configured",
  not_checked: "uptime_reason_not_checked",
  no_data: "uptime_reason_no_data",
  disconnected: "uptime_reason_disconnected",
};

/**
 * The device's reachability as CARE's uptime checker records it: the current
 * status, uptime over a window, a timeline and the list of changes.
 */
export function UptimeCard({ device, facilityId }: DeviceShowCardProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const now = useNow(30_000);
  const [windowKey, setWindowKey] = useState<UptimeWindowKey>("24h");
  const [showAll, setShowAll] = useState(false);
  const span =
    UPTIME_WINDOWS.find((w) => w.key === windowKey)?.ms ?? UPTIME_WINDOWS[0].ms;

  const current = useQuery({
    queryKey: uptimeKeys.current(device.id),
    queryFn: ({ signal }) => uptimeApi.current(device.id, signal),
    refetchInterval: REFRESH_MS,
  });
  const latest = current.data?.event ?? null;
  const stale = current.data?.stale ?? false;
  const history = useQuery({
    queryKey: uptimeKeys.window(device.id, windowKey),
    queryFn: ({ signal }) => fetchUptimeWindow(device.id, span, signal),
    refetchInterval: REFRESH_MS,
    placeholderData: keepPreviousData,
    enabled: !!latest,
  });

  const interval = current.data
    ? formatDuration(current.data.check_interval * 1000, locale)
    : null;
  const isGateway = device.care_type === "gateway";

  const when = (time: number) => {
    const days = daysAgo(time, now);
    const clock = new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(time);
    if (days === 0) return t("uptime_today_at", { time: clock });
    if (days === 1) return t("uptime_yesterday_at", { time: clock });
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(time);
  };
  const reasonLabel = (reason: string) => {
    if (!reason || reason === "ok") return "—";
    const http = /^http_(\d{3})$/.exec(reason);
    if (http) return t("uptime_reason_http", { code: http[1] });
    const key = REASON_KEYS[reason];
    return key ? t(key) : reason;
  };

  let body;
  if (current.isLoading) {
    body = <Skeleton className="h-40 w-full rounded-lg" />;
  } else if (current.isError) {
    body = (
      <p className="m-0 text-sm text-muted-foreground">
        {current.error instanceof HttpError && current.error.status === 404
          ? t("uptime_unavailable")
          : t("uptime_load_failed")}
      </p>
    );
  } else if (!latest) {
    const linked = isGateway || !!gatewayIdOf(device.care_metadata.gateway);
    body = (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-4 py-7 text-center">
        <Activity className="size-7 text-neutral-500" aria-hidden="true" />
        <p className="m-0 text-[15px] leading-[22px] font-semibold">
          {t("uptime_empty_title")}
        </p>
        <p className="m-0 max-w-[460px] text-sm text-neutral-600">
          {linked
            ? t("uptime_empty_body", { interval })
            : t("uptime_empty_no_gateway")}
        </p>
      </div>
    );
  } else {
    const since = Date.parse(latest.timestamp);
    const lastChecked = Date.parse(latest.last_checked_at);
    const data = history.data;
    const periods = data ? toPeriods(data.events, data.to, stale) : [];
    const segments = data ? segmentsIn(periods, data.from, data.to) : [];
    const summary = summarize(segments);
    const rows = data ? periodsIn(periods, data.from, data.to) : [];
    const windowText = WINDOW_KEYS[windowKey];
    const percent =
      summary.percent === null ? "—" : formatPercent(summary.percent, locale);
    const uptimeNote = [
      summary.percent !== null
        ? summary.downMs
          ? t("uptime_down_for", {
              duration: formatSpan(summary.downMs, locale),
            })
          : t("uptime_no_downtime")
        : !summary.unknownMs && t("uptime_no_checks_in_window"),
      summary.unknownMs > 0 &&
        t("uptime_unknown_not_counted", {
          duration: formatSpan(summary.unknownMs, locale),
        }),
    ]
      .filter(Boolean)
      .join(" · ");

    body = (
      <div className="flex flex-col gap-5">
        {stale && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900"
          >
            <TriangleAlert
              className="mt-0.5 size-5 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-0.5 text-sm">
              <p className="m-0 font-semibold">
                {t("uptime_stale_title", {
                  duration: formatSpan(now - lastChecked, locale),
                })}
              </p>
              <p className="m-0">{t("uptime_stale_body", { interval })}</p>
            </div>
          </div>
        )}

        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1.5">
            <dt className="text-sm font-medium text-neutral-700">
              {t("uptime_status")}
            </dt>
            <dd className="m-0 flex flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <StatusPill status={latest.status} />
                <span className="text-sm text-neutral-700">
                  {t("uptime_for", {
                    duration: formatSpan(now - since, locale),
                  })}
                </span>
              </span>
              <span className="text-[13px] leading-[18px] text-neutral-600">
                {t("uptime_since", { time: when(since) })}
              </span>
              {latest.status !== "up" && latest.reason !== "gateway_down" && (
                <span className="text-[13px] leading-[18px] text-neutral-600">
                  {t("uptime_reason_line", {
                    reason: reasonLabel(latest.reason),
                  })}
                </span>
              )}
              {latest.reason === "gateway_down" && latest.gateway && (
                <span className="text-[13px] leading-[18px] text-neutral-600">
                  {t("uptime_gateway_down_note")}{" "}
                  <Link
                    to={devicePath(facilityId, latest.gateway.id)}
                    className="font-medium text-primary-700 underline underline-offset-2"
                  >
                    {t("uptime_open_gateway", {
                      name:
                        latest.gateway.user_friendly_name ||
                        latest.gateway.registered_name,
                    })}
                  </Link>
                </span>
              )}
            </dd>
          </div>
          <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-1.5">
            <dt className="text-sm font-medium text-neutral-700">
              {t("uptime_percent_label", { window: t(windowText.short) })}
            </dt>
            <dd className="m-0 flex flex-col gap-0.5">
              {data ? (
                <>
                  <span className="text-2xl leading-[30px] font-semibold">
                    {percent}
                  </span>
                  <span className="text-[13px] leading-[18px] text-neutral-600">
                    {uptimeNote}
                  </span>
                </>
              ) : (
                <Skeleton className="h-12 w-32 rounded-md" />
              )}
            </dd>
          </div>
          <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-1.5">
            <dt className="text-sm font-medium text-neutral-700">
              {t("uptime_last_checked")}
            </dt>
            <dd className="m-0 flex flex-col gap-0.5">
              <span
                className={cn(
                  "text-2xl leading-[30px] font-semibold",
                  stale && "text-amber-700",
                )}
              >
                {t("uptime_ago", {
                  duration: formatDuration(now - lastChecked, locale),
                })}
              </span>
              <span className="text-[13px] leading-[18px] text-neutral-600">
                {t("uptime_checks_every", { interval })}
              </span>
            </dd>
          </div>
        </dl>

        {history.isError ? (
          <p className="m-0 text-sm text-muted-foreground">
            {t("uptime_load_failed")}
          </p>
        ) : !data ? (
          <Skeleton className="h-64 w-full rounded-lg" />
        ) : (
          <>
            <section className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h3 className="m-0 text-sm font-semibold">
                  {t(windowText.title)}
                </h3>
                <Legend />
              </div>
              <div
                role="img"
                aria-label={t("uptime_strip_label", {
                  window: t(windowText.title),
                  percent,
                  down: formatSpan(summary.downMs, locale),
                })}
                className="relative h-8 overflow-hidden rounded-md border border-neutral-200 bg-neutral-100"
              >
                {segments.map((segment) => (
                  <div
                    key={`${segment.kind}-${segment.start}`}
                    className={cn(
                      "absolute inset-y-0",
                      SEGMENT_STYLE[segment.kind],
                    )}
                    style={{
                      left: `${((segment.start - data.from) / (data.to - data.from)) * 100}%`,
                      width: `${((segment.end - segment.start) / (data.to - data.from)) * 100}%`,
                    }}
                  />
                ))}
              </div>
              <div
                aria-hidden="true"
                className="flex justify-between gap-2 text-xs text-neutral-500"
              >
                <span>{when(data.from)}</span>
                <span>{when((data.from + data.to) / 2)}</span>
                <span>{t("uptime_now")}</span>
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <h3 className="m-0 text-sm font-semibold">
                  {t("uptime_changes")}
                </h3>
                {rows.length > 0 && (
                  <span className="text-[13px] text-neutral-600">
                    {t("uptime_changes_count", { count: rows.length })}
                  </span>
                )}
              </div>
              {rows.length > 0 ? (
                <ChangesTable
                  rows={showAll ? rows : rows.slice(0, ROWS_SHOWN)}
                  when={when}
                  reasonLabel={reasonLabel}
                  locale={locale}
                />
              ) : (
                <p className="m-0 text-sm text-neutral-600">
                  {t("uptime_no_checks_in_window")}
                </p>
              )}
              {rows.length > ROWS_SHOWN && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={() => setShowAll((value) => !value)}
                >
                  {showAll
                    ? t("uptime_show_fewer")
                    : t("uptime_show_all", { count: rows.length })}
                </Button>
              )}
              {data.truncated && (
                <p className="m-0 text-[13px] text-neutral-600">
                  {t("uptime_truncated", { count: data.events.length })}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  return (
    <DeviceCard
      title={t("uptime")}
      description={
        interval &&
        t(isGateway ? "uptime_description_gateway" : "uptime_description", {
          interval,
        })
      }
      actions={
        latest && (
          <div
            role="group"
            aria-label={t("uptime_window_group")}
            className="flex gap-0.5 rounded-lg border border-neutral-200 bg-neutral-100 p-0.5"
          >
            {UPTIME_WINDOWS.map(({ key }) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === windowKey}
                onClick={() => {
                  setWindowKey(key);
                  setShowAll(false);
                }}
                className={cn(
                  "min-h-10 cursor-pointer rounded-md px-3.5 text-sm",
                  key === windowKey
                    ? "bg-white font-semibold text-neutral-950 shadow-xs"
                    : "font-medium text-neutral-600 hover:text-neutral-950",
                )}
              >
                {t(WINDOW_KEYS[key].label)}
              </button>
            ))}
          </div>
        )
      }
    >
      {body}
    </DeviceCard>
  );
}

function StatusPill({ status }: { status: UptimeStatus }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[13px] leading-[18px] font-medium whitespace-nowrap",
        STATUS_STYLE[status].pill,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full", STATUS_STYLE[status].dot)}
      />
      {t(STATUS_KEYS[status])}
    </span>
  );
}

function Legend() {
  const { t } = useTranslation();
  const items: { kind: SegmentKind; label: TranslationKey }[] = [
    { kind: "up", label: "uptime_status_up" },
    { kind: "down", label: "uptime_status_down" },
    { kind: "unknown", label: "uptime_status_unknown" },
    { kind: "no_data", label: "uptime_no_data" },
  ];
  return (
    <ul
      aria-label={t("uptime_legend")}
      className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-neutral-700"
    >
      {items.map(({ kind, label }) => (
        <li key={kind} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "size-3 rounded-[3px] border border-neutral-200",
              SEGMENT_STYLE[kind],
            )}
          />
          {t(label)}
        </li>
      ))}
    </ul>
  );
}

function ChangesTable({
  rows,
  when,
  reasonLabel,
  locale,
}: {
  rows: Period[];
  when: (time: number) => string;
  reasonLabel: (reason: string) => string;
  locale: string;
}) {
  const { t } = useTranslation();
  const headers: { label: TranslationKey; width: string }[] = [
    { label: "uptime_column_status", width: "w-[16%]" },
    { label: "uptime_column_started", width: "w-[22%]" },
    { label: "uptime_column_ended", width: "w-[22%]" },
    { label: "uptime_column_duration", width: "w-[15%]" },
    { label: "uptime_column_reason", width: "w-[25%]" },
  ];
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200">
      <table className="w-full min-w-[600px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            {headers.map(({ label, width }) => (
              <th
                key={label}
                scope="col"
                className={cn(
                  "border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-left text-[13px] font-medium text-neutral-700",
                  width,
                )}
              >
                {t(label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_tr+tr_td]:border-t [&_tr+tr_td]:border-neutral-100">
          {rows.map((row) => (
            <tr key={row.start}>
              <td className="px-3 py-2.5">
                <StatusPill status={row.status} />
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap">
                {when(row.start)}
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap">
                {row.ongoing ? t("uptime_ongoing") : when(row.end)}
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap">
                {formatSpan(row.end - row.start, locale)}
              </td>
              <td className="px-3 py-2.5 text-neutral-700">
                {reasonLabel(row.reason)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
