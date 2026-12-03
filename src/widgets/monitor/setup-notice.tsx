import { Link } from "@tanstack/react-router";
import { Settings2, ShieldAlert, TriangleAlert } from "lucide-react";

import { type MonitorDevice, deviceName } from "@/features/devices/types";
import type { MonitorEndpoint } from "@/features/monitor/endpoint";
import { useTranslation } from "@/lib/i18n";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const devicePath = (facilityId: string, deviceId: string) =>
  `/facility/${facilityId}/settings/devices/${deviceId}`;

/** Why a linked monitor can't stream, and where to fix it. */
export function SetupNotice({
  endpoint,
  device,
  facilityId,
}: {
  endpoint: Exclude<MonitorEndpoint, { kind: "ok" }>;
  device: MonitorDevice;
  facilityId: string;
}) {
  const { t } = useTranslation();
  const name = deviceName(device);

  const copy = {
    no_gateway: {
      title: t("setup_no_gateway_title", { name }),
      body: t("setup_no_gateway_description"),
    },
    no_address: {
      title: t("setup_no_address_title", { name }),
      body: t("setup_no_address_description"),
    },
    unsupported: {
      title: t("setup_unsupported_title", { name }),
      body: t("setup_unsupported_description", {
        type: endpoint.kind === "unsupported" ? endpoint.type : "",
      }),
    },
    insecure_blocked: {
      title: t("setup_insecure_title"),
      body: t("setup_insecure_description", {
        gateway: endpoint.kind === "insecure_blocked" ? endpoint.gateway : "",
      }),
    },
  }[endpoint.kind];

  const Icon =
    endpoint.kind === "insecure_blocked" ? ShieldAlert : TriangleAlert;

  return (
    <Alert variant="warning" className="px-3 py-2.5">
      <Icon aria-hidden="true" />
      <AlertTitle className="text-sm">{copy.title}</AlertTitle>
      <AlertDescription className="space-y-1.5 text-xs">
        <p>{copy.body}</p>
        {endpoint.kind !== "unsupported" && (
          <Link
            to={devicePath(facilityId, device.id)}
            className="inline-flex items-center gap-1 font-semibold text-amber-900 underline-offset-2 hover:underline"
          >
            <Settings2 className="size-3.5" aria-hidden="true" />
            {t("open_device_settings")}
          </Link>
        )}
      </AlertDescription>
    </Alert>
  );
}
