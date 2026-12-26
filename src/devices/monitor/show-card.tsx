import { Link2, Link2Off } from "lucide-react";

import type { MonitorDevice } from "@/features/devices/types";
import { deviceName } from "@/features/devices/types";
import { monitorEndpoint } from "@/features/monitor/endpoint";
import { useMonitorFeed } from "@/features/monitor/use-monitor-feed";
import { useTranslation } from "@/lib/i18n";
import type { DeviceShowCardProps } from "@/types/care";
import { VitalsGrid } from "@/widgets/bedside-monitor/vitals-grid";
import { FeedNotice, FeedStatusBadge } from "@/widgets/monitor/feed-status";
import { SetupNotice } from "@/widgets/monitor/setup-notice";
import { WaveformSection } from "@/widgets/monitor/waveform-panel";

import { Skeleton } from "@/components/ui/skeleton";

import { DeviceCard } from "@/components/device-card";
import { PluginRoot } from "@/components/plugin-root";

import { UptimeCard } from "@/devices/uptime-card";

export default function MonitorShowCard(props: DeviceShowCardProps) {
  return (
    <PluginRoot>
      <div className="space-y-4">
        <MonitorCard {...props} />
        <UptimeCard {...props} />
      </div>
    </PluginRoot>
  );
}

function MonitorCard({ device, facilityId }: DeviceShowCardProps) {
  const { t } = useTranslation();
  const monitor = device as unknown as MonitorDevice;
  const endpoint = monitorEndpoint(monitor);
  const linked = !!device.current_encounter;

  const linkNote = (
    <span className="inline-flex items-center gap-1.5">
      {linked ? (
        <Link2 className="size-4 shrink-0" aria-hidden="true" />
      ) : (
        <Link2Off className="size-4 shrink-0" aria-hidden="true" />
      )}
      {linked ? t("monitor_linked_note") : t("monitor_unlinked_note")}
    </span>
  );

  if (endpoint.kind !== "ok") {
    return (
      <DeviceCard title={t("live_vitals")} description={linkNote}>
        <SetupNotice
          endpoint={endpoint}
          device={monitor}
          facilityId={facilityId}
        />
      </DeviceCard>
    );
  }
  return (
    <LiveVitals
      key={endpoint.url}
      url={endpoint.url}
      monitor={monitor}
      description={linkNote}
    />
  );
}

function LiveVitals({
  url,
  monitor,
  description,
}: {
  url: string;
  monitor: MonitorDevice;
  description: React.ReactNode;
}) {
  const { t } = useTranslation();
  const feed = useMonitorFeed(url);
  const live = feed.status === "live";
  const gateway = monitor.care_metadata.gateway;

  return (
    <DeviceCard
      title={t("live_vitals")}
      description={description}
      actions={<FeedStatusBadge status={feed.status} />}
    >
      {/* Same container name as the workspace panel, so the tiles lay out
          the same way at the same widths. */}
      <div className="@container/clinical-panel space-y-3">
        <FeedNotice
          feed={feed}
          gatewayName={gateway ? deviceName(gateway) : t("the_gateway")}
        />
        {feed.hasData ? (
          <VitalsGrid vitals={feed.vitals} dimmed={!live} animate={live} />
        ) : (
          <Skeleton className="h-52 w-full rounded-lg" />
        )}
        <WaveformSection
          url={url}
          channels={["ecg", "pleth", "resp"]}
          vitals={feed.vitals}
          live={live}
        />
      </div>
    </DeviceCard>
  );
}
