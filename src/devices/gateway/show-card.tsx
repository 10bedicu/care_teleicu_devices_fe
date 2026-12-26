import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Activity, Cctv, Pause, Play, RefreshCw } from "lucide-react";
import { type ReactNode, useEffect } from "react";

import { deviceApi, deviceKeys } from "@/features/devices/api";
import {
  CARE_TYPES,
  type CameraDevice,
  type GatewayMetadata,
  type MonitorDevice,
  deviceName,
} from "@/features/devices/types";
import { useGatewayProbe } from "@/features/gateway/health";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { DeviceShowCardProps } from "@/types/care";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { DeviceCard } from "@/components/device-card";
import { PluginRoot } from "@/components/plugin-root";

import { gatewayIdOf } from "@/devices/gateway-id";
import { ProbeVerdict } from "@/devices/gateway/connection-test";
import { UptimeCard } from "@/devices/uptime-card";

export const devicePath = (facilityId: string, deviceId: string) =>
  `/facility/${facilityId}/settings/devices/${deviceId}`;

export default function GatewayShowCard(props: DeviceShowCardProps) {
  return (
    <PluginRoot>
      <div className="space-y-4">
        <GatewayHealthCard {...props} />
        <ConnectedDevices {...props} />
        <UptimeCard {...props} />
      </div>
    </PluginRoot>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-sm font-medium text-neutral-700">{label}</dt>
      <dd className="m-0 text-sm break-words">{children}</dd>
    </div>
  );
}

function ServiceState({ up }: { up: boolean | null }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          up === null ? "bg-neutral-300" : up ? "bg-green-600" : "bg-red-500",
        )}
      />
      {up === null
        ? t("gateway_state_unknown")
        : up
          ? t("gateway_state_running")
          : t("gateway_state_down")}
    </span>
  );
}

function GatewayHealthCard({ device }: DeviceShowCardProps) {
  const { t } = useTranslation();
  const meta = device.care_metadata as Partial<GatewayMetadata>;
  const endpoint = meta.endpoint_address?.trim() || null;
  const insecure = !!meta.insecure;
  const probe = useGatewayProbe(endpoint, insecure);
  const { check } = probe;

  useEffect(() => {
    void check();
  }, [check]);

  const health = probe.result?.ok ? probe.result.health : null;
  const stats = probe.stats;

  return (
    <DeviceCard
      title={t("gateway_health")}
      description={t("gateway_health_description")}
      actions={
        endpoint && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={probe.checking || probe.monitoring}
              onClick={() => void check()}
            >
              <RefreshCw aria-hidden="true" />
              {t("gateway_check_now")}
            </Button>
            <Button
              type="button"
              variant={probe.monitoring ? "secondary" : "outline"}
              size="sm"
              aria-pressed={probe.monitoring}
              onClick={() => probe.setMonitoring(!probe.monitoring)}
            >
              {probe.monitoring ? (
                <Pause aria-hidden="true" />
              ) : (
                <Play aria-hidden="true" />
              )}
              {probe.monitoring
                ? t("gateway_stop_monitoring")
                : t("gateway_monitor")}
            </Button>
          </>
        )
      }
    >
      {!endpoint ? (
        <p className="m-0 text-sm text-muted-foreground">
          {t("gateway_no_address")}
        </p>
      ) : (
        <div className="space-y-4">
          <dl className="m-0 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Detail label={t("gateway_address")}>
              <span className="inline-flex flex-wrap items-center gap-2">
                <code className="font-mono text-[13px]">{endpoint}</code>
                <Badge variant={insecure ? "warning" : "success"} size="sm">
                  {insecure
                    ? t("gateway_scheme_http")
                    : t("gateway_scheme_https")}
                </Badge>
              </span>
            </Detail>
            <Detail label={t("gateway_service_server")}>
              <ServiceState up={health ? health.server : null} />
            </Detail>
            <Detail label={t("gateway_service_database")}>
              <ServiceState up={health ? health.database : null} />
            </Detail>
          </dl>

          {probe.result && !probe.result.ok && (
            <ProbeVerdict result={probe.result} />
          )}

          <div className="rounded-lg border border-neutral-200 p-3">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-neutral-700">
                {t("gateway_latency")}
              </span>
              {stats && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t("gateway_latency_stats", { ...stats })}
                </span>
              )}
            </div>
            {stats ? (
              <div className="flex items-end gap-4">
                <span className="text-3xl leading-none font-semibold tabular-nums">
                  {stats.current}
                  <span className="ml-1 text-sm font-normal text-muted-foreground">
                    {t("unit_ms")}
                  </span>
                </span>
                <Sparkline samples={probe.samples} />
              </div>
            ) : (
              <p className="m-0 text-sm text-muted-foreground">
                {probe.checking
                  ? t("gateway_testing")
                  : t("gateway_no_samples")}
              </p>
            )}
          </div>
        </div>
      )}
    </DeviceCard>
  );
}

/** Recent latency as a line, scaled to its own range. */
function Sparkline({ samples }: { samples: number[] }) {
  const { t } = useTranslation();
  if (samples.length < 2) return <div className="h-10 flex-1" />;
  const width = 240;
  const height = 40;
  const max = Math.max(...samples);
  const min = Math.min(...samples);
  const span = max - min || 1;
  const points = samples
    .map((value, index) => {
      const x = (index / (samples.length - 1)) * width;
      const y = height - 3 - ((value - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      role="img"
      aria-label={t("gateway_latency_trend", { count: samples.length })}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="h-10 min-w-0 flex-1 text-primary-600"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function ConnectedDevices({ device, facilityId }: DeviceShowCardProps) {
  const { t } = useTranslation();
  const cameraFilters = { care_type: CARE_TYPES.camera, limit: 100 };
  const monitorFilters = { care_type: CARE_TYPES.monitor, limit: 100 };
  const cameras = useQuery({
    queryKey: deviceKeys.list(facilityId, cameraFilters),
    queryFn: ({ signal }) =>
      deviceApi.list<CameraDevice>(facilityId, cameraFilters, signal),
    select: (data) => data.results,
  });
  const monitors = useQuery({
    queryKey: deviceKeys.list(facilityId, monitorFilters),
    queryFn: ({ signal }) =>
      deviceApi.list<MonitorDevice>(facilityId, monitorFilters, signal),
    select: (data) => data.results,
  });
  const uses = (candidate: CameraDevice | MonitorDevice) =>
    gatewayIdOf(candidate.care_metadata.gateway) === device.id;
  const linked = [
    ...(cameras.data ?? [])
      .filter(uses)
      .map((d) => ({ device: d, Icon: Cctv })),
    ...(monitors.data ?? [])
      .filter(uses)
      .map((d) => ({ device: d, Icon: Activity })),
  ];
  const loading = cameras.isLoading || monitors.isLoading;

  return (
    <DeviceCard
      title={t("gateway_devices")}
      description={t("gateway_devices_description")}
    >
      {loading ? (
        <p className="m-0 text-sm text-muted-foreground">{t("loading")}</p>
      ) : linked.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">
          {t("gateway_devices_none")}
        </p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {linked.map(({ device: item, Icon }) => (
            <li key={item.id}>
              <Link
                to={devicePath(facilityId, item.id)}
                className="flex items-center gap-3 rounded-lg border border-neutral-200 px-3 py-2.5 text-sm hover:bg-neutral-50"
              >
                <Icon
                  className="size-4 shrink-0 text-neutral-500"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {deviceName(item)}
                </span>
                <span className="font-mono text-xs text-neutral-500">
                  {item.registered_name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DeviceCard>
  );
}
