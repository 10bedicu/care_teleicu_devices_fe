import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity, Link2 } from "lucide-react";
import { toast } from "sonner";

import { deviceApi, deviceKeys } from "@/features/devices/api";
import { type MonitorDevice, deviceName } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import type { EncounterRead } from "@/types/care";

import { Button } from "@/components/ui/button";

/**
 * A monitor sits at the patient's bed but isn't linked to this encounter.
 * Linking is one tap for anyone who can edit the encounter.
 */
export function LinkMonitor({
  devices,
  encounter,
  readOnly,
}: {
  devices: MonitorDevice[];
  encounter: EncounterRead;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const location = encounter.current_location?.name ?? "";

  return (
    <div className="space-y-3 p-1">
      {devices.map((device) => (
        <div key={device.id} className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-cyan-50 text-cyan-700">
            <Activity className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold text-foreground">
              {t("link_monitor_title", { name: deviceName(device), location })}
            </p>
            <p className="text-xs text-soft-foreground">
              {t("link_monitor_description")}{" "}
              {readOnly ? t("link_monitor_read_only") : t("link_monitor_hint")}
            </p>
            {!readOnly && <LinkButton device={device} encounter={encounter} />}
          </div>
        </div>
      ))}
      {!readOnly && (
        <p className="text-xs text-placeholder-foreground">
          {t("link_monitor_unlinks_on_its_own")}
        </p>
      )}
    </div>
  );
}

function LinkButton({
  device,
  encounter,
}: {
  device: MonitorDevice;
  encounter: EncounterRead;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const name = deviceName(device);
  const link = useMutation({
    mutationFn: () =>
      deviceApi.associateEncounter(
        encounter.facility.id,
        device.id,
        encounter.id,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: deviceKeys.all });
      toast.success(t("monitor_linked", { name }));
    },
    onError: () => toast.error(t("monitor_link_failed", { name })),
  });

  return (
    <Button
      type="button"
      size="sm"
      className="mt-2"
      disabled={link.isPending}
      onClick={() => link.mutate()}
    >
      <Link2 />
      {link.isPending ? t("linking") : t("link_monitor_action")}
    </Button>
  );
}
