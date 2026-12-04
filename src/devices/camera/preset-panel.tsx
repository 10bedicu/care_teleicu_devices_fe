import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Bed,
  Bookmark,
  ChevronRight,
  Crosshair,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { cameraApi, cameraKeys } from "@/features/camera/api";
import type { PositionPreset } from "@/features/camera/types";
import type { CameraDevice } from "@/features/devices/types";
import { type LocationNode, parentPath } from "@/features/locations/api";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

import { FormField } from "@/components/form-field";

import { BedIcon, BedPicker } from "@/devices/camera/bed-picker";

interface BedGroup {
  bed: LocationNode;
  presets: PositionPreset[];
}

/** Presets grouped by bed, beds in natural name order, presets as saved. */
export function groupByBed(presets: PositionPreset[]): BedGroup[] {
  const groups = new Map<string, BedGroup>();
  for (const preset of presets) {
    const group = groups.get(preset.location.id) ?? {
      bed: preset.location,
      presets: [],
    };
    group.presets.push(preset);
    groups.set(preset.location.id, group);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      presets: [...group.presets].sort((a, b) => a.sort_index - b.sort_index),
    }))
    .sort((a, b) =>
      a.bed.name.localeCompare(b.bed.name, undefined, { numeric: true }),
    );
}

const isBed = (location: LocationNode | null | undefined) =>
  !!location && (location.mode === "instance" || location.form === "bd");

/**
 * The camera's saved views, by bed, beside its live feed on the device
 * page. Clicking a view points the camera there; everything else is in the
 * view's menu. "Save view" stores where the camera points now, for a bed
 * chosen with CARE's bed picker.
 */
export function PresetPanel({
  camera,
  facilityId,
  cameraLocation,
  className,
}: {
  camera: CameraDevice;
  facilityId: string;
  /** The camera's own location: a starting point for choosing beds. */
  cameraLocation: LocationNode | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const queryClient = useQueryClient();
  /** The bed a new view is being saved for, while the form is open. */
  const [adding, setAdding] = useState<{ bed: LocationNode | null } | null>(
    null,
  );
  const [activeId, setActiveId] = useState<string | null>(null);

  const presets = useQuery({
    queryKey: cameraKeys.presets(camera.id, null),
    queryFn: ({ signal }) => cameraApi.presets.list(camera.id, null, signal),
    select: (data) => data.results,
  });
  const groups = groupByBed(presets.data ?? []);
  const counts = new Map(
    groups.map((group) => [group.bed.id, group.presets.length]),
  );

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: cameraKeys.allPresets(camera.id),
    });
  const position = async () =>
    (
      await queryClient.fetchQuery({
        queryKey: cameraKeys.status(camera.id),
        queryFn: ({ signal }) => cameraApi.status(camera.id, signal),
        staleTime: 0,
      })
    ).position;
  const failed = () => toast.error(t("preset_action_failed"));

  const goTo = useMutation({
    mutationFn: (preset: PositionPreset) =>
      cameraApi.absoluteMove(camera.id, preset.ptz),
    onMutate: (preset) => setActiveId(preset.id),
    onError: failed,
  });
  const setDefault = useMutation({
    mutationFn: (preset: PositionPreset) =>
      cameraApi.presets.setDefault(camera.id, preset.id),
    onSuccess: refresh,
    onError: failed,
  });
  const save = useMutation({
    mutationFn: ({
      preset,
      patch,
    }: {
      preset: PositionPreset;
      patch: Partial<Pick<PositionPreset, "name" | "ptz" | "sort_index">>;
    }) =>
      cameraApi.presets.update(camera.id, preset.id, {
        name: patch.name ?? preset.name,
        ptz: patch.ptz ?? preset.ptz,
        sort_index: patch.sort_index ?? preset.sort_index,
        location: preset.location.id,
      }),
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (preset: PositionPreset) =>
      cameraApi.presets.remove(camera.id, preset.id),
    onSuccess: refresh,
    onError: failed,
  });

  const updateToView = async (preset: PositionPreset) => {
    await save.mutateAsync({ preset, patch: { ptz: await position() } });
    await refresh();
    setActiveId(preset.id);
    toast.success(t("preset_updated", { name: preset.name }));
  };
  const rename = async (preset: PositionPreset, name: string) => {
    await save.mutateAsync({ preset, patch: { name } });
    await refresh();
  };
  /** Swaps a view with its neighbour, renumbering the bed's views. */
  const reorder = async (group: BedGroup, index: number, by: -1 | 1) => {
    const order = [...group.presets];
    const [moved] = order.splice(index, 1);
    order.splice(index + by, 0, moved);
    await Promise.all(
      order.map((preset, position) =>
        preset.sort_index === position
          ? null
          : save.mutateAsync({ preset, patch: { sort_index: position } }),
      ),
    );
    await refresh();
  };

  const startAdding = (bed: LocationNode | null) =>
    setAdding({ bed: bed ?? (isBed(cameraLocation) ? cameraLocation : null) });

  const total = presets.data?.length ?? 0;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-3 border-b border-gray-200 px-3 py-2.5">
        <div className="min-w-0">
          <h3 id={headingId} className="m-0 text-sm font-semibold">
            {t("position_presets")}
          </h3>
          <p className="m-0 truncate text-xs text-muted-foreground">
            {total
              ? t("preset_summary", {
                  views: t("preset_count", { count: total }),
                  beds: t(
                    groups.every((group) => isBed(group.bed))
                      ? "bed_count"
                      : "location_count",
                    { count: groups.length },
                  ),
                })
              : t("position_presets_description")}
          </p>
        </div>
        {!adding && total > 0 && (
          <Button type="button" size="sm" onClick={() => startAdding(null)}>
            <Plus aria-hidden="true" />
            {t("save_view")}
          </Button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {adding && (
          <NewPresetForm
            camera={camera}
            facilityId={facilityId}
            cameraLocation={cameraLocation}
            initialBed={adding.bed}
            counts={counts}
            takenNames={(bedId) =>
              groups
                .find((group) => group.bed.id === bedId)
                ?.presets.map((preset) => preset.name) ?? []
            }
            position={position}
            onDone={async (created) => {
              setAdding(null);
              if (created) {
                await refresh();
                setActiveId(created.id);
                toast.success(t("preset_created", { name: created.name }));
              }
            }}
          />
        )}

        {presets.isLoading ? (
          <div className="space-y-2 p-3" role="status">
            <span className="sr-only">{t("loading")}</span>
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : presets.error ? (
          <p className="m-0 p-3 text-sm text-destructive">
            {t("presets_load_error")}
          </p>
        ) : total === 0 ? (
          !adding && (
            <Empty className="border-0 p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Bookmark />
                </EmptyMedia>
                <EmptyTitle>{t("presets_empty_title")}</EmptyTitle>
                <EmptyDescription>
                  {t("presets_empty_description")}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => startAdding(null)}
                >
                  <Plus aria-hidden="true" />
                  {t("save_view")}
                </Button>
              </EmptyContent>
            </Empty>
          )
        ) : (
          groups.map((group) => (
            <BedSection
              key={group.bed.id}
              group={group}
              activeId={activeId}
              goingTo={goTo.isPending ? goTo.variables?.id : undefined}
              onAdd={() => startAdding(group.bed)}
              onGoTo={(preset) => goTo.mutate(preset)}
              onSetDefault={(preset) => setDefault.mutate(preset)}
              onUpdateToView={(preset) =>
                void updateToView(preset).catch(() => {})
              }
              onRename={rename}
              onMove={(index, by) =>
                void reorder(group, index, by).catch(() => {})
              }
              onDelete={(preset) => remove.mutate(preset)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function BedSection({
  group,
  activeId,
  goingTo,
  onAdd,
  onGoTo,
  onSetDefault,
  onUpdateToView,
  onRename,
  onMove,
  onDelete,
}: {
  group: BedGroup;
  activeId: string | null;
  goingTo?: string;
  onAdd: () => void;
  onGoTo: (preset: PositionPreset) => void;
  onSetDefault: (preset: PositionPreset) => void;
  onUpdateToView: (preset: PositionPreset) => void;
  onRename: (preset: PositionPreset, name: string) => Promise<unknown>;
  onMove: (index: number, by: -1 | 1) => void;
  onDelete: (preset: PositionPreset) => void;
}) {
  const { t } = useTranslation();
  const { bed, presets } = group;
  const where = parentPath(bed);
  return (
    <section
      aria-label={bed.name}
      className="border-b border-gray-100 last:border-b-0"
    >
      <div className="flex items-center gap-2.5 px-3 pt-3 pb-1">
        <BedIcon bed={bed} className="size-7 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-sm font-semibold">{bed.name}</p>
          {where && (
            <p className="m-0 truncate text-xs text-muted-foreground">
              {where}
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("preset_add_for", { bed: bed.name })}
          title={t("preset_add_for", { bed: bed.name })}
          onClick={onAdd}
          className="text-gray-600"
        >
          <Plus />
        </Button>
      </div>
      <ul className="m-0 list-none space-y-px px-1.5 pt-0 pb-2">
        {presets.map((preset, index) => (
          <PresetRow
            key={preset.id}
            preset={preset}
            index={index}
            last={index === presets.length - 1}
            active={activeId === preset.id}
            going={goingTo === preset.id}
            onGoTo={() => onGoTo(preset)}
            onSetDefault={() => onSetDefault(preset)}
            onUpdateToView={() => onUpdateToView(preset)}
            onRename={(name) => onRename(preset, name)}
            onMove={(by) => onMove(index, by)}
            onDelete={() => onDelete(preset)}
          />
        ))}
      </ul>
    </section>
  );
}

function PresetRow({
  preset,
  index,
  last,
  active,
  going,
  onGoTo,
  onSetDefault,
  onUpdateToView,
  onRename,
  onMove,
  onDelete,
}: {
  preset: PositionPreset;
  index: number;
  last: boolean;
  active: boolean;
  going: boolean;
  onGoTo: () => void;
  onSetDefault: () => void;
  onUpdateToView: () => void;
  onRename: (name: string) => Promise<unknown>;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const [name, setName] = useState(preset.name);
  const inputRef = useRef<HTMLInputElement>(null);

  // The menu hands focus back to its trigger as it closes; take it after.
  useEffect(() => {
    if (mode !== "rename") return;
    const timer = setTimeout(() => inputRef.current?.select(), 0);
    return () => clearTimeout(timer);
  }, [mode]);

  const submitRename = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed && trimmed !== preset.name) await onRename(trimmed);
    setMode("view");
  };

  if (mode === "rename") {
    return (
      <li className="px-1.5 py-1">
        <form onSubmit={submitRename} className="flex items-center gap-2">
          <Input
            ref={inputRef}
            aria-label={t("preset_name")}
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setMode("view")}
          />
          <Button type="submit" size="sm">
            {t("save")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMode("view")}
          >
            {t("cancel")}
          </Button>
        </form>
      </li>
    );
  }

  if (mode === "delete") {
    return (
      <li className="space-y-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-2">
        <p className="m-0 text-sm text-red-900">
          {t("preset_delete_confirm", { name: preset.name })}
        </p>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setMode("view")}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="xs"
            onClick={() => {
              setMode("view");
              onDelete();
            }}
          >
            <Trash2 aria-hidden="true" />
            {t("delete")}
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li
      className={cn(
        "flex items-center gap-1 rounded-md transition-colors",
        active ? "bg-primary-50" : "hover:bg-gray-50",
      )}
    >
      <button
        type="button"
        onClick={onGoTo}
        aria-current={active || undefined}
        title={t("preset_go_to")}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums",
            active ? "bg-primary-600 text-white" : "bg-gray-100 text-gray-600",
          )}
        >
          {going ? <Spinner className="size-3.5" /> : index + 1}
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm",
            active ? "font-semibold text-primary-900" : "font-medium",
          )}
        >
          {preset.name}
        </span>
        {preset.is_default && (
          <Badge variant="primary" size="sm">
            <Star className="fill-current" aria-hidden="true" />
            {t("default_badge")}
          </Badge>
        )}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("preset_actions", { name: preset.name })}
              className="text-gray-500"
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={onGoTo}>
            <Crosshair />
            {t("preset_go_to")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onUpdateToView}>
            <RotateCcw />
            {t("preset_update_to_view")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={preset.is_default} onClick={onSetDefault}>
            <Star />
            {t("preset_make_default")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              setName(preset.name);
              setMode("rename");
            }}
          >
            <Pencil />
            {t("preset_rename")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp />
            {t("preset_move_up")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={last} onClick={() => onMove(1)}>
            <ArrowDown />
            {t("preset_move_down")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setMode("delete")}
          >
            <Trash2 />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

const NAME_SUGGESTIONS = [
  "preset_suggestion_bed",
  "preset_suggestion_face",
  "preset_suggestion_monitor",
  "preset_suggestion_wound",
] as const;

function NewPresetForm({
  camera,
  facilityId,
  cameraLocation,
  initialBed,
  counts,
  takenNames,
  position,
  onDone,
}: {
  camera: CameraDevice;
  facilityId: string;
  cameraLocation: LocationNode | null;
  initialBed: LocationNode | null;
  counts: ReadonlyMap<string, number>;
  takenNames: (bedId: string) => string[];
  position: () => Promise<PositionPreset["ptz"]>;
  onDone: (created: PositionPreset | null) => void;
}) {
  const { t } = useTranslation();
  const [bed, setBed] = useState<LocationNode | null>(initialBed);
  const [name, setName] = useState("");
  const create = useMutation({
    mutationFn: async () =>
      cameraApi.presets.create(camera.id, {
        name: name.trim(),
        ptz: await position(),
        location: bed!.id,
      }),
    onSuccess: (preset) => onDone(preset),
    onError: () => toast.error(t("preset_save_failed")),
  });

  const taken = new Set(bed ? takenNames(bed.id) : []);
  const suggestions = NAME_SUGGESTIONS.map((key) => t(key)).filter(
    (suggestion) => !taken.has(suggestion),
  );
  const where = bed ? parentPath(bed) : "";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() && bed) create.mutate();
      }}
      className="m-3 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3"
    >
      <div className="space-y-0.5">
        <p className="m-0 text-sm font-semibold">{t("save_current_view")}</p>
        <p className="m-0 text-xs text-muted-foreground">
          {t("save_current_view_description")}
        </p>
      </div>

      <FormField label={t("preset_location")} required>
        {(field) => (
          <BedPicker
            facilityId={facilityId}
            value={bed}
            onChange={setBed}
            startAt={bed ?? cameraLocation}
            presetCounts={counts}
            trigger={
              <Button
                type="button"
                variant="outline"
                id={field.id}
                aria-describedby={field["aria-describedby"]}
                className="h-auto min-h-10 w-full justify-start gap-2.5 bg-white py-1.5 text-left font-normal"
              >
                {bed ? (
                  <BedIcon bed={bed} className="size-6 shrink-0" />
                ) : (
                  <Bed
                    className="size-5 shrink-0 text-gray-400"
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate",
                      bed ? "font-medium" : "text-muted-foreground",
                    )}
                  >
                    {bed ? bed.name : t("bed_picker_choose")}
                  </span>
                  {where && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {where}
                    </span>
                  )}
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-gray-400"
                  aria-hidden="true"
                />
              </Button>
            }
          />
        )}
      </FormField>

      <FormField label={t("preset_name")} required>
        {(field) => (
          <div className="space-y-2">
            <Input
              {...field}
              value={name}
              maxLength={100}
              placeholder={t("preset_name_placeholder")}
              onChange={(event) => setName(event.target.value)}
              className="bg-white"
            />
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setName(suggestion)}
                    aria-pressed={name === suggestion}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      name === suggestion
                        ? "border-primary-600 bg-primary-50 text-primary-900"
                        : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100",
                    )}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </FormField>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onDone(null)}
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={!name.trim() || !bed || create.isPending}
        >
          {create.isPending ? t("saving") : t("save_view")}
        </Button>
      </div>
    </form>
  );
}
