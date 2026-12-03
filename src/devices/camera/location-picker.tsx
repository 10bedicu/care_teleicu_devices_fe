import { useQuery } from "@tanstack/react-query";
import { MapPin, X } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { locationApi } from "@/features/locations/api";
import { useTranslation } from "@/lib/i18n";
import type { LocationRef } from "@/types/care";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Search a facility's locations and pick one. */
export function LocationPicker({
  facilityId,
  value,
  onChange,
  id,
}: {
  facilityId: string;
  value: LocationRef | null;
  onChange: (location: LocationRef | null) => void;
  id?: string;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search);
  const results = useQuery({
    queryKey: ["teleicu", "locations", facilityId, query],
    queryFn: ({ signal }) => locationApi.search(facilityId, query, signal),
    select: (data) => data.results,
    enabled: !value,
  });

  if (value) {
    return (
      <div className="flex h-12 items-center gap-2 rounded-md border border-input px-3 text-sm md:h-10">
        <MapPin
          className="size-4 shrink-0 text-neutral-500"
          aria-hidden="true"
        />
        <span id={id} className="min-w-0 flex-1 truncate font-medium">
          {value.name}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t("location_change")}
          onClick={() => onChange(null)}
        >
          <X />
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Input
        id={id}
        type="search"
        value={search}
        placeholder={t("location_search_placeholder")}
        onChange={(event) => setSearch(event.target.value)}
      />
      <ul
        aria-label={t("location_results")}
        className="m-0 max-h-48 list-none overflow-y-auto rounded-md border border-neutral-200 p-1"
      >
        {results.isLoading && (
          <li className="px-2 py-1.5 text-sm text-muted-foreground">
            {t("loading")}
          </li>
        )}
        {results.data?.length === 0 && (
          <li className="px-2 py-1.5 text-sm text-muted-foreground">
            {t("location_no_results")}
          </li>
        )}
        {results.data?.map((location) => (
          <li key={location.id}>
            <button
              type="button"
              onClick={() => onChange(location)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm outline-none hover:bg-neutral-100 focus-visible:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <MapPin
                className="size-3.5 shrink-0 text-neutral-400"
                aria-hidden="true"
              />
              {location.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
