import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { useTranslation } from "@/lib/i18n";
import type { DeviceConfigureFormProps } from "@/types/care";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { FormField } from "@/components/form-field";
import { PluginRoot } from "@/components/plugin-root";

import { gatewayIdOf } from "@/devices/gateway-id";
import { GatewaySelect } from "@/devices/gateway-select";

export default function CameraConfigureForm(props: DeviceConfigureFormProps) {
  return (
    <PluginRoot>
      <CameraForm {...props} />
    </PluginRoot>
  );
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

function CameraForm({
  facilityId,
  metadata,
  onChange,
}: DeviceConfigureFormProps) {
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const values = {
    gateway: gatewayIdOf(metadata.gateway),
    endpoint_address: text(metadata.endpoint_address),
    username: text(metadata.username),
    password: text(metadata.password),
    stream_id: text(metadata.stream_id),
  };

  // Emit only the camera's write-spec fields, with the gateway as an id.
  const emit = (patch: Partial<typeof values>) =>
    onChange({ type: "ONVIF", ...values, ...patch });

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <GatewaySelect
        facilityId={facilityId}
        value={values.gateway}
        onChange={(gateway) => emit({ gateway })}
      />

      <FormField
        label={t("camera_address")}
        required
        description={t("camera_address_hint")}
      >
        {(field) => (
          <Input
            {...field}
            value={values.endpoint_address}
            spellCheck={false}
            placeholder={t("camera_address_placeholder")}
            onChange={(event) => emit({ endpoint_address: event.target.value })}
          />
        )}
      </FormField>

      <FormField label={t("camera_username")} required>
        {(field) => (
          <Input
            {...field}
            value={values.username}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => emit({ username: event.target.value })}
          />
        )}
      </FormField>

      <FormField
        label={t("camera_password")}
        required
        description={t("camera_password_hint")}
      >
        {(field) => (
          <div className="relative">
            <Input
              {...field}
              type={showPassword ? "text" : "password"}
              value={values.password}
              autoComplete="new-password"
              className="pr-11"
              onChange={(event) => emit({ password: event.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-1/2 right-1 -translate-y-1/2 text-neutral-500"
              aria-label={
                showPassword
                  ? t("camera_password_hide")
                  : t("camera_password_show")
              }
              aria-pressed={showPassword}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        )}
      </FormField>

      <FormField
        label={t("camera_stream_id")}
        required
        description={t("camera_stream_id_hint")}
      >
        {(field) => (
          <Input
            {...field}
            value={values.stream_id}
            spellCheck={false}
            onChange={(event) => emit({ stream_id: event.target.value })}
          />
        )}
      </FormField>
    </div>
  );
}
