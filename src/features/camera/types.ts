import type { LocationRef } from "@/types/care";

/** Pan (x), tilt (y) and zoom, in the camera's normalised ONVIF space. */
export interface PTZ {
  x: number;
  y: number;
  zoom: number;
}

/** What the gateway reports for a camera (`get_status`). */
export interface CameraStatus {
  position: PTZ;
  moveStatus: { panTilt: "IDLE" | "MOVING"; zoom: "IDLE" | "MOVING" };
  error: string | null;
}

export interface PositionPreset {
  id: string;
  name: string;
  ptz: PTZ;
  sort_index: number;
  is_default: boolean;
  location: LocationRef;
}

export interface PositionPresetWrite {
  name: string;
  ptz: PTZ;
  location?: string;
  sort_index?: number;
}
