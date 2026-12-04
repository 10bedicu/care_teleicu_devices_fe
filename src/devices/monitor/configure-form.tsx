import type { MonitorMetadata } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import type { DeviceConfigureFormProps } from "@/types/care";

import { Input } from "@/components/ui/input";

import { FormField, NATIVE_SELECT } from "@/components/form-field";
import { PluginRoot } from "@/components/plugin-root";

import { gatewayIdOf } from "@/devices/gateway-id";
import { GatewaySelect } from "@/devices/gateway-select";

const TYPES: MonitorMetadata["type"][] = ["HL7-Monitor", "Ventilator"];

export default function MonitorConfigureForm(props: DeviceConfigureFormProps) {
  return (
    <PluginRoot>
      <MonitorForm {...props} />
    </PluginRoot>
  );
}

function MonitorForm({
  facilityId,
  metadata,
  onChange,
}: DeviceConfigureFormProps) {
  const { t } = useTranslation();
  const type =
    metadata.type === "Ventilator" ? "Ventilator" : ("HL7-Monitor" as const);
  const gateway = gatewayIdOf(metadata.gateway);
  const endpoint =
    typeof metadata.endpoint_address === "string"
      ? metadata.endpoint_address
      : "";

  // Emit only the monitor's write-spec fields, with the gateway as an id.
  const emit = (
    patch: Partial<{
      type: MonitorMetadata["type"];
      gateway: string | null;
      endpoint_address: string;
    }>,
  ) =>
    onChange({
      type,
      gateway,
      endpoint_address: endpoint,
      ...patch,
    });

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <FormField
        label={t("monitor_type")}
        required
        description={
          type === "Ventilator" ? t("monitor_type_ventilator_hint") : undefined
        }
      >
        {(field) => (
          <select
            {...field}
            className={NATIVE_SELECT}
            value={type}
            onChange={(event) =>
              emit({ type: event.target.value as MonitorMetadata["type"] })
            }
          >
            {TYPES.map((value) => (
              <option key={value} value={value}>
                {t(`monitor_type_${value}`)}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <GatewaySelect
        facilityId={facilityId}
        value={gateway}
        onChange={(next) => emit({ gateway: next })}
      />

      <FormField
        label={t("monitor_address")}
        required
        description={t("monitor_address_hint")}
      >
        {(field) => (
          <Input
            {...field}
            value={endpoint}
            spellCheck={false}
            placeholder={t("monitor_address_placeholder")}
            onChange={(event) => emit({ endpoint_address: event.target.value })}
          />
        )}
      </FormField>
    </div>
  );
}
