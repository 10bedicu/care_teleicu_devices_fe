import { CircleAlert, RefreshCw, WifiOff } from "lucide-react";

import type { FeedStatus } from "@/features/monitor/feed";
import type { MonitorFeedState } from "@/features/monitor/use-monitor-feed";
import { useTranslation } from "@/lib/i18n";
import { formatDuration, useNow } from "@/lib/time";

import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** The header chip: what the stream is doing, in one word. */
export function FeedStatusBadge({ status }: { status: FeedStatus }) {
  const { t } = useTranslation();
  if (status === "live") {
    return (
      <Badge variant="success" size="sm" role="status">
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-current motion-safe:animate-pulse"
        />
        {t("status_live")}
      </Badge>
    );
  }
  const label = {
    connecting: t("status_connecting"),
    reconnecting: t("status_reconnecting"),
    stale: t("status_no_data"),
    offline: t("status_monitor_offline"),
  }[status];
  return (
    <Badge
      variant={status === "connecting" ? "neutral" : "warning"}
      size="sm"
      role="status"
      dot
    >
      {label}
    </Badge>
  );
}

/**
 * Says why the numbers can't be trusted right now and what is being done
 * about it. Renders nothing while the feed is live or first connecting.
 */
export function FeedNotice({
  feed,
  gatewayName,
}: {
  feed: MonitorFeedState;
  gatewayName: string;
}) {
  const { t, i18n } = useTranslation();
  const { status, hasData, lastMessageAt, retryAt, retry } = feed;
  const waitingForRetry = retryAt !== null;
  const now = useNow(1000, status !== "live");
  const ago = (time: number | null) =>
    formatDuration(time === null ? 0 : now - time, i18n.language);
  const until = (time: number | null) =>
    formatDuration(time === null ? 0 : Math.max(0, time - now), i18n.language);

  let message: string | null = null;
  let canRetry = false;

  if (status === "stale") {
    message = hasData
      ? t("notice_stale", { time: ago(lastMessageAt) })
      : t("notice_silent", { gateway: gatewayName });
    canRetry = true;
  } else if (status === "offline") {
    message = t("notice_monitor_offline", { gateway: gatewayName });
  } else if (status === "reconnecting") {
    message = waitingForRetry
      ? t("notice_reconnecting_in", {
          gateway: gatewayName,
          time: until(retryAt),
        })
      : t("notice_reconnecting", { gateway: gatewayName });
    canRetry = waitingForRetry;
  } else if (status === "connecting" && waitingForRetry) {
    message = t("notice_unreachable", {
      gateway: gatewayName,
      time: until(retryAt),
    });
    canRetry = true;
  }

  if (!message) return null;

  const Icon =
    status === "offline" || status === "stale" ? CircleAlert : WifiOff;
  return (
    <Alert
      variant="warning"
      layout={canRetry ? "horizontal" : "vertical"}
      className="mb-2 px-3 py-2"
    >
      <Icon aria-hidden="true" />
      <AlertDescription className="text-xs">{message}</AlertDescription>
      {canRetry && (
        <AlertAction>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="text-amber-900 hover:bg-amber-100"
            onClick={retry}
          >
            <RefreshCw />
            {t("retry_now")}
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}
