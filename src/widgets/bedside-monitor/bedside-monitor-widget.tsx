import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { type MonitorDevice, deviceName } from "@/features/devices/types";
import { useMonitorFeed } from "@/features/monitor/use-monitor-feed";
import { useTranslation } from "@/lib/i18n";
import type { EncounterWidgetProps } from "@/types/care";
import { parseBedsideMonitorConfig } from "@/widgets/bedside-monitor/config";
import { VitalsGrid } from "@/widgets/bedside-monitor/vitals-grid";
import { FeedNotice, FeedStatusBadge } from "@/widgets/monitor/feed-status";
import { MonitorGate, MonitorLabel } from "@/widgets/monitor/monitor-gate";
import { devicePath } from "@/widgets/monitor/setup-notice";

import { Skeleton } from "@/components/ui/skeleton";

import { PluginRoot } from "@/components/plugin-root";
import { WidgetPanel } from "@/components/widget-panel";
import { ConfigNotice } from "@/components/widget-states";

/**
 * Live readings from the bed's monitor. Waveforms are their own widget
 * (`bedside_waveforms`), so a workspace can show either or both.
 */
export default function BedsideMonitorWidget(props: EncounterWidgetProps) {
  return (
    <PluginRoot>
      <BedsideMonitor {...props} />
    </PluginRoot>
  );
}

function BedsideMonitor({
  encounter,
  title,
  config: rawConfig,
  readOnly,
}: EncounterWidgetProps) {
  const { t } = useTranslation();
  const { invalidKeys } = parseBedsideMonitorConfig(rawConfig);

  const panel = (children: ReactNode, actions?: ReactNode) => (
    <WidgetPanel
      title={title || t("bedside_monitor")}
      actions={actions}
      storageKey="bedside_monitor"
    >
      <ConfigNotice keys={invalidKeys} />
      {children}
    </WidgetPanel>
  );

  return (
    <MonitorGate encounter={encounter} readOnly={readOnly} panel={panel}>
      {({ device, url, picker }) => (
        <LiveMonitor
          // A different socket is a different feed: reset local state with it.
          key={url}
          url={url}
          device={device}
          locationName={encounter.current_location?.name}
          facilityId={encounter.facility.id}
          picker={picker}
          panel={panel}
        />
      )}
    </MonitorGate>
  );
}

function LiveMonitor({
  url,
  device,
  locationName,
  facilityId,
  picker,
  panel,
}: {
  url: string;
  device: MonitorDevice;
  locationName?: string;
  facilityId: string;
  picker: ReactNode;
  panel: (children: ReactNode, actions?: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const feed = useMonitorFeed(url);
  const gateway = device.care_metadata.gateway;
  const gatewayName = gateway ? deviceName(gateway) : t("the_gateway");
  const live = feed.status === "live";

  return panel(
    <div className="space-y-2">
      <div className="flex min-w-0 items-center justify-between gap-2 px-1 text-xs text-soft-foreground">
        {picker || <MonitorLabel device={device} locationName={locationName} />}
      </div>

      <FeedNotice feed={feed} gatewayName={gatewayName} />

      {feed.hasData ? (
        <VitalsGrid vitals={feed.vitals} dimmed={!live} animate={live} />
      ) : (
        <VitalsSkeleton />
      )}

      <div className="flex items-center justify-between gap-2 border-t border-soft-border px-1 pt-2 text-xs text-placeholder-foreground">
        <span className="truncate">
          {t("via_gateway", { gateway: gatewayName })}
        </span>
        <Link
          to={devicePath(facilityId, device.id)}
          className="shrink-0 font-medium text-primary-700 underline-offset-2 hover:underline"
        >
          {t("device_details")}
        </Link>
      </div>
    </div>,
    <FeedStatusBadge status={feed.status} />,
  );
}

function VitalsSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("loading")}
      className="grid grid-cols-2 gap-2 @3xl/clinical-panel:grid-cols-[repeat(2,minmax(0,1fr))_minmax(0,1.5fr)_repeat(2,minmax(0,1fr))]"
    >
      <Skeleton className="h-[6.5rem] rounded-lg" />
      <Skeleton className="h-[6.5rem] rounded-lg" />
      <Skeleton className="col-span-2 h-[6.5rem] rounded-lg @3xl/clinical-panel:col-span-1" />
      <Skeleton className="h-[5.25rem] rounded-lg" />
      <Skeleton className="h-[5.25rem] rounded-lg" />
    </div>
  );
}
