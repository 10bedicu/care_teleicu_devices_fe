import { useInfiniteQuery } from "@tanstack/react-query";
import {
  Bed,
  Building,
  Building2,
  Car,
  ChevronRight,
  Eye,
  Home,
  Hospital,
  type LucideIcon,
  Map,
  Search,
} from "lucide-react";
import { type ReactElement, useDeferredValue, useState } from "react";

import {
  type LocationForm,
  type LocationNode,
  locationApi,
  locationPath,
  parentPath,
} from "@/features/locations/api";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { LocationRef } from "@/types/care";

import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";

import {
  BedAvailableSelected,
  BedAvailableUnselected,
  BedUnavailableSelected,
  BedUnavailableUnselected,
} from "@/components/icons/bed-icons";

/** As care_fe's `LocationTypeIcons`. */
const FORM_ICONS: Record<LocationForm, LucideIcon> = {
  bd: Bed,
  wa: Hospital,
  lvl: Building2,
  bu: Building,
  si: Map,
  wi: Building2,
  co: Building2,
  ro: Home,
  ve: Car,
  ho: Home,
  ca: Car,
  rd: Car,
  area: Map,
  jdn: Map,
  vi: Eye,
};

/** As care_fe's `LOCATION_TYPE_BADGE_COLORS`. */
const FORM_BADGES: Record<LocationForm, BadgeVariant> = {
  bd: "blue",
  wa: "teal",
  lvl: "green",
  bu: "yellow",
  si: "orange",
  wi: "indigo",
  co: "pink",
  ro: "blue",
  ve: "secondary",
  ho: "primary",
  ca: "indigo",
  rd: "yellow",
  area: "green",
  jdn: "teal",
  vi: "indigo",
};

export const isOccupied = (bed: LocationNode) =>
  bed.operational_status !== undefined && bed.operational_status !== "U";

/**
 * CARE's bed icon for a bed's occupancy and selection. Presets saved on a
 * room or ward (older setups allowed it) get that location type's icon.
 */
export function BedIcon({
  bed,
  selected = false,
  className,
}: {
  bed: LocationNode;
  selected?: boolean;
  className?: string;
}) {
  if (bed.form && bed.form !== "bd" && bed.mode !== "instance") {
    const FormIcon = FORM_ICONS[bed.form] ?? Building2;
    return (
      <span
        className={cn(
          "flex items-center justify-center rounded-md bg-gray-100 text-gray-500",
          className,
        )}
      >
        <FormIcon className="size-1/2" aria-hidden="true" />
      </span>
    );
  }
  const Icon = isOccupied(bed)
    ? selected
      ? BedUnavailableSelected
      : BedUnavailableUnselected
    : selected
      ? BedAvailableSelected
      : BedAvailableUnselected;
  return <Icon className={className} />;
}

interface BedPickerProps {
  facilityId: string;
  value: LocationNode | null;
  onChange: (bed: LocationNode) => void;
  /** Where browsing starts: the camera's own location, usually. */
  startAt?: LocationNode | null;
  /** Views this camera already has per bed, shown on each bed. */
  presetCounts?: ReadonlyMap<string, number>;
  /** The element that opens the picker. */
  trigger: ReactElement;
}

/**
 * Picks a bed the way CARE's own bed sheet does (care_fe
 * `AdmissionBedSheet` → `LocationNavigation`): search the facility, or walk
 * down from the top level by location cards, then choose from the bed
 * cards. Unlike admission, occupied beds can be chosen too: that is where
 * camera presets matter most.
 */
export function BedPicker({
  facilityId,
  value,
  onChange,
  startAt,
  presetCounts,
  trigger,
}: BedPickerProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<LocationNode | null>(value);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(value);
        setOpen(next);
      }}
    >
      <SheetTrigger render={trigger} />
      <SheetContent size="xl">
        <SheetHeader>
          <SheetTitle>{t("bed_picker_title")}</SheetTitle>
          <SheetDescription>{t("bed_picker_description")}</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <BedNavigator
            facilityId={facilityId}
            selected={draft}
            onSelect={setDraft}
            startAt={startAt ?? value}
            presetCounts={presetCounts}
          />
        </SheetBody>
        <SheetFooter className="sm:justify-between">
          <p className="m-0 min-w-0 truncate text-sm text-muted-foreground">
            {draft ? (
              <>
                {t("bed_picker_selected")}{" "}
                <span className="font-medium text-foreground">
                  {draft.name}
                </span>
              </>
            ) : (
              t("bed_picker_none_selected")
            )}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <SheetClose render={<Button variant="outline" />}>
              {t("cancel")}
            </SheetClose>
            <Button
              type="button"
              disabled={!draft}
              onClick={() => {
                if (!draft) return;
                onChange(draft);
                setOpen(false);
              }}
            >
              {t("bed_picker_confirm")}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** The starting trail: down to the start location, or its room for a bed. */
function initialTrail(startAt: LocationNode | null | undefined) {
  if (!startAt) return [];
  const path = locationPath(startAt);
  return startAt.mode === "instance" || startAt.form === "bd"
    ? path.slice(0, -1)
    : path;
}

function BedNavigator({
  facilityId,
  selected,
  onSelect,
  startAt,
  presetCounts,
}: {
  facilityId: string;
  selected: LocationNode | null;
  onSelect: (bed: LocationNode) => void;
  startAt?: LocationNode | null;
  presetCounts?: ReadonlyMap<string, number>;
}) {
  const { t } = useTranslation();
  const [trail, setTrail] = useState<LocationRef[]>(() =>
    initialTrail(startAt),
  );
  const [search, setSearch] = useState("");
  const name = useDeferredValue(search.trim());
  const current = trail.at(-1) ?? null;
  // Searching looks across the whole facility, as in a large hospital
  // typing "Bed 12" beats walking the tree.
  const parent = name ? undefined : (current?.id ?? "");

  const locations = useInfiniteQuery({
    queryKey: ["teleicu", "locations", facilityId, "kind", parent, name],
    queryFn: ({ pageParam, signal }) =>
      locationApi.list(
        facilityId,
        { mode: "kind", parent, name, page: pageParam },
        signal,
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      pages.flatMap((page) => page.results).length < last.count
        ? pages.length + 1
        : undefined,
  });
  const beds = useInfiniteQuery({
    queryKey: ["teleicu", "locations", facilityId, "instance", parent, name],
    queryFn: ({ pageParam, signal }) =>
      locationApi.list(
        facilityId,
        { mode: "instance", parent, name, page: pageParam },
        signal,
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      pages.flatMap((page) => page.results).length < last.count
        ? pages.length + 1
        : undefined,
    // At the top level, only when searching: beds sit inside something.
    enabled: !!name || !!current,
  });

  const locationList = locations.data?.pages.flatMap((page) => page.results);
  const bedList = beds.data?.pages.flatMap((page) => page.results);
  const loading = locations.isLoading || (beds.isEnabled && beds.isLoading);
  const empty =
    !loading && !locationList?.length && (!beds.isEnabled || !bedList?.length);

  const goTo = (location: LocationRef) => {
    const index = trail.findIndex((item) => item.id === location.id);
    setTrail(index === -1 ? [...trail, location] : trail.slice(0, index + 1));
    setSearch("");
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-gray-400"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("bed_picker_search")}
          aria-label={t("bed_picker_search")}
          className="pl-10"
          autoFocus
        />
      </div>

      {!name && trail.length > 0 && (
        <nav aria-label={t("bed_picker_trail")}>
          <ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0 text-sm text-muted-foreground">
            <li>
              {trail.length ? (
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 font-normal"
                  onClick={() => setTrail([])}
                >
                  {t("locations")}
                </Button>
              ) : (
                <span className="font-medium text-foreground">
                  {t("locations")}
                </span>
              )}
            </li>
            {trail.map((location, index) => (
              <li
                key={location.id}
                className="inline-flex items-center gap-1.5"
              >
                <ChevronRight className="size-3.5" aria-hidden="true" />
                {index === trail.length - 1 ? (
                  <span aria-current="page" className="text-soft-foreground">
                    {location.name}
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto p-0 font-normal"
                    onClick={() => goTo(location)}
                  >
                    {location.name}
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}

      {!!locationList?.length && (
        <section className="space-y-2">
          <h3 className="m-0 text-sm font-semibold">
            {name
              ? t("locations")
              : current
                ? t("bed_picker_inside", { name: current.name })
                : t("locations")}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {locationList.map((location) => (
              <LocationCard
                key={location.id}
                location={location}
                showPath={!!name}
                onOpen={() =>
                  name
                    ? (setTrail(locationPath(location)), setSearch(""))
                    : goTo(location)
                }
              />
            ))}
          </div>
          {locations.hasNextPage && (
            <LoadMore
              loading={locations.isFetchingNextPage}
              onClick={() => void locations.fetchNextPage()}
            />
          )}
        </section>
      )}

      {beds.isEnabled && !!bedList?.length && (
        <section className="space-y-2">
          <h3 className="m-0 text-sm font-semibold">{t("beds")}</h3>
          <div
            role="radiogroup"
            aria-label={t("beds")}
            className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
          >
            {bedList.map((bed) => (
              <BedCard
                key={bed.id}
                bed={bed}
                selected={selected?.id === bed.id}
                presets={presetCounts?.get(bed.id) ?? 0}
                showPath={!!name}
                onSelect={() => onSelect(bed)}
              />
            ))}
          </div>
          {beds.hasNextPage && (
            <LoadMore
              loading={beds.isFetchingNextPage}
              onClick={() => void beds.fetchNextPage()}
            />
          )}
        </section>
      )}

      {loading && (
        <div className="flex justify-center py-6" role="status">
          <Spinner className="size-6 text-gray-400" />
          <span className="sr-only">{t("loading")}</span>
        </div>
      )}

      {empty && (
        <div className="rounded-md border border-gray-200 bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">
          {name
            ? t("bed_picker_no_match", { name })
            : current
              ? t("bed_picker_empty_here")
              : t("bed_picker_no_locations")}
        </div>
      )}
    </div>
  );
}

function LocationCard({
  location,
  showPath,
  onOpen,
}: {
  location: LocationNode;
  showPath: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const form = location.form ?? "wa";
  const Icon = FORM_ICONS[form] ?? Building2;
  const where = showPath ? parentPath(location) : "";
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-w-0 flex-col gap-2 rounded-xl border border-gray-200 bg-white p-4 text-left shadow-xs transition-colors outline-none hover:bg-gray-50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex items-center justify-between gap-2">
        <Icon className="size-5 text-blue-500" aria-hidden="true" />
        <Badge variant={FORM_BADGES[form] ?? "secondary"} size="sm">
          {t(`location_form__${form}`)}
        </Badge>
      </span>
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {location.name}
          </span>
          {where && (
            <span className="block truncate text-xs text-muted-foreground">
              {where}
            </span>
          )}
        </span>
        <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
      </span>
    </button>
  );
}

function BedCard({
  bed,
  selected,
  presets,
  showPath,
  onSelect,
}: {
  bed: LocationNode;
  selected: boolean;
  presets: number;
  showPath: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const where = showPath ? parentPath(bed) : "";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "relative flex min-h-32 min-w-0 flex-col items-center rounded-lg border px-2 pt-3 pb-2 text-center transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        selected
          ? "border-green-600 bg-green-50"
          : "border-gray-400 bg-white hover:border-green-200",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-2 right-2 flex size-4 items-center justify-center rounded-full border",
          selected ? "border-green-600" : "border-gray-400",
        )}
      >
        {selected && <span className="size-2 rounded-full bg-green-600" />}
      </span>
      <BedIcon bed={bed} selected={selected} className="mt-4 size-10" />
      <span className="mt-2 max-w-full truncate text-xs font-medium">
        {bed.name}
      </span>
      <span className="mt-0.5 max-w-full truncate text-xs text-gray-500">
        {isOccupied(bed) ? t("bed_occupied") : t("bed_available")}
      </span>
      {where && (
        <span className="mt-0.5 max-w-full truncate text-xs text-gray-400">
          {where}
        </span>
      )}
      {presets > 0 && (
        <Badge variant="primary" size="xs" className="mt-1">
          {t("preset_count", { count: presets })}
        </Badge>
      )}
    </button>
  );
}

function LoadMore({
  loading,
  onClick,
}: {
  loading: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-center">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={loading}
        onClick={onClick}
      >
        {loading ? t("loading") : t("load_more")}
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
