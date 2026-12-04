import type { ReactNode } from "react";

import { type MonitorDevice, deviceName } from "@/features/devices/types";
import { useMonitorFeed } from "@/features/monitor/use-monitor-feed";
import type { WaveChannel } from "@/features/monitor/waveform/channel";
import { useTranslation } from "@/lib/i18n";
import type { EncounterWidgetProps } from "@/types/care";
import {
  parseBedsideWaveformsConfig,
  waveformChannelsOf,
} from "@/widgets/bedside-waveforms/config";
import { FeedNotice, FeedStatusBadge } from "@/widgets/monitor/feed-status";
import { MonitorGate, MonitorLabel } from "@/widgets/monitor/monitor-gate";
import { WaveformPanel } from "@/widgets/monitor/waveform-panel";

import { PluginRoot } from "@/components/plugin-root";
import { WidgetPanel } from "@/components/widget-panel";
import { ConfigNotice } from "@/components/widget-states";

/**
 * Live waveforms from the bed's monitor on dark ECG paper. Separate from
 * the readings widget (`bedside_monitor`), so a workspace can add traces
 * only where they're wanted; each viewer can collapse it, and collapsed
 * means nothing is drawn. Both widgets share one connection per monitor.
 */
export default function BedsideWaveformsWidget(props: EncounterWidgetProps) {
  return (
    <PluginRoot>
      <BedsideWaveforms {...props} />
    </PluginRoot>
  );
}

interface PanelOptions {
  actions?: ReactNode;
  summary?: ReactNode;
  /** The waveform paper fills the body edge to edge. */
  flush?: boolean;
}

type Panel = (children: ReactNode, options?: PanelOptions) => ReactNode;

function BedsideWaveforms({
  encounter,
  title,
  config: rawConfig,
  readOnly,
}: EncounterWidgetProps) {
  const { t } = useTranslation();
  const { config, invalidKeys } = parseBedsideWaveformsConfig(rawConfig);
  const channels = waveformChannelsOf(config);

  const panel: Panel = (children, options = {}) => (
    <WidgetPanel
      title={title || t("bedside_waveforms")}
      actions={options.actions}
      summary={options.summary}
      storageKey="bedside_waveforms"
      className={options.flush ? "overflow-hidden" : undefined}
      bodyClassName={options.flush ? "p-0" : undefined}
    >
      {invalidKeys.length > 0 && (
        <div className={options.flush ? "px-2 pt-2" : undefined}>
          <ConfigNotice keys={invalidKeys} />
        </div>
      )}
      {children}
    </WidgetPanel>
  );

  return (
    <MonitorGate
      encounter={encounter}
      readOnly={readOnly}
      panel={(children) => panel(children)}
    >
      {({ device, url, picker }) => (
        <LiveWaveforms
          // A different socket is a different feed: reset local state with it.
          key={url}
          url={url}
          device={device}
          locationName={encounter.current_location?.name}
          channels={channels}
          picker={picker}
          panel={panel}
        />
      )}
    </MonitorGate>
  );
}

function LiveWaveforms({
  url,
  device,
  locationName,
  channels,
  picker,
  panel,
}: {
  url: string;
  device: MonitorDevice;
  locationName?: string;
  channels: WaveChannel[];
  picker: ReactNode;
  panel: Panel;
}) {
  const { t } = useTranslation();
  const feed = useMonitorFeed(url);
  const gateway = device.care_metadata.gateway;
  const gatewayName = gateway ? deviceName(gateway) : t("the_gateway");

  return panel(
    <>
      {/* Collapses to nothing when there's no picker and the feed is live. */}
      <div className="space-y-2 px-2 pt-2 empty:hidden [&>:last-child]:mb-2">
        {picker}
        <FeedNotice feed={feed} gatewayName={gatewayName} />
      </div>
      <WaveformPanel
        url={url}
        channels={channels}
        vitals={feed.vitals}
        live={feed.status === "live"}
        flush
      />
    </>,
    {
      flush: true,
      actions: <FeedStatusBadge status={feed.status} />,
      // The picker already names the monitor.
      summary: picker ? undefined : (
        <MonitorLabel device={device} locationName={locationName} />
      ),
    },
  );
}
