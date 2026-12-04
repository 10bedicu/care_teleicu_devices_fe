import { useQuery } from "@tanstack/react-query";

import { deviceApi, deviceKeys } from "@/features/devices/api";
import type { Device } from "@/features/devices/types";
import type { EncounterRead } from "@/types/care";

/** Enough for a bed; the API pages at 100. */
const LIMIT = 50;

/**
 * Devices of one care type for an encounter:
 * - `linked`: associated with the encounter itself.
 * - `atLocation`: sitting at the encounter's bed but not linked yet, so the
 *   widget can offer to link them.
 */
export function useEncounterDevices<T extends Device>(
  encounter: EncounterRead,
  careType: string,
) {
  const facilityId = encounter.facility.id;
  const locationId = encounter.current_location?.id;

  const linkedFilters = {
    care_type: careType,
    current_encounter: encounter.id,
    limit: LIMIT,
  };
  const linked = useQuery({
    queryKey: deviceKeys.list(facilityId, linkedFilters),
    queryFn: ({ signal }) =>
      deviceApi.list<T>(facilityId, linkedFilters, signal),
    select: (data) => data.results,
  });

  const locationFilters = {
    care_type: careType,
    current_location: locationId,
    limit: LIMIT,
  };
  const atLocation = useQuery({
    queryKey: deviceKeys.list(facilityId, locationFilters),
    queryFn: ({ signal }) =>
      deviceApi.list<T>(facilityId, locationFilters, signal),
    enabled: !!locationId,
    select: (data) => data.results,
  });

  const linkedIds = new Set(linked.data?.map((device) => device.id));

  return {
    linked: linked.data ?? [],
    atLocation: (atLocation.data ?? []).filter(
      (device) => !linkedIds.has(device.id),
    ),
    isLoading: linked.isLoading || (!!locationId && atLocation.isLoading),
    error: linked.error ?? atLocation.error,
    refetch: () => Promise.all([linked.refetch(), atLocation.refetch()]),
  };
}
