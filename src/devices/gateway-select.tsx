import { useQuery } from "@tanstack/react-query";

import { deviceApi, deviceKeys } from "@/features/devices/api";
import {
  CARE_TYPES,
  type GatewayDevice,
  deviceName,
} from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";

import { FormField, NATIVE_SELECT } from "@/components/form-field";

const NONE = "";

/** Picks the TeleICU gateway a camera or monitor talks through. */
export function GatewaySelect({
  facilityId,
  value,
  onChange,
}: {
  facilityId: string;
  value: string | null;
  onChange: (gatewayId: string | null) => void;
}) {
  const { t } = useTranslation();
  const filters = { care_type: CARE_TYPES.gateway, limit: 100 };
  const gateways = useQuery({
    queryKey: deviceKeys.list(facilityId, filters),
    queryFn: ({ signal }) =>
      deviceApi.list<GatewayDevice>(facilityId, filters, signal),
    select: (data) => data.results,
  });
  const list = gateways.data ?? [];
  const selected = list.find((gateway) => gateway.id === value);

  return (
    <FormField
      label={t("gateway")}
      required
      description={
        gateways.isSuccess && list.length === 0
          ? t("gateway_none_in_facility")
          : selected?.care_metadata.endpoint_address
            ? t("gateway_reached_at", {
                address: selected.care_metadata.endpoint_address,
              })
            : t("gateway_hint")
      }
    >
      {(field) => (
        <select
          {...field}
          className={NATIVE_SELECT}
          value={value ?? NONE}
          disabled={gateways.isLoading}
          onChange={(event) => onChange(event.target.value || null)}
        >
          <option value={NONE}>
            {gateways.isLoading ? t("loading") : t("gateway_choose")}
          </option>
          {list.map((gateway) => (
            <option key={gateway.id} value={gateway.id}>
              {deviceName(gateway)}
            </option>
          ))}
          {value && !selected && gateways.isSuccess && (
            <option value={value}>{t("gateway_unknown")}</option>
          )}
        </select>
      )}
    </FormField>
  );
}
