import { useGatewayProbe } from "@/features/gateway/health";
import { useTranslation } from "@/lib/i18n";
import type { DeviceConfigureFormProps } from "@/types/care";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

import { FormField } from "@/components/form-field";
import { PluginRoot } from "@/components/plugin-root";

import { ConnectionTest } from "@/devices/gateway/connection-test";

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

export default function GatewayConfigureForm(props: DeviceConfigureFormProps) {
  return (
    <PluginRoot>
      <GatewayForm {...props} />
    </PluginRoot>
  );
}

function GatewayForm({ metadata, onChange }: DeviceConfigureFormProps) {
  const { t } = useTranslation();
  const endpoint =
    typeof metadata.endpoint_address === "string"
      ? metadata.endpoint_address
      : "";
  const insecure = metadata.insecure === true;
  const trimmed = endpoint.trim();
  const hasScheme = SCHEME.test(trimmed);
  const probe = useGatewayProbe(hasScheme ? null : trimmed || null, insecure);

  // Emit only the gateway's write-spec fields.
  const emit = (patch: { endpoint_address?: string; insecure?: boolean }) =>
    onChange({ endpoint_address: endpoint, insecure, ...patch });

  const blockedByPage =
    insecure &&
    typeof location !== "undefined" &&
    location.protocol === "https:";

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <FormField
          label={t("gateway_address")}
          required
          description={t("gateway_address_hint")}
          error={hasScheme ? t("gateway_address_no_scheme") : undefined}
        >
          {(field) => (
            <Input
              {...field}
              value={endpoint}
              inputMode="url"
              spellCheck={false}
              placeholder={t("gateway_address_placeholder")}
              onChange={(event) =>
                emit({ endpoint_address: event.target.value })
              }
            />
          )}
        </FormField>

        <FormField
          label={t("gateway_secure")}
          description={
            insecure
              ? t("gateway_secure_off_hint")
              : t("gateway_secure_on_hint")
          }
        >
          {(field) => (
            <div className="flex h-12 items-center gap-3 md:h-10">
              <Switch
                id={field.id}
                aria-describedby={field["aria-describedby"]}
                checked={!insecure}
                onCheckedChange={(checked) => emit({ insecure: !checked })}
              />
              <span className="text-sm text-foreground">
                {insecure ? t("gateway_secure_off") : t("gateway_secure_on")}
              </span>
            </div>
          )}
        </FormField>
      </div>

      {blockedByPage && (
        <Alert variant="warning" className="px-3 py-2">
          <AlertDescription className="text-sm">
            {t("gateway_insecure_on_https")}
          </AlertDescription>
        </Alert>
      )}

      <ConnectionTest
        disabled={!trimmed || hasScheme}
        checking={probe.checking}
        result={probe.result}
        onTest={() => void probe.check()}
      />
    </div>
  );
}
