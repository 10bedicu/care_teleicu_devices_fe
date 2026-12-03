import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crosshair,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";

import { cameraApi, cameraKeys } from "@/features/camera/api";
import type { PositionPreset } from "@/features/camera/types";
import type { CameraDevice } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { LocationRef } from "@/types/care";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { DeviceCard } from "@/components/device-card";
import { FormField } from "@/components/form-field";

import { LocationPicker } from "@/devices/camera/location-picker";

interface LocationGroup {
  location: LocationRef;
  presets: PositionPreset[];
}

/** Presets grouped by bed, beds by name, presets in their saved order. */
export function groupByLocation(presets: PositionPreset[]): LocationGroup[] {
  const groups = new Map<string, LocationGroup>();
  for (const preset of presets) {
    const group = groups.get(preset.location.id) ?? {
      location: preset.location,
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
    .sort((a, b) => a.location.name.localeCompare(b.location.name));
}

const fmt = (value: number) => value.toFixed(2).replace("-", "−");

export function PresetManager({
  camera,
  facilityId,
  defaultLocation,
}: {
  camera: CameraDevice;
  facilityId: string;
  defaultLocation: LocationRef | null;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const presets = useQuery({
    queryKey: cameraKeys.presets(camera.id, null),
    queryFn: ({ signal }) => cameraApi.presets.list(camera.id, null, signal),
    select: (data) => data.results,
  });
  const groups = groupByLocation(presets.data ?? []);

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
    toast.success(t("preset_updated", { name: preset.name }));
  };
  const rename = async (preset: PositionPreset, name: string) => {
    await save.mutateAsync({ preset, patch: { name } });
    await refresh();
  };
  /** Swaps a preset with its neighbour, renumbering the bed's presets. */
  const reorder = async (group: LocationGroup, index: number, by: -1 | 1) => {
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

  return (
    <DeviceCard
      title={t("position_presets")}
      description={t("position_presets_description")}
      actions={
        !adding && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAdding(true)}
          >
            <Plus aria-hidden="true" />
            {t("save_current_view")}
          </Button>
        )
      }
    >
      <div className="space-y-4">
        {adding && (
          <AddPresetForm
            camera={camera}
            facilityId={facilityId}
            defaultLocation={defaultLocation}
            position={position}
            onDone={async (created) => {
              setAdding(false);
              if (created) {
                await refresh();
                toast.success(t("preset_created", { name: created.name }));
              }
            }}
          />
        )}

        {presets.isLoading ? (
          <p className="m-0 text-sm text-muted-foreground">{t("loading")}</p>
        ) : groups.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">
            {t("position_presets_none")}
          </p>
        ) : (
          groups.map((group) => (
            <section
              key={group.location.id}
              aria-label={group.location.name}
              className="overflow-hidden rounded-lg border border-neutral-200"
            >
              <h3 className="m-0 flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-sm font-semibold">
                <MapPin
                  className="size-4 text-neutral-500"
                  aria-hidden="true"
                />
                {group.location.name}
                <span className="font-normal text-muted-foreground">
                  {t("preset_count", { count: group.presets.length })}
                </span>
              </h3>
              <ul className="m-0 list-none divide-y divide-neutral-100 p-0">
                {group.presets.map((preset, index) => (
                  <PresetRow
                    key={preset.id}
                    preset={preset}
                    first={index === 0}
                    last={index === group.presets.length - 1}
                    onGoTo={() => goTo.mutate(preset)}
                    onSetDefault={() => setDefault.mutate(preset)}
                    onUpdateToView={() =>
                      void updateToView(preset).catch(() => {})
                    }
                    onRename={(name) => rename(preset, name)}
                    onMove={(by) =>
                      void reorder(group, index, by).catch(() => {})
                    }
                    onDelete={() => remove.mutate(preset)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </DeviceCard>
  );
}

function IconAction({
  label,
  onClick,
  disabled,
  children,
  className,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("text-neutral-600", className)}
    >
      {children}
    </Button>
  );
}

function PresetRow({
  preset,
  first,
  last,
  onGoTo,
  onSetDefault,
  onUpdateToView,
  onRename,
  onMove,
  onDelete,
}: {
  preset: PositionPreset;
  first: boolean;
  last: boolean;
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

  const submitRename = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed && trimmed !== preset.name) await onRename(trimmed);
    setMode("view");
  };

  if (mode === "rename") {
    return (
      <li className="px-3 py-2">
        <form onSubmit={submitRename} className="flex items-center gap-2">
          <Input
            autoFocus
            aria-label={t("preset_name")}
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setMode("view")}
          />
          <Button type="submit" size="sm">
            <Check aria-hidden="true" />
            {t("save")}
          </Button>
          <Button
            type="button"
            variant="ghost"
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
      <li className="flex flex-wrap items-center justify-between gap-2 bg-red-50/60 px-3 py-2">
        <span className="text-sm text-red-900">
          {t("preset_delete_confirm", { name: preset.name })}
        </span>
        <span className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMode("view")}
          >
            <X aria-hidden="true" />
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              setMode("view");
              onDelete();
            }}
          >
            <Trash2 aria-hidden="true" />
            {t("delete")}
          </Button>
        </span>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="m-0 flex items-center gap-2 text-sm font-medium">
          <span className="truncate">{preset.name}</span>
          {preset.is_default && (
            <Badge variant="primary" size="xs">
              <Star className="fill-current" aria-hidden="true" />
              {t("default_preset")}
            </Badge>
          )}
        </p>
        <p className="m-0 font-mono text-xs text-muted-foreground tabular-nums">
          {t("preset_position", {
            x: fmt(preset.ptz.x),
            y: fmt(preset.ptz.y),
            zoom: fmt(preset.ptz.zoom),
          })}
        </p>
      </div>
      <div className="flex items-center gap-0.5">
        <IconAction label={t("preset_go_to")} onClick={onGoTo}>
          <Crosshair />
        </IconAction>
        <IconAction label={t("preset_update_to_view")} onClick={onUpdateToView}>
          <RotateCcw />
        </IconAction>
        {/* Same slot either way, so every row's actions line up. */}
        <IconAction
          label={
            preset.is_default ? t("default_preset") : t("preset_make_default")
          }
          disabled={preset.is_default}
          onClick={onSetDefault}
          className={cn(
            preset.is_default && "text-primary-700 disabled:opacity-100",
          )}
        >
          <Star className={cn(preset.is_default && "fill-current")} />
        </IconAction>
        <IconAction
          label={t("preset_move_up")}
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp />
        </IconAction>
        <IconAction
          label={t("preset_move_down")}
          disabled={last}
          onClick={() => onMove(1)}
        >
          <ArrowDown />
        </IconAction>
        <IconAction
          label={t("preset_rename")}
          onClick={() => {
            setName(preset.name);
            setMode("rename");
          }}
        >
          <Pencil />
        </IconAction>
        <IconAction
          label={t("delete")}
          onClick={() => setMode("delete")}
          className="hover:text-red-700"
        >
          <Trash2 />
        </IconAction>
      </div>
    </li>
  );
}

function AddPresetForm({
  camera,
  facilityId,
  defaultLocation,
  position,
  onDone,
}: {
  camera: CameraDevice;
  facilityId: string;
  defaultLocation: LocationRef | null;
  position: () => Promise<PositionPreset["ptz"]>;
  onDone: (created: PositionPreset | null) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [location, setLocation] = useState<LocationRef | null>(defaultLocation);
  const create = useMutation({
    mutationFn: async () =>
      cameraApi.presets.create(camera.id, {
        name: name.trim(),
        ptz: await position(),
        location: location!.id,
      }),
    onSuccess: (preset) => onDone(preset),
    onError: () => toast.error(t("preset_save_failed")),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() && location) create.mutate();
      }}
      className="space-y-3 rounded-lg border border-primary-200 bg-primary-50/40 p-3"
    >
      <p className="m-0 text-sm text-neutral-700">
        {t("save_current_view_description")}
      </p>
      <div className="grid items-start gap-3 md:grid-cols-2">
        <FormField label={t("preset_name")} required>
          {(field) => (
            <Input
              {...field}
              autoFocus
              value={name}
              maxLength={100}
              placeholder={t("preset_name_placeholder")}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </FormField>
        <FormField label={t("preset_location")} required>
          {(field) => (
            <LocationPicker
              id={field.id}
              facilityId={facilityId}
              value={location}
              onChange={setLocation}
            />
          )}
        </FormField>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onDone(null)}
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={!name.trim() || !location || create.isPending}
        >
          {create.isPending ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}
