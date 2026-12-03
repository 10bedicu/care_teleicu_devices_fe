export type DeviceStatus = "active" | "inactive" | "entered_in_error";

export type DeviceAvailabilityStatus =
  "lost" | "damaged" | "destroyed" | "available";

/** `DeviceListSpec` from CARE, generic over the plugin's `care_metadata`. */
export interface Device<
  TCareType extends string = string,
  TMetadata extends object = object,
> {
  id: string;
  registered_name: string;
  user_friendly_name?: string;
  identifier?: string;
  status: DeviceStatus;
  availability_status: DeviceAvailabilityStatus;
  manufacturer?: string;
  model_number?: string;
  care_type?: TCareType;
  care_metadata: TMetadata;
}

export interface GatewayMetadata {
  endpoint_address: string | null;
  insecure?: boolean | null;
}

export type GatewayDevice = Device<"gateway", GatewayMetadata>;

export interface MonitorMetadata {
  type: "HL7-Monitor" | "Ventilator";
  /** Address the gateway uses for this monitor (usually its IP). */
  endpoint_address: string | null;
  /** Expanded by the backend; null when none is configured. */
  gateway: GatewayDevice | null;
}

export type MonitorDevice = Device<"vitals-observation", MonitorMetadata>;

export interface CameraMetadata {
  type: "ONVIF";
  endpoint_address: string;
  stream_id: string;
  gateway: GatewayDevice | null;
}

export type CameraDevice = Device<"camera", CameraMetadata>;

export const CARE_TYPES = {
  gateway: "gateway",
  camera: "camera",
  monitor: "vitals-observation",
} as const;

export function deviceName(
  device: Pick<Device, "user_friendly_name" | "registered_name">,
) {
  return device.user_friendly_name || device.registered_name;
}
