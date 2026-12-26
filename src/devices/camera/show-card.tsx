import { cameraEndpoint } from "@/features/camera/stream-url";
import type { CameraDevice } from "@/features/devices/types";
import type { LocationNode } from "@/features/locations/api";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { DeviceShowCardProps } from "@/types/care";
import { CameraTile } from "@/widgets/camera/camera-tile";
import { CameraSetupNotice } from "@/widgets/camera/camera-widget";
import type { CameraConfig } from "@/widgets/camera/config";

import { DeviceCard } from "@/components/device-card";
import { PluginRoot } from "@/components/plugin-root";

import { PresetPanel } from "@/devices/camera/preset-panel";
import { UptimeCard } from "@/devices/uptime-card";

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
      <div className="space-y-4">
        <CameraCards {...props} />
        <UptimeCard {...props} />
      </div>
    </PluginRoot>
  );
}

function CameraCards({ device, facilityId }: DeviceShowCardProps) {
  const { t } = useTranslation();
  const camera = device as unknown as CameraDevice;
  const location = (device.current_location ?? null) as LocationNode | null;
  const endpoint = cameraEndpoint(camera);
  const live = endpoint.kind === "ok";

  return (
    <DeviceCard
      title={t("live_feed")}
      description={
        location
          ? t("live_feed_at", { location: location.name })
          : t("live_feed_unassigned")
      }
    >
      {/*
        Feed and presets side by side once there's room: aim the camera,
        then save or recall a view without scrolling. The feed takes the
        width but never more height than the window can show; the presets
        panel matches its height and scrolls.
      */}
      <div className="@container">
        <div
          className={cn(
            "grid gap-4",
            live && "@3xl:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]",
          )}
        >
          <div className="min-w-0">
            {live ? (
              <div className="mx-auto w-full max-w-[calc((100svh-11rem)*16/9)]">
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
          </div>
          <div className={cn("relative", live && "min-h-80 @3xl:min-h-0")}>
            <PresetPanel
              camera={camera}
              facilityId={facilityId}
              cameraLocation={location}
              className={cn(
                live && "@3xl:absolute @3xl:inset-0",
                "max-h-[36rem] @3xl:max-h-none",
              )}
            />
          </div>
        </div>
      </div>
    </DeviceCard>
  );
}
