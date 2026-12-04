import type {
  CameraStatus,
  PTZ,
  PositionPreset,
  PositionPresetWrite,
} from "@/features/camera/types";
import type { CameraDevice } from "@/features/devices/types";
import { type Paginated, path, request } from "@/lib/request";

const action = (cameraId: string, name: string) =>
  path`/api/camera_device/actions/${cameraId}/` + `${name}/`;

export const cameraApi = {
  /** Cameras with a saved position preset at the encounter's current bed. */
  forEncounter: (encounterId: string, signal?: AbortSignal) =>
    request<Paginated<CameraDevice>>(
      path`/api/camera_device/preset_encounter_cameras/${encounterId}/`,
      { query: { limit: 50 }, signal },
    ),

  /** A short-lived token the gateway's stream server accepts. */
  streamToken: (cameraId: string, signal?: AbortSignal) =>
    request<{ token: string }>(action(cameraId, "stream_token"), { signal }),

  status: (cameraId: string, signal?: AbortSignal) =>
    request<CameraStatus>(action(cameraId, "get_status"), { signal }),

  relativeMove: (cameraId: string, delta: PTZ) =>
    request<unknown>(action(cameraId, "relative_move"), {
      method: "POST",
      body: delta,
    }),

  absoluteMove: (cameraId: string, target: PTZ) =>
    request<unknown>(action(cameraId, "absolute_move"), {
      method: "POST",
      body: target,
    }),

  presets: {
    /** Presets for one bed, or for every bed when `locationId` is null. */
    list: (cameraId: string, locationId: string | null, signal?: AbortSignal) =>
      request<Paginated<PositionPreset>>(
        path`/api/camera_device/${cameraId}/position_presets/`,
        {
          query: {
            location: locationId ?? undefined,
            ordering: "sort_index",
            limit: 100,
          },
          signal,
        },
      ),
    create: (cameraId: string, body: PositionPresetWrite) =>
      request<PositionPreset>(
        path`/api/camera_device/${cameraId}/position_presets/`,
        { method: "POST", body },
      ),
    update: (cameraId: string, presetId: string, body: PositionPresetWrite) =>
      request<PositionPreset>(
        path`/api/camera_device/${cameraId}/position_presets/${presetId}/`,
        { method: "PUT", body },
      ),
    remove: (cameraId: string, presetId: string) =>
      request<unknown>(
        path`/api/camera_device/${cameraId}/position_presets/${presetId}/`,
        { method: "DELETE" },
      ),
    /** Makes this the preset the camera returns to for its bed. */
    setDefault: (cameraId: string, presetId: string) =>
      request<unknown>(
        path`/api/camera_device/${cameraId}/position_presets/${presetId}/set_default/`,
        { method: "POST" },
      ),
  },
};

export const cameraKeys = {
  all: ["teleicu", "camera"] as const,
  forEncounter: (encounterId: string) =>
    [...cameraKeys.all, "encounter", encounterId] as const,
  status: (cameraId: string) =>
    [...cameraKeys.all, "status", cameraId] as const,
  presets: (cameraId: string, locationId: string | null) =>
    [...cameraKeys.all, "presets", cameraId, locationId ?? "all"] as const,
  /** Prefix of every preset query for a camera, for invalidation. */
  allPresets: (cameraId: string) =>
    [...cameraKeys.all, "presets", cameraId] as const,
};
