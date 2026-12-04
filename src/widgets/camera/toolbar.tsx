import { Popover } from "@base-ui/react/popover";
import { Keyboard, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { useContext } from "react";

import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GLASS, ICON_BUTTON, MENU_POPUP } from "@/widgets/camera/glass";
import { Hint, Kbd, PortalContext } from "@/widgets/camera/overlay";

export function FeedToolbar({
  onReconnect,
  fullscreen,
  onToggleFullscreen,
  canControl,
}: {
  onReconnect: () => void;
  fullscreen: boolean;
  /** Undefined where the browser can't put an element in full screen. */
  onToggleFullscreen?: () => void;
  canControl: boolean;
}) {
  const { t } = useTranslation();
  const container = useContext(PortalContext);

  const shortcuts: [string, string][] = [
    ...(canControl
      ? ([
          ["← ↑ → ↓", t("shortcut_pan_tilt")],
          ["+ −", t("zoom")],
          ["1–9", t("shortcut_presets")],
          ["0", t("back_to_preset")],
          ["S", t("movement_step_hint")],
        ] as [string, string][])
      : []),
    ["F", t("full_screen")],
    ["R", t("reconnect")],
  ];

  return (
    <div
      role="toolbar"
      aria-label={t("feed_actions")}
      className={cn(GLASS, "flex h-10 items-center rounded-full px-0.5")}
    >
      <Hint label={t("reconnect")} shortcut="R">
        <button
          type="button"
          aria-label={t("reconnect")}
          onClick={onReconnect}
          className={cn(ICON_BUTTON, "size-9")}
        >
          <RefreshCw className="size-4" />
        </button>
      </Hint>

      <Popover.Root>
        <Hint label={t("keyboard_shortcuts")}>
          <Popover.Trigger
            aria-label={t("keyboard_shortcuts")}
            className={cn(ICON_BUTTON, "size-9")}
          >
            <Keyboard className="size-4" />
          </Popover.Trigger>
        </Hint>
        <Popover.Portal container={container}>
          <Popover.Positioner
            side="top"
            align="end"
            sideOffset={8}
            className="z-30"
          >
            <Popover.Popup className={cn(MENU_POPUP, "w-64 p-3")}>
              <Popover.Title className="mb-2 text-sm font-semibold text-white">
                {t("keyboard_shortcuts")}
              </Popover.Title>
              <Popover.Description className="mb-2.5 text-xs text-neutral-400">
                {t("keyboard_shortcuts_hint")}
              </Popover.Description>
              <dl className="m-0 space-y-1.5">
                {shortcuts.map(([keys, action]) => (
                  <div
                    key={keys}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <dt className="text-neutral-300">{action}</dt>
                    <dd className="m-0">
                      <Kbd>{keys}</Kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>

      {onToggleFullscreen && (
        <Hint
          label={fullscreen ? t("exit_full_screen") : t("full_screen")}
          shortcut="F"
        >
          <button
            type="button"
            aria-label={fullscreen ? t("exit_full_screen") : t("full_screen")}
            onClick={onToggleFullscreen}
            className={cn(ICON_BUTTON, "size-9")}
          >
            {fullscreen ? (
              <Minimize2 className="size-4" />
            ) : (
              <Maximize2 className="size-4" />
            )}
          </button>
        </Hint>
      )}
    </div>
  );
}
