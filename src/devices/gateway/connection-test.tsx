import {
  CircleCheck,
  CircleX,
  Loader2,
  PlugZap,
  TriangleAlert,
} from "lucide-react";

import type { ProbeResult } from "@/features/gateway/health";
import { useTranslation } from "@/lib/i18n";

import { Button } from "@/components/ui/button";

/** A one-line verdict for a gateway probe. */
export function ProbeVerdict({ result }: { result: ProbeResult }) {
  const { t } = useTranslation();
  if (result.ok) {
    const healthy = result.health.server && result.health.database;
    return (
      <p
        role="status"
        className={
          healthy
            ? "m-0 flex items-center gap-1.5 text-sm text-green-800"
            : "m-0 flex items-center gap-1.5 text-sm text-amber-800"
        }
      >
        {healthy ? (
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {healthy
            ? t("gateway_reachable", { ms: result.latencyMs })
            : t("gateway_degraded", {
                ms: result.latencyMs,
                services: [
                  !result.health.server && t("gateway_service_server"),
                  !result.health.database && t("gateway_service_database"),
                ]
                  .filter(Boolean)
                  .join(", "),
              })}
        </span>
      </p>
    );
  }
  const message = {
    timeout: t("gateway_probe_timeout"),
    unreachable: t("gateway_probe_unreachable"),
    http: t("gateway_probe_http", { status: result.status }),
  }[result.reason];
  return (
    <p
      role="status"
      className="m-0 flex items-start gap-1.5 text-sm text-red-800"
    >
      <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export function ConnectionTest({
  disabled,
  checking,
  result,
  onTest,
}: {
  disabled: boolean;
  checking: boolean;
  result: ProbeResult | null;
  onTest: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || checking}
        onClick={onTest}
      >
        {checking ? (
          <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />
        ) : (
          <PlugZap aria-hidden="true" />
        )}
        {checking ? t("gateway_testing") : t("gateway_test_connection")}
      </Button>
      {result && !checking && <ProbeVerdict result={result} />}
    </div>
  );
}
