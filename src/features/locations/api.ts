import { type Paginated, path, request } from "@/lib/request";
import type { LocationRef } from "@/types/care";

export const locationApi = {
  /** Locations in a facility whose name matches, for pickers. */
  search: (facilityId: string, name: string, signal?: AbortSignal) =>
    request<Paginated<LocationRef>>(
      path`/api/v1/facility/${facilityId}/location/`,
      { query: { name: name.trim() || undefined, limit: 8 }, signal },
    ),
};
