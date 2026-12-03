import { useEffect, useSyncExternalStore } from "react";

import {
  type FeedSnapshot,
  getFeed,
  releaseFeed,
  retainFeed,
} from "@/features/monitor/feed";

export interface MonitorFeedState extends FeedSnapshot {
  retry: () => void;
}

/** Live readings for a monitor socket; shared across widgets on the page. */
export function useMonitorFeed(url: string): MonitorFeedState {
  const feed = getFeed(url);

  useEffect(() => {
    retainFeed(url);
    return () => releaseFeed(url);
  }, [url]);

  const snapshot = useSyncExternalStore(feed.subscribe, feed.getSnapshot);
  return { ...snapshot, retry: feed.retryNow };
}
