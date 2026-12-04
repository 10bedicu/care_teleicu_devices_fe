import { Activity, Cctv, Server } from "lucide-react";
import { lazy } from "react";

import type { PluginManifest } from "@/types/care";
import { bedsideMonitorConfigJsonSchema } from "@/widgets/bedside-monitor/config";
import { bedsideWaveformsConfigJsonSchema } from "@/widgets/bedside-waveforms/config";
import { cameraConfigJsonSchema } from "@/widgets/camera/config";
import { WIDGET_TITLES } from "@/widgets/titles";

import { lazyDeviceComponent } from "@/devices/lazy";

/**
 * Registered with CARE 3.1+. Workspace widget types are
 * `<plug config slug>.<name>` for `camera`, `bedside_monitor` (readings)
 * and `bedside_waveforms`.
 */
const manifest = {
  plugin: "care_teleicu_devices",
  routes: {},
  encounterWidgets: {
    camera: {
      ...WIDGET_TITLES.camera,
      component: lazy(() => import("@/widgets/camera/camera-widget")),
      configSchema: cameraConfigJsonSchema,
      // A live feed of a discharged patient's bed shows someone else.
      requiresActiveEncounter: true,
    },
    bedside_monitor: {
      ...WIDGET_TITLES.bedside_monitor,
      component: lazy(
        () => import("@/widgets/bedside-monitor/bedside-monitor-widget"),
      ),
      configSchema: bedsideMonitorConfigJsonSchema,
      requiresActiveEncounter: true,
    },
    bedside_waveforms: {
      ...WIDGET_TITLES.bedside_waveforms,
      component: lazy(
        () => import("@/widgets/bedside-waveforms/bedside-waveforms-widget"),
      ),
      configSchema: bedsideWaveformsConfigJsonSchema,
      requiresActiveEncounter: true,
    },
  },
  // Each device type adds a section to CARE's add/edit device form and a
  // card to the device page.
  devices: [
    {
      type: "gateway",
      icon: Server,
      configureForm: lazyDeviceComponent(
        () => import("@/devices/gateway/configure-form"),
      ),
      showPageCard: lazyDeviceComponent(
        () => import("@/devices/gateway/show-card"),
      ),
    },
    {
      type: "camera",
      icon: Cctv,
      configureForm: lazyDeviceComponent(
        () => import("@/devices/camera/configure-form"),
      ),
      showPageCard: lazyDeviceComponent(
        () => import("@/devices/camera/show-card"),
      ),
    },
    {
      type: "vitals-observation",
      icon: Activity,
      configureForm: lazyDeviceComponent(
        () => import("@/devices/monitor/configure-form"),
      ),
      showPageCard: lazyDeviceComponent(
        () => import("@/devices/monitor/show-card"),
      ),
    },
  ],
} satisfies PluginManifest;

export default manifest;
