import { MonitorOff } from "lucide-react";
import type { ReactNode } from "react";

import { useEncounterDevices } from "@/features/devices/hooks";
import {
  CARE_TYPES,
  type MonitorDevice,
  deviceName,
} from "@/features/devices/types";
import { monitorEndpoint } from "@/features/monitor/endpoint";
import { useTranslation } from "@/lib/i18n";
import { usePersistentState } from "@/lib/storage";
import type { EncounterRead } from "@/types/care";
import { LinkMonitor } from "@/widgets/monitor/link-monitor";
import { SetupNotice } from "@/widgets/monitor/setup-notice";

import {
  WidgetEmpty,
  WidgetError,
  WidgetLoading,
} from "@/components/widget-states";

export interface ReadyMonitor {
  device: MonitorDevice;
  /** The gateway's vitals socket for this monitor. */
  url: string;
  /** A monitor chooser when the encounter has several, otherwise null. */
  picker: ReactNode;
}

interface MonitorGateProps {
  encounter: EncounterRead;
  readOnly: boolean;
  /** Wraps a non-live state in the widget's panel. */
  panel: (children: ReactNode) => ReactNode;
  /** Renders the live widget once a monitor is linked and reachable. */
  children: (monitor: ReadyMonitor) => ReactNode;
}

/**
 * Finds the encounter's monitor for the vitals and waveform widgets, and
 * handles everything before there is a feed to show: loading, errors, no
 * monitor, a monitor at the bed that isn't linked yet, and setup problems.
 *
 * Both widgets read the same chosen monitor, so with several monitors on
 * one encounter, picking one in either widget switches both.
 */
export function MonitorGate({
  encounter,
  readOnly,
  panel,
  children,
}: MonitorGateProps) {
  const { t } = useTranslation();
  const devices = useEncounterDevices<MonitorDevice>(
    encounter,
    CARE_TYPES.monitor,
  );
  const [chosenId, setChosenId] = usePersistentState<string | null>(
    `monitor:${encounter.id}`,
    null,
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
    const location = encounter.current_location?.name;
    return panel(
      <WidgetEmpty
        icon={<MonitorOff className="size-8 text-placeholder-foreground" />}
        title={location ? t("no_monitor_title") : t("no_monitor_no_bed_title")}
        description={
          location
            ? t("no_monitor_description", { location })
            : t("no_monitor_no_bed_description")
        }
      />,
    );
  }

  const device =
    devices.linked.find((candidate) => candidate.id === chosenId) ??
    devices.linked[0];
  const endpoint = monitorEndpoint(device);
  const picker =
    devices.linked.length > 1 ? (
      <MonitorPicker
        devices={devices.linked}
        value={device.id}
        onChange={setChosenId}
      />
    ) : null;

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

  return children({ device, url: endpoint.url, picker });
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

/** "Bed 4 monitor · ICU-04", the line that says which monitor this is. */
export function MonitorLabel({
  device,
  locationName,
}: {
  device: MonitorDevice;
  locationName?: string;
}) {
  return (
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
  );
}
