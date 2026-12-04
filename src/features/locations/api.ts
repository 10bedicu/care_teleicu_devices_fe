import { type Paginated, path, request } from "@/lib/request";
import type { LocationRef } from "@/types/care";

/** CARE's location forms; `bd` is a bed. */
export type LocationForm =
  | "si"
  | "bu"
  | "wi"
  | "wa"
  | "lvl"
  | "co"
  | "ro"
  | "bd"
  | "ve"
  | "ho"
  | "ca"
  | "rd"
  | "area"
  | "jdn"
  | "vi";

/**
 * The fields of CARE's `LocationRead` the plugin uses. Position presets
 * carry the same shape for their bed.
 */
export interface LocationNode extends LocationRef {
  form?: LocationForm;
  /** "kind": a ward, room… that holds others. "instance": a bed. */
  mode?: "instance" | "kind";
  /** "U" unoccupied; "O" occupied; others are closed, housekeeping… */
  operational_status?: "C" | "H" | "O" | "U" | "K" | "I";
  has_children?: boolean;
  /** The parent chain. At the top the API sends `{}`, hence the id check. */
  parent?: LocationNode | null;
  current_encounter?: unknown;
}

/** Outermost first, the location itself last. */
export function locationPath(location: LocationNode): LocationRef[] {
  const path: LocationRef[] = [location];
  let current = location.parent;
  while (current?.id) {
    path.unshift(current);
    current = current.parent;
  }
  return path;
}

/** "ICU › Room 2": where a bed is, without the bed itself. */
export function parentPath(location: LocationNode, depth = 2) {
  return locationPath(location)
    .slice(0, -1)
    .slice(-depth)
    .map((part) => part.name)
    .join(" › ");
}

export const PAGE_SIZE = 24;

export const locationApi = {
  /**
   * One page of locations, as CARE's bed picker asks for them: `kind`
   * for wards and rooms, `instance` for beds. `parent: ""` means the
   * facility's top level; leaving it out searches everywhere.
   */
  list: (
    facilityId: string,
    params: {
      mode: "kind" | "instance";
      parent?: string;
      name?: string;
      page?: number;
    },
    signal?: AbortSignal,
  ) =>
    request<Paginated<LocationNode>>(
      path`/api/v1/facility/${facilityId}/location/`,
      {
        query: {
          mode: params.mode,
          parent: params.parent,
          name: params.name?.trim() || undefined,
          status: params.mode === "instance" ? "active" : undefined,
          limit: PAGE_SIZE,
          offset: ((params.page ?? 1) - 1) * PAGE_SIZE,
        },
        signal,
      },
    ),

  get: (facilityId: string, id: string, signal?: AbortSignal) =>
    request<LocationNode>(
      path`/api/v1/facility/${facilityId}/location/${id}/`,
      {
        signal,
      },
    ),
};
