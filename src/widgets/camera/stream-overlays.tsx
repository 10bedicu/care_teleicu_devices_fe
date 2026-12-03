import { CctvOff, Loader2, RefreshCw, ShieldAlert } from "lucide-react";

import type {
  StreamFailure,
  StreamStatus,
} from "@/features/camera/use-camera-stream";
import { useTranslation } from "@/lib/i18n";
import { formatDuration, useNow } from "@/lib/time";

interface StreamOverlayProps {
  status: StreamStatus;
  failure: StreamFailure | null;
  unreachable: boolean;
  frozeAt: number | null;
  retryAt: number | null;
  cameraName: string;
  gatewayName: string;
  onRetry: () => void;
}

/**
 * Covers the picture whenever it isn't live, saying what is happening and
 * what can be done. A frozen last frame stays visible underneath, dimmed,
 * so nobody mistakes it for live.
 */
export function StreamOverlay(props: StreamOverlayProps) {
  const { status } = props;
  if (status === "live") return null;
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-neutral-950/55 p-6 text-center text-white backdrop-blur-[2px]">
      <OverlayBody {...props} />
    </div>
  );
}

function RetryButton({
  onRetry,
  label,
}: {
  onRetry: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onRetry}
      className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-semibold outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-emerald-300"
    >
      <RefreshCw className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

function OverlayBody({
  status,
  failure,
  unreachable,
  frozeAt,
  retryAt,
  cameraName,
  gatewayName,
  onRetry,
}: StreamOverlayProps) {
  const { t, i18n } = useTranslation();
  const now = useNow(1000, retryAt !== null || frozeAt !== null);
  const wait = retryAt ? formatDuration(retryAt - now, i18n.language) : null;

  if (status === "failed") {
    const copy = {
      forbidden: [
        t("camera_forbidden_title"),
        t("camera_forbidden_description"),
      ],
      not_configured: [
        t("camera_not_configured_title"),
        t("camera_not_configured_description"),
      ],
      unsupported: [
        t("camera_unsupported_title"),
        t("camera_unsupported_description"),
      ],
    }[failure ?? "not_configured"];
    return (
      <div className="flex max-w-sm flex-col items-center gap-1.5">
        <ShieldAlert className="size-7 text-amber-300" aria-hidden="true" />
        <p className="text-sm font-semibold">{copy[0]}</p>
        <p className="text-xs text-neutral-300">{copy[1]}</p>
        {failure !== "forbidden" && (
          <RetryButton onRetry={onRetry} label={t("try_again")} />
        )}
      </div>
    );
  }

  if (status === "paused") {
    return (
      <p className="text-xs text-neutral-300">
        {t("camera_paused_description")}
      </p>
    );
  }

  if (unreachable) {
    return (
      <div className="flex max-w-sm flex-col items-center gap-1.5">
        <CctvOff className="size-7 text-red-300" aria-hidden="true" />
        <p className="text-sm font-semibold">{t("camera_unreachable_title")}</p>
        <p className="text-xs text-neutral-300">
          {t("camera_unreachable_description", { gateway: gatewayName })}
          {wait && ` ${t("retrying_in", { time: wait })}`}
        </p>
        <RetryButton onRetry={onRetry} label={t("retry_now")} />
      </div>
    );
  }

  if (status === "reconnecting") {
    return (
      <div className="flex max-w-sm flex-col items-center gap-1.5">
        <p className="text-sm font-semibold">{t("camera_interrupted_title")}</p>
        <p className="text-xs text-neutral-300 tabular-nums">
          {frozeAt
            ? t("camera_last_frame", {
                time: new Date(frozeAt).toLocaleTimeString(i18n.language),
              })
            : t("camera_reconnecting_description")}
          {wait && ` · ${t("retrying_in", { time: wait })}`}
        </p>
        <RetryButton onRetry={onRetry} label={t("retry_now")} />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2.5 text-neutral-200">
      <Loader2 className="size-7 motion-safe:animate-spin" aria-hidden="true" />
      <p className="text-sm font-medium">
        {t("camera_connecting_to", { name: cameraName })}
      </p>
    </div>
  );
}
