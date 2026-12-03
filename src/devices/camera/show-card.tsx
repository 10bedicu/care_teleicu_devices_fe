import { cameraEndpoint } from "@/features/camera/stream-url";
import type { CameraDevice } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import type { DeviceShowCardProps } from "@/types/care";
import { CameraTile } from "@/widgets/camera/camera-tile";
import { CameraSetupNotice } from "@/widgets/camera/camera-widget";
import type { CameraConfig } from "@/widgets/camera/config";

import { DeviceCard } from "@/components/device-card";
import { PluginRoot } from "@/components/plugin-root";

import { PresetManager } from "@/devices/camera/preset-manager";

/** On the device page the camera stays put until someone moves it. */
const DEVICE_PAGE_CONFIG: CameraConfig = {
  hide_controls: false,
  keep_camera_position: true,
  keep_streaming_when_hidden: false,
  aspect_ratio: "16:9",
};

const noop = () => {};

export default function CameraShowCard(props: DeviceShowCardProps) {
  return (
    <PluginRoot>
      <CameraCards {...props} />
    </PluginRoot>
  );
}

function CameraCards({ device, facilityId }: DeviceShowCardProps) {
  const { t } = useTranslation();
  const camera = device as unknown as CameraDevice;
  const location = device.current_location ?? null;
  const endpoint = cameraEndpoint(camera);

  return (
    <div className="space-y-4">
      <DeviceCard
        title={t("live_feed")}
        description={
          location
            ? t("live_feed_at", { location: location.name })
            : t("live_feed_unassigned")
        }
      >
        {endpoint.kind === "ok" ? (
          <div className="max-w-4xl">
            <CameraTile
              camera={camera}
              cameras={[camera]}
              onSwitchCamera={noop}
              location={location}
              config={DEVICE_PAGE_CONFIG}
              readOnly={false}
            />
          </div>
        ) : (
          <CameraSetupNotice
            camera={camera}
            kind={endpoint.kind}
            gateway={
              endpoint.kind === "insecure_blocked" ? endpoint.gateway : ""
            }
            facilityId={facilityId}
          />
        )}
      </DeviceCard>
      <PresetManager
        camera={camera}
        facilityId={facilityId}
        defaultLocation={location}
      />
    </div>
  );
}
