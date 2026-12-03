import { useQuery } from "@tanstack/react-query";
import { Cctv, CctvOff } from "lucide-react";

import { cameraApi, cameraKeys } from "@/features/camera/api";
import { deviceName } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import type { EncounterWidgetProps } from "@/types/care";
import { parseCameraConfig } from "@/widgets/camera/config";

import { PluginRoot } from "@/components/plugin-root";
import { WidgetPanel } from "@/components/widget-panel";
import {
  ConfigNotice,
  WidgetEmpty,
  WidgetError,
  WidgetLoading,
} from "@/components/widget-states";

export default function CameraWidget(props: EncounterWidgetProps) {
  return (
    <PluginRoot>
      <Camera {...props} />
    </PluginRoot>
  );
}

function Camera({ encounter, title, config }: EncounterWidgetProps) {
  const { t } = useTranslation();
  const { invalidKeys } = parseCameraConfig(config);
  const cameras = useQuery({
    queryKey: cameraKeys.forEncounter(encounter.id),
    queryFn: ({ signal }) => cameraApi.forEncounter(encounter.id, signal),
    select: (data) => data.results,
    enabled: !!encounter.current_location,
  });

  return (
    <WidgetPanel title={title || t("bed_camera")} storageKey="camera">
      <ConfigNotice keys={invalidKeys} />
      {cameras.isLoading ? (
        <WidgetLoading className="aspect-video w-full rounded-lg" />
      ) : cameras.error ? (
        <WidgetError
          onRetry={cameras.refetch}
          isRetrying={cameras.isFetching}
        />
      ) : !cameras.data?.length ? (
        <WidgetEmpty
          icon={<CctvOff className="size-8 text-placeholder-foreground" />}
          title={t("no_camera_title", {
            location: encounter.current_location?.name ?? "",
          })}
          description={t("no_camera_description")}
        />
      ) : (
        <ul className="space-y-1 p-1">
          {cameras.data.map((camera) => (
            <li
              key={camera.id}
              className="flex items-center gap-2 text-sm text-foreground"
            >
              <Cctv className="size-4 text-soft-foreground" />
              {deviceName(camera)}
            </li>
          ))}
        </ul>
      )}
    </WidgetPanel>
  );
}
