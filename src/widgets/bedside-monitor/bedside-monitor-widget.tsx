import { Activity, MonitorOff } from "lucide-react";

import { useEncounterDevices } from "@/features/devices/hooks";
import {
  CARE_TYPES,
  type MonitorDevice,
  deviceName,
} from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import type { EncounterWidgetProps } from "@/types/care";
import { parseBedsideMonitorConfig } from "@/widgets/bedside-monitor/config";

import { PluginRoot } from "@/components/plugin-root";
import { WidgetPanel } from "@/components/widget-panel";
import {
  ConfigNotice,
  WidgetEmpty,
  WidgetError,
  WidgetLoading,
} from "@/components/widget-states";

export default function BedsideMonitorWidget(props: EncounterWidgetProps) {
  return (
    <PluginRoot>
      <BedsideMonitor {...props} />
    </PluginRoot>
  );
}

function BedsideMonitor({ encounter, title, config }: EncounterWidgetProps) {
  const { t } = useTranslation();
  const { invalidKeys } = parseBedsideMonitorConfig(config);
  const devices = useEncounterDevices<MonitorDevice>(
    encounter,
    CARE_TYPES.monitor,
  );

  return (
    <WidgetPanel
      title={title || t("bedside_monitor")}
      storageKey="bedside_monitor"
    >
      <ConfigNotice keys={invalidKeys} />
      {devices.isLoading ? (
        <WidgetLoading />
      ) : devices.error ? (
        <WidgetError onRetry={devices.refetch} />
      ) : devices.linked.length === 0 && devices.atLocation.length === 0 ? (
        <WidgetEmpty
          icon={<MonitorOff className="size-8 text-placeholder-foreground" />}
          title={t("no_monitor_title")}
          description={t("no_monitor_description", {
            location: encounter.current_location?.name ?? "",
          })}
        />
      ) : (
        <ul className="space-y-1 p-1">
          {[...devices.linked, ...devices.atLocation].map((device) => (
            <li
              key={device.id}
              className="flex items-center gap-2 text-sm text-foreground"
            >
              <Activity className="size-4 text-soft-foreground" />
              {deviceName(device)}
            </li>
          ))}
        </ul>
      )}
    </WidgetPanel>
  );
}
