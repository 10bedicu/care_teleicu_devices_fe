import type { CameraDevice } from "@/features/devices/types";
import { type Paginated, path, request } from "@/lib/request";

export const cameraApi = {
  /** Cameras with a saved position preset at the encounter's current bed. */
  forEncounter: (encounterId: string, signal?: AbortSignal) =>
    request<Paginated<CameraDevice>>(
      path`/api/camera_device/preset_encounter_cameras/${encounterId}/`,
      { query: { limit: 50 }, signal },
    ),
};

export const cameraKeys = {
  all: ["teleicu", "camera"] as const,
  forEncounter: (encounterId: string) =>
    [...cameraKeys.all, "encounter", encounterId] as const,
};
