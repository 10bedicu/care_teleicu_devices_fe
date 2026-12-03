import { Link } from "@tanstack/react-router";
import { MonitorOff } from "lucide-react";
import type { ReactNode } from "react";

import { useEncounterDevices } from "@/features/devices/hooks";
import {
  CARE_TYPES,
  type MonitorDevice,
  deviceName,
} from "@/features/devices/types";
import { monitorEndpoint } from "@/features/monitor/endpoint";
import { useMonitorFeed } from "@/features/monitor/use-monitor-feed";
import type { WaveChannel } from "@/features/monitor/waveform/channel";
import { useTranslation } from "@/lib/i18n";
import { usePersistentState } from "@/lib/storage";
import type { EncounterWidgetProps } from "@/types/care";
import {
  WAVEFORM_CHANNELS,
  parseBedsideMonitorConfig,
} from "@/widgets/bedside-monitor/config";
import {
  FeedNotice,
  FeedStatusBadge,
} from "@/widgets/bedside-monitor/feed-status";
import { LinkMonitor } from "@/widgets/bedside-monitor/link-monitor";
import {
  SetupNotice,
  devicePath,
} from "@/widgets/bedside-monitor/setup-notice";
import { VitalsGrid } from "@/widgets/bedside-monitor/vitals-grid";
import { WaveformSection } from "@/widgets/bedside-monitor/waveform-panel";

import { Skeleton } from "@/components/ui/skeleton";

import { PluginRoot } from "@/components/plugin-root";
import { WidgetPanel } from "@/components/widget-panel";
import {
  ConfigNotice,
  WidgetEmpty,
  WidgetError,
  WidgetLoading,
} from "@/components/widget-states";

/** Draw lanes in monitor order whatever order the config lists them. */
const orderChannels = (channels: WaveChannel[]) =>
  WAVEFORM_CHANNELS.filter((channel) => channels.includes(channel));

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
  const { config, invalidKeys } = parseBedsideMonitorConfig(rawConfig);
  const devices = useEncounterDevices<MonitorDevice>(
    encounter,
    CARE_TYPES.monitor,
  );
  const [chosenId, setChosenId] = usePersistentState<string | null>(
    `monitor:${encounter.id}`,
    null,
  );

  const panelTitle = title || t("bedside_monitor");
  const panel = (children: ReactNode, actions?: ReactNode) => (
    <WidgetPanel
      title={panelTitle}
      actions={actions}
      storageKey="bedside_monitor"
    >
      <ConfigNotice keys={invalidKeys} />
      {children}
    </WidgetPanel>
  );

  if (devices.isLoading) return panel(<WidgetLoading />);
  if (devices.error) return panel(<WidgetError onRetry={devices.refetch} />);

  if (devices.linked.length === 0) {
    if (devices.atLocation.length > 0) {
      return panel(
        <LinkMonitor
          devices={devices.atLocation}
          encounter={encounter}
          readOnly={readOnly}
        />,
      );
    }
    return panel(
      <WidgetEmpty
        icon={<MonitorOff className="size-8 text-placeholder-foreground" />}
        title={t("no_monitor_title")}
        description={t("no_monitor_description", {
          location: encounter.current_location?.name ?? t("this_bed"),
        })}
      />,
    );
  }

  const device =
    devices.linked.find((candidate) => candidate.id === chosenId) ??
    devices.linked[0];
  const endpoint = monitorEndpoint(device);
  const picker = devices.linked.length > 1 && (
    <MonitorPicker
      devices={devices.linked}
      value={device.id}
      onChange={setChosenId}
    />
  );

  if (endpoint.kind !== "ok") {
    return panel(
      <div className="space-y-2">
        {picker}
        <SetupNotice
          endpoint={endpoint}
          device={device}
          facilityId={encounter.facility.id}
        />
      </div>,
    );
  }

  return (
    <LiveMonitor
      // A different socket is a different feed: reset local state with it.
      key={endpoint.url}
      url={endpoint.url}
      device={device}
      locationName={encounter.current_location?.name}
      facilityId={encounter.facility.id}
      waveforms={config.show_waveforms ? config.waveform_channels : null}
      picker={picker}
      panel={panel}
    />
  );
}

function LiveMonitor({
  url,
  device,
  locationName,
  facilityId,
  waveforms,
  picker,
  panel,
}: {
  url: string;
  device: MonitorDevice;
  locationName?: string;
  facilityId: string;
  /** Channels to draw, or null when the workspace keeps waveforms off. */
  waveforms: WaveChannel[] | null;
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
        {picker || (
          <span className="truncate">
            {deviceName(device)}
            {locationName && (
              <>
                <span
                  aria-hidden="true"
                  className="px-1.5 text-placeholder-foreground"
                >
                  ·
                </span>
                {locationName}
              </>
            )}
          </span>
        )}
      </div>

      <FeedNotice feed={feed} gatewayName={gatewayName} />

      {feed.hasData ? (
        <VitalsGrid vitals={feed.vitals} dimmed={!live} animate={live} />
      ) : (
        <VitalsSkeleton />
      )}

      {waveforms && waveforms.length > 0 && (
        <WaveformSection
          url={url}
          channels={orderChannels(waveforms)}
          vitals={feed.vitals}
          live={live}
        />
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

function MonitorPicker({
  devices,
  value,
  onChange,
}: {
  devices: MonitorDevice[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="flex min-w-0 items-center gap-2">
      <span className="sr-only">{t("choose_monitor")}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 min-w-0 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground"
      >
        {devices.map((device) => (
          <option key={device.id} value={device.id}>
            {deviceName(device)}
          </option>
        ))}
      </select>
    </label>
  );
}
