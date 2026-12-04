import { AlertCircle, PlugZap, Settings2 } from "lucide-react";
import type { ReactNode } from "react";

import { useTranslation } from "@/lib/i18n";
import { HttpError } from "@/lib/request";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export function WidgetLoading({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      <Skeleton className={className ?? "h-40 w-full rounded-lg"} />
    </div>
  );
}

/**
 * Load failure with a retry, as core's `ClinicalListError`. A 404 from one of
 * the plugin's own API routes means CARE's server doesn't have the TeleICU
 * backend plugin, which no retry will fix, so that gets its own message.
 */
export function WidgetError({
  error,
  onRetry,
  isRetrying,
}: {
  error?: unknown;
  onRetry: () => unknown;
  isRetrying?: boolean;
}) {
  const { t } = useTranslation();
  if (error instanceof HttpError && error.status === 404) {
    return (
      <EmptyState
        icon={<PlugZap className="size-8 text-placeholder-foreground" />}
        title={t("backend_missing_title")}
        description={t("backend_missing_description")}
      />
    );
  }
  return (
    <Alert variant="destructive">
      <AlertCircle aria-hidden="true" />
      <AlertDescription className="space-y-2">
        <p>{t("devices_load_error")}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isRetrying}
          onClick={() => onRetry()}
        >
          {t("try_again")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function WidgetEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={description}
      action={action}
    />
  );
}

/** Shown when saved workspace config had values the widget couldn't use. */
export function ConfigNotice({ keys }: { keys: string[] }) {
  const { t } = useTranslation();
  if (keys.length === 0) return null;
  return (
    <p className="mb-2 flex items-center gap-1.5 px-1 text-xs text-soft-foreground">
      <Settings2 className="size-3.5 shrink-0" aria-hidden="true" />
      {t("config_invalid_using_defaults", { keys: keys.join(", ") })}
    </p>
  );
}
