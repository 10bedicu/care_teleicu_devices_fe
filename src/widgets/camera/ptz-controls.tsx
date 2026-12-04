import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Minus,
  Plus,
} from "lucide-react";

import { type Move, type Step } from "@/features/camera/ptz";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GLASS, ICON_BUTTON } from "@/widgets/camera/glass";
import { Hint } from "@/widgets/camera/overlay";

interface PtzControlsProps {
  onMove: (move: Move) => void;
  /** Returns to the selected preset; hidden when there is none. */
  onRecenter?: () => void;
  step: Step;
  onCycleStep: () => void;
  busy: boolean;
}

/** A round pad for pan and tilt, a zoom rocker and the step size. */
export function PtzControls({
  onMove,
  onRecenter,
  step,
  onCycleStep,
  busy,
}: PtzControlsProps) {
  const { t } = useTranslation();
  const arrow = (
    move: Move,
    label: string,
    shortcut: string,
    Icon: typeof ChevronUp,
    position: string,
  ) => (
    <Hint label={label} shortcut={shortcut}>
      <button
        type="button"
        aria-label={label}
        disabled={busy}
        onClick={() => onMove(move)}
        className={cn(ICON_BUTTON, "absolute size-11", position)}
      >
        <Icon className="size-5" strokeWidth={2.25} />
      </button>
    </Hint>
  );

  return (
    <div className="flex items-end gap-2">
      <div
        role="group"
        aria-label={t("pan_and_tilt")}
        className={cn(GLASS, "relative size-[7.5rem] rounded-full")}
      >
        {arrow(
          "up",
          t("tilt_up"),
          "↑",
          ChevronUp,
          "top-1 left-1/2 -translate-x-1/2",
        )}
        {arrow(
          "left",
          t("pan_left"),
          "←",
          ChevronLeft,
          "top-1/2 left-1 -translate-y-1/2",
        )}
        {arrow(
          "right",
          t("pan_right"),
          "→",
          ChevronRight,
          "top-1/2 right-1 -translate-y-1/2",
        )}
        {arrow(
          "down",
          t("tilt_down"),
          "↓",
          ChevronDown,
          "bottom-1 left-1/2 -translate-x-1/2",
        )}
        {onRecenter && (
          <Hint label={t("back_to_preset")} shortcut="0">
            <button
              type="button"
              aria-label={t("back_to_preset")}
              disabled={busy}
              onClick={onRecenter}
              className={cn(
                ICON_BUTTON,
                "absolute top-1/2 left-1/2 size-9 -translate-x-1/2 -translate-y-1/2 bg-white/10",
              )}
            >
              <Crosshair className="size-4" />
            </button>
          </Hint>
        )}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <div
          role="group"
          aria-label={t("zoom")}
          className={cn(GLASS, "flex flex-col rounded-full")}
        >
          <Hint label={t("zoom_in")} shortcut="+" side="right">
            <button
              type="button"
              aria-label={t("zoom_in")}
              disabled={busy}
              onClick={() => onMove("zoom_in")}
              className={cn(ICON_BUTTON, "size-11")}
            >
              <Plus className="size-5" strokeWidth={2.25} />
            </button>
          </Hint>
          <Hint label={t("zoom_out")} shortcut="−" side="right">
            <button
              type="button"
              aria-label={t("zoom_out")}
              disabled={busy}
              onClick={() => onMove("zoom_out")}
              className={cn(ICON_BUTTON, "size-11")}
            >
              <Minus className="size-5" strokeWidth={2.25} />
            </button>
          </Hint>
        </div>
        <Hint label={t("movement_step_hint")} shortcut="S" side="right">
          <button
            type="button"
            aria-label={t("movement_step", { step })}
            onClick={onCycleStep}
            className={cn(
              GLASS,
              "h-7 rounded-full px-2.5 text-[11px] font-semibold tabular-nums outline-none hover:bg-neutral-900/70 focus-visible:ring-2 focus-visible:ring-emerald-300",
            )}
          >
            {t("movement_step_short", { step })}
          </button>
        </Hint>
      </div>
    </div>
  );
}
