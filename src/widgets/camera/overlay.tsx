import { Tooltip } from "@base-ui/react/tooltip";
import { Loader2, Pause, WifiOff } from "lucide-react";
import {
  type ReactElement,
  type ReactNode,
  type RefObject,
  createContext,
  useContext,
} from "react";

import type { StreamStatus } from "@/features/camera/use-camera-stream";
import { useTranslation } from "@/lib/i18n";
import { useNow } from "@/lib/time";
import { cn } from "@/lib/utils";
import { formatElapsed } from "@/widgets/camera/format";
import { CHIP } from "@/widgets/camera/glass";

/**
 * Popups (menus, tooltips) render inside the tile, so they stay within the
 * plugin's style scope and remain visible in full screen.
 */
export const PortalContext =
  createContext<RefObject<HTMLElement | null> | null>(null);

/** The always-visible stream state chip, top left. */
export function StatusChip({ status }: { status: StreamStatus }) {
  const { t } = useTranslation();
  const base =
    "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold tracking-[0.08em] uppercase";

  if (status === "live") {
    return (
      <span
        role="status"
        // A fixed red, not the palette's: CARE's protanopia theme turns the
        // red scale yellow, which white text can't sit on. "LIVE" is
        // carried by the word, so the hue needn't change.
        className={cn(base, "bg-[#dc2626] text-white shadow-sm")}
      >
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-white motion-safe:animate-pulse"
        />
        {t("camera_live")}
      </span>
    );
  }
  if (status === "reconnecting") {
    return (
      <span role="status" className={cn(base, "bg-amber-400 text-amber-950")}>
        <Loader2
          className="size-3 motion-safe:animate-spin"
          aria-hidden="true"
        />
        {t("camera_reconnecting")}
      </span>
    );
  }
  const label = {
    connecting: t("camera_connecting"),
    paused: t("camera_paused"),
    failed: t("camera_offline"),
  }[status];
  const Icon =
    status === "connecting" ? Loader2 : status === "paused" ? Pause : WifiOff;
  return (
    <span
      role="status"
      className={cn(
        base,
        "border border-white/15 bg-white/15 text-neutral-100 backdrop-blur-md",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-3",
          status === "connecting" && "motion-safe:animate-spin",
        )}
      />
      {label}
    </span>
  );
}

/** 0 weak, 1 fair, 2 strong. */
export type Signal = 0 | 1 | 2;

export function SignalBars({ signal }: { signal: Signal }) {
  const { t } = useTranslation();
  const color = ["bg-red-400", "bg-amber-300", "bg-emerald-400"][signal];
  const label = [t("signal_weak"), t("signal_fair"), t("signal_strong")][
    signal
  ];
  return (
    <span role="img" aria-label={label} className="flex h-3 items-end gap-0.5">
      {[0, 1, 2].map((bar) => (
        <span
          key={bar}
          className={cn(
            "w-[3px] rounded-[1px]",
            ["h-1", "h-2", "h-3"][bar],
            bar <= signal ? color : "bg-white/25",
          )}
        />
      ))}
    </span>
  );
}

/** How long the picture has been up in this session, top right. */
export function ElapsedChip({
  startedAt,
  signal,
}: {
  startedAt: number;
  signal: Signal | null;
}) {
  const { t } = useTranslation();
  const now = useNow(1000);
  return (
    <span
      className={cn(CHIP, "font-semibold tracking-wide tabular-nums")}
      title={t("camera_live_for")}
    >
      {signal !== null && <SignalBars signal={signal} />}
      <span>{formatElapsed(now - startedAt)}</span>
    </span>
  );
}

/** A tooltip for controls over the video, with an optional shortcut. */
export function Hint({
  label,
  shortcut,
  side = "top",
  children,
}: {
  label: string;
  shortcut?: string;
  side?: "top" | "bottom" | "left" | "right";
  children: ReactElement;
}) {
  const container = useContext(PortalContext);
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal container={container}>
        <Tooltip.Positioner side={side} sideOffset={8} className="z-30">
          <Tooltip.Popup className="flex items-center gap-2 rounded-md bg-neutral-950/90 px-2 py-1 text-xs font-medium text-white shadow-lg ring-1 ring-white/10 transition-opacity duration-100 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">
            {label}
            {shortcut && <Kbd>{shortcut}</Kbd>}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-b-2 border-white/20 bg-white/10 px-1 font-mono text-[11px] text-neutral-100">
      {children}
    </kbd>
  );
}
