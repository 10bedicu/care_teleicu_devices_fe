/**
 * A small hospital for the mock: buildings, wards and rooms (`kind`) with
 * beds (`instance`) inside, shaped like CARE's location API so the bed
 * picker can be walked, searched and paged.
 *
 *   Main block › ICU › ICU room 1 › ICU-01 … ICU-06   (ICU-04: the patient)
 *                      ICU room 2 › ICU-07 … ICU-12
 *                      ICU nursing station
 *                HDU › HDU-01 … HDU-08
 *   Annex › General ward A › GW-A-01 … GW-A-30         (more than a page)
 */

type Form = "bu" | "wa" | "ro" | "bd";

interface MockLocation {
  id: string;
  name: string;
  form: Form;
  parentId: string | null;
  /** Beds only: "U" free, "O" occupied. */
  occupied?: boolean;
}

const tree: MockLocation[] = [];
const add = (location: MockLocation) => tree.push(location);
const beds = (
  parentId: string,
  prefix: string,
  idPrefix: string,
  count: number,
  offset = 0,
) => {
  for (let i = 1; i <= count; i++) {
    const n = String(i + offset).padStart(2, "0");
    add({
      id: `${idPrefix}-${n}`,
      name: `${prefix}-${n}`,
      form: "bd",
      parentId,
      occupied: (i + offset) % 3 !== 2,
    });
  }
};

add({ id: "loc-main", name: "Main block", form: "bu", parentId: null });
add({ id: "loc-icu", name: "ICU", form: "wa", parentId: "loc-main" });
add({
  id: "loc-icu-room-1",
  name: "ICU room 1",
  form: "ro",
  parentId: "loc-icu",
});
beds("loc-icu-room-1", "ICU", "loc-icu", 6);
add({
  id: "loc-icu-room-2",
  name: "ICU room 2",
  form: "ro",
  parentId: "loc-icu",
});
beds("loc-icu-room-2", "ICU", "loc-icu", 6, 6);
add({
  id: "loc-icu-nurse",
  name: "ICU nursing station",
  form: "ro",
  parentId: "loc-icu",
});
add({ id: "loc-hdu", name: "HDU", form: "wa", parentId: "loc-main" });
beds("loc-hdu", "HDU", "loc-hdu", 8);
add({ id: "loc-annex", name: "Annex", form: "bu", parentId: null });
add({
  id: "loc-ward-a",
  name: "General ward A",
  form: "wa",
  parentId: "loc-annex",
});
beds("loc-ward-a", "GW-A", "loc-gwa", 30);

const byId = new Map(tree.map((location) => [location.id, location]));

/** A location as CARE's API returns it, parent chain included. */
export function locationJson(id: string): Record<string, unknown> | null {
  const location = byId.get(id);
  if (!location) return null;
  const isBed = location.form === "bd";
  return {
    id: location.id,
    name: location.name,
    form: location.form,
    mode: isBed ? "instance" : "kind",
    status: "active",
    operational_status: isBed ? (location.occupied ? "O" : "U") : "U",
    has_children: tree.some((child) => child.parentId === location.id),
    parent: location.parentId ? locationJson(location.parentId) : {},
  };
}

/**
 * GET /api/v1/facility/:facility/location/ with CARE's filters: `mode`,
 * `parent` (empty for the top level), `name`, `limit` and `offset`.
 */
export function listLocations(query: URLSearchParams) {
  const mode = query.get("mode");
  const name = (query.get("name") ?? "").toLowerCase();
  const matches = tree.filter((location) => {
    const isBed = location.form === "bd";
    if (mode === "instance" && !isBed) return false;
    if (mode === "kind" && isBed) return false;
    if (query.has("parent")) {
      const parent = query.get("parent") || null;
      if (location.parentId !== parent) return false;
    }
    return !name || location.name.toLowerCase().includes(name);
  });
  const limit = Number(query.get("limit")) || 20;
  const offset = Number(query.get("offset")) || 0;
  return {
    count: matches.length,
    results: matches
      .slice(offset, offset + limit)
      .map((location) => locationJson(location.id)),
  };
}
