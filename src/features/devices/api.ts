import type { Device } from "@/features/devices/types";
import { type Paginated, path, request } from "@/lib/request";

export interface DeviceListFilters {
  care_type?: string;
  current_encounter?: string;
  current_location?: string;
  limit?: number;
  offset?: number;
}

export const deviceApi = {
  list: <T extends Device>(
    facilityId: string,
    filters: DeviceListFilters,
    signal?: AbortSignal,
  ) =>
    request<Paginated<T>>(path`/api/v1/facility/${facilityId}/device/`, {
      query: { ...filters },
      signal,
    }),

  /** Links (or with `null`, unlinks) a device to an encounter. */
  associateEncounter: (
    facilityId: string,
    deviceId: string,
    encounterId: string | null,
  ) =>
    request<Device>(
      path`/api/v1/facility/${facilityId}/device/${deviceId}/associate_encounter/`,
      { method: "POST", body: { encounter: encounterId } },
    ),
};

export const deviceKeys = {
  all: ["teleicu", "devices"] as const,
  list: (facilityId: string, filters: DeviceListFilters) =>
    [...deviceKeys.all, facilityId, filters] as const,
};
