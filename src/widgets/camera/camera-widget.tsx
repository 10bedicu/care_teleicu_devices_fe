import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CctvOff, Settings2, ShieldAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cameraApi, cameraKeys } from "@/features/camera/api";
import { cameraEndpoint } from "@/features/camera/stream-url";
import { type CameraDevice, deviceName } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import { usePersistentState } from "@/lib/storage";
import type { EncounterWidgetProps } from "@/types/care";
import { CameraTile } from "@/widgets/camera/camera-tile";
import { parseCameraConfig } from "@/widgets/camera/config";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

import { PluginRoot } from "@/components/plugin-root";
import { WidgetPanel } from "@/components/widget-panel";
import {
  ConfigNotice,
  WidgetEmpty,
  WidgetError,
} from "@/components/widget-states";

export default function CameraWidget(props: EncounterWidgetProps) {
  return (
    <PluginRoot>
      <Camera {...props} />
    </PluginRoot>
  );
}

const devicePath = (facilityId: string, deviceId: string) =>
  `/facility/${facilityId}/settings/devices/${deviceId}`;

function Camera({
  encounter,
  title,
  config: rawConfig,
  readOnly,
}: EncounterWidgetProps) {
  const { t } = useTranslation();
  const { config, invalidKeys } = parseCameraConfig(rawConfig);
  const location = encounter.current_location;
  const cameras = useQuery({
    queryKey: cameraKeys.forEncounter(encounter.id),
    queryFn: ({ signal }) => cameraApi.forEncounter(encounter.id, signal),
    select: (data) => data.results,
    enabled: !!location,
  });
  const [chosenId, setChosenId] = usePersistentState<string | null>(
    `camera:${encounter.id}`,
    null,
  );

  const panel = (children: ReactNode) => (
    <WidgetPanel title={title || t("bed_camera")} storageKey="camera">
      <ConfigNotice keys={invalidKeys} />
      {children}
    </WidgetPanel>
  );

  if (location && cameras.isLoading) {
    return (
      <div role="status" aria-label={t("loading")}>
        <Skeleton
          className="w-full rounded-xl"
          style={{
            aspectRatio: config.aspect_ratio === "4:3" ? "4 / 3" : "16 / 9",
          }}
        />
      </div>
    );
  }
  if (cameras.error) {
    return panel(
      <WidgetError
        error={cameras.error}
        onRetry={cameras.refetch}
        isRetrying={cameras.isFetching}
      />,
    );
  }

  const list = cameras.data ?? [];
  if (!location || list.length === 0) {
    return panel(
      <WidgetEmpty
        icon={<CctvOff className="size-8 text-placeholder-foreground" />}
        title={
          location
            ? t("no_camera_title", { location: location.name })
            : t("no_camera_no_bed_title")
        }
        description={
          location
            ? t("no_camera_description")
            : t("no_camera_no_bed_description")
        }
      />,
    );
  }

  const camera = list.find((c) => c.id === chosenId) ?? list[0];
  const endpoint = cameraEndpoint(camera);
  if (endpoint.kind !== "ok") {
    return panel(
      <CameraSetupNotice
        camera={camera}
        kind={endpoint.kind}
        gateway={endpoint.kind === "insecure_blocked" ? endpoint.gateway : ""}
        facilityId={encounter.facility.id}
      />,
    );
  }

  return (
    <>
      <ConfigNotice keys={invalidKeys} />
      <CameraTile
        key={camera.id}
        camera={camera}
        cameras={list}
        onSwitchCamera={(next) => setChosenId(next.id)}
        location={location}
        config={config}
        readOnly={readOnly}
      />
    </>
  );
}

export function CameraSetupNotice({
  camera,
  kind,
  gateway,
  facilityId,
}: {
  camera: CameraDevice;
  kind: "no_gateway" | "no_stream" | "insecure_blocked";
  gateway: string;
  facilityId: string;
}) {
  const { t } = useTranslation();
  const name = deviceName(camera);
  const copy = {
    no_gateway: [
      t("camera_setup_no_gateway_title", { name }),
      t("camera_setup_no_gateway_description"),
    ],
    no_stream: [
      t("camera_setup_no_stream_title", { name }),
      t("camera_setup_no_stream_description"),
    ],
    insecure_blocked: [
      t("setup_insecure_title"),
      t("setup_insecure_description", { gateway }),
    ],
  }[kind];
  const Icon = kind === "insecure_blocked" ? ShieldAlert : TriangleAlert;

  return (
    <Alert variant="warning" className="px-3 py-2.5">
      <Icon aria-hidden="true" />
      <AlertTitle className="text-sm">{copy[0]}</AlertTitle>
      <AlertDescription className="space-y-1.5 text-xs">
        <p>{copy[1]}</p>
        <Link
          to={devicePath(facilityId, camera.id)}
          className="inline-flex items-center gap-1 font-semibold text-amber-900 underline-offset-2 hover:underline"
        >
          <Settings2 className="size-3.5" aria-hidden="true" />
          {t("open_device_settings")}
        </Link>
      </AlertDescription>
    </Alert>
  );
}
