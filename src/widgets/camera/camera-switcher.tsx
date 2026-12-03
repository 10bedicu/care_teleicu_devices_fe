import { Menu } from "@base-ui/react/menu";
import { Check, ChevronDown } from "lucide-react";
import { useContext } from "react";

import { type CameraDevice, deviceName } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CHIP, MENU_ITEM, MENU_POPUP } from "@/widgets/camera/glass";
import { PortalContext } from "@/widgets/camera/overlay";

const SEPARATOR = "·";

/** "ICU-04 · ICU camera", and a menu to switch when there are several. */
export function CameraSwitcher({
  cameras,
  current,
  locationName,
  onChange,
}: {
  cameras: CameraDevice[];
  current: CameraDevice;
  locationName?: string;
  onChange: (camera: CameraDevice) => void;
}) {
  const { t } = useTranslation();
  const container = useContext(PortalContext);
  const label = (
    <>
      {locationName && (
        <>
          <span>{locationName}</span>
          <span aria-hidden="true" className="text-white/50">
            {SEPARATOR}
          </span>
        </>
      )}
      <span className="truncate">{deviceName(current)}</span>
    </>
  );

  if (cameras.length < 2) {
    return <span className={cn(CHIP, "max-w-72")}>{label}</span>;
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={t("switch_camera")}
        className={cn(
          CHIP,
          "max-w-72 pr-1.5 outline-none hover:bg-neutral-900/70 focus-visible:ring-2 focus-visible:ring-emerald-300",
        )}
      >
        {label}
        <ChevronDown
          className="size-3.5 shrink-0 opacity-70"
          aria-hidden="true"
        />
      </Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          className="z-30"
        >
          <Menu.Popup className={MENU_POPUP}>
            <Menu.RadioGroup
              value={current.id}
              onValueChange={(id: string) => {
                const next = cameras.find((camera) => camera.id === id);
                if (next) onChange(next);
              }}
            >
              {cameras.map((camera) => (
                <Menu.RadioItem
                  key={camera.id}
                  value={camera.id}
                  closeOnClick
                  className={MENU_ITEM}
                >
                  <span className="flex size-4 shrink-0 items-center justify-center text-emerald-300">
                    <Menu.RadioItemIndicator>
                      <Check className="size-4" />
                    </Menu.RadioItemIndicator>
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {deviceName(camera)}
                  </span>
                  <span className="font-mono text-[11px] text-neutral-400">
                    {camera.registered_name}
                  </span>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
