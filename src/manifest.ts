import { Activity, Cctv, Server } from "lucide-react";
import { lazy } from "react";

import type { PluginManifest } from "@/types/care";
import { bedsideMonitorConfigJsonSchema } from "@/widgets/bedside-monitor/config";
import { cameraConfigJsonSchema } from "@/widgets/camera/config";

/**
 * Registered with CARE 3.1+. Workspace widget types are
 * `<plug config slug>.camera` and `<plug config slug>.bedside_monitor`.
 */
const manifest = {
  plugin: "care_teleicu_devices",
  routes: {},
  encounterWidgets: {
    camera: {
      component: lazy(() => import("@/widgets/camera/camera-widget")),
      configSchema: cameraConfigJsonSchema,
      // A live feed of a discharged patient's bed shows someone else.
      requiresActiveEncounter: true,
    },
    bedside_monitor: {
      component: lazy(
        () => import("@/widgets/bedside-monitor/bedside-monitor-widget"),
      ),
      configSchema: bedsideMonitorConfigJsonSchema,
      requiresActiveEncounter: true,
    },
  },
  // Device forms and detail cards return in Phase 4. The types stay
  // registered so CARE keeps offering them when creating a device.
  devices: [
    { type: "gateway", icon: Server },
    { type: "camera", icon: Cctv },
    { type: "vitals-observation", icon: Activity },
  ],
} satisfies PluginManifest;

export default manifest;
