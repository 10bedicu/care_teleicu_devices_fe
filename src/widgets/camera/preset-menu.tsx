import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import {
  Check,
  ChevronUp,
  Crosshair,
  Plus,
  RotateCcw,
  Star,
} from "lucide-react";
import { type FormEvent, useContext, useRef, useState } from "react";

import type { PositionPreset } from "@/features/camera/types";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GLASS, MENU_ITEM, MENU_POPUP } from "@/widgets/camera/glass";
import { Kbd, PortalContext } from "@/widgets/camera/overlay";

interface PresetMenuProps {
  presets: PositionPreset[];
  selected: PositionPreset | null;
  /** The camera has been moved away from the selected preset. */
  moved: boolean;
  locationName: string;
  canEdit: boolean;
  busy: boolean;
  onSelect: (preset: PositionPreset) => void;
  onUpdate: (preset: PositionPreset) => void;
  onCreate: (name: string) => Promise<unknown>;
}

/** The preset picker over the video, with save and update actions. */
export function PresetMenu({
  presets,
  selected,
  moved,
  locationName,
  canEdit,
  busy,
  onSelect,
  onUpdate,
  onCreate,
}: PresetMenuProps) {
  const { t } = useTranslation();
  const container = useContext(PortalContext);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);

  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          ref={triggerRef}
          className={cn(
            GLASS,
            "inline-flex h-10 max-w-60 items-center gap-2 rounded-full pr-3 pl-3.5 text-[13px] font-semibold outline-none hover:bg-neutral-900/70 focus-visible:ring-2 focus-visible:ring-emerald-300 data-[popup-open]:bg-neutral-900/80",
          )}
        >
          <Crosshair className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {selected?.name ?? t("choose_preset")}
          </span>
          {moved && (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-amber-300">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-amber-400"
              />
              {t("preset_moved")}
            </span>
          )}
          <ChevronUp
            className="size-4 shrink-0 opacity-70"
            aria-hidden="true"
          />
        </Menu.Trigger>
        <Menu.Portal container={container}>
          <Menu.Positioner
            side="top"
            align="end"
            sideOffset={8}
            className="z-30"
          >
            <Menu.Popup className={MENU_POPUP}>
              <Menu.Group>
                <Menu.GroupLabel className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase">
                  {t("presets_for", { location: locationName })}
                </Menu.GroupLabel>
                {presets.length === 0 && (
                  <p className="px-2.5 py-2 text-xs text-neutral-400">
                    {t("no_presets")}
                  </p>
                )}
                <Menu.RadioGroup
                  value={selected?.id ?? null}
                  onValueChange={(id: string) => {
                    const preset = presets.find((p) => p.id === id);
                    if (preset) onSelect(preset);
                  }}
                >
                  {presets.map((preset, index) => (
                    <Menu.RadioItem
                      key={preset.id}
                      value={preset.id}
                      closeOnClick
                      disabled={busy}
                      className={MENU_ITEM}
                    >
                      <span className="flex size-4 shrink-0 items-center justify-center text-emerald-300">
                        <Menu.RadioItemIndicator>
                          <Check className="size-4" />
                        </Menu.RadioItemIndicator>
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {preset.name}
                      </span>
                      {preset.is_default && (
                        <Star
                          className="size-3.5 shrink-0 fill-current text-neutral-400"
                          aria-label={t("default_preset")}
                        />
                      )}
                      {index < 9 && <Kbd>{index + 1}</Kbd>}
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </Menu.Group>

              {canEdit && (
                <>
                  <Menu.Separator className="mx-1 my-1.5 h-px bg-white/10" />
                  {moved && selected && (
                    <Menu.Item
                      className={cn(MENU_ITEM, "text-amber-200")}
                      onClick={() => onUpdate(selected)}
                    >
                      <RotateCcw
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      {t("update_preset_to_view", { name: selected.name })}
                    </Menu.Item>
                  )}
                  <Menu.Item
                    className={MENU_ITEM}
                    onClick={() => setSaving(true)}
                  >
                    <Plus className="size-4 shrink-0" aria-hidden="true" />
                    {t("save_view_as_preset")}
                  </Menu.Item>
                </>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      <SavePresetPopover
        open={saving}
        onOpenChange={setSaving}
        anchor={triggerRef}
        onCreate={onCreate}
      />
    </>
  );
}

function SavePresetPopover({
  open,
  onOpenChange,
  anchor,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: React.RefObject<HTMLButtonElement | null>;
  onCreate: (name: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const container = useContext(PortalContext);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setPending(true);
    try {
      await onCreate(trimmed);
      setName("");
      onOpenChange(false);
    } finally {
      setPending(false);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={anchor}
          side="top"
          align="end"
          sideOffset={8}
          className="z-30"
        >
          <Popover.Popup className={cn(MENU_POPUP, "w-72 p-3")}>
            <form onSubmit={submit} className="space-y-2.5">
              <Popover.Title className="text-sm font-semibold text-white">
                {t("save_view_as_preset_title")}
              </Popover.Title>
              <Popover.Description className="text-xs text-neutral-400">
                {t("save_view_as_preset_description")}
              </Popover.Description>
              <label className="block space-y-1">
                <span className="sr-only">{t("preset_name")}</span>
                <input
                  autoFocus
                  value={name}
                  maxLength={100}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={t("preset_name_placeholder")}
                  className="h-9 w-full rounded-lg border border-white/15 bg-white/5 px-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-emerald-300 focus:outline-none"
                />
              </label>
              <div className="flex justify-end gap-2">
                <Popover.Close className="h-8 rounded-lg px-3 text-xs font-semibold text-neutral-300 hover:bg-white/10">
                  {t("cancel")}
                </Popover.Close>
                <button
                  type="submit"
                  disabled={!name.trim() || pending}
                  className="h-8 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {pending ? t("saving") : t("save")}
                </button>
              </div>
            </form>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
