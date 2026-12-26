import { type Paginated, path, request } from "@/lib/request";

export type UptimeStatus = "up" | "down" | "unknown";

/** A change in a device's reachability, as the backend's checker saw it. */
export interface UptimeEvent {
  id: string;
  status: UptimeStatus;
  /** `ok`, `timeout`, `http_504`, `gateway_down`, … */
  reason: string;
  /** When the new status was first seen. */
  timestamp: string;
  /** The latest check that still found this status. */
  last_checked_at: string;
  gateway: {
    id: string;
    registered_name: string;
    user_friendly_name: string | null;
  } | null;
}

export interface CurrentUptime {
  event: UptimeEvent | null;
  /** True when the checker hasn't reported on the device for 2 intervals. */
  stale: boolean;
  /** Seconds between checks. */
  check_interval: number;
}

interface EventFilters {
  timestamp_after?: string;
  timestamp_before?: string;
  limit?: number;
  offset?: number;
}

const PAGE_SIZE = 200; // CARE's largest page
const MAX_EVENTS = 1000;

const eventsPath = (deviceId: string) =>
  path`/api/gateway_device/devices/${deviceId}/uptime_events/`;

export const uptimeApi = {
  /** Newest first. */
  list: (deviceId: string, filters: EventFilters, signal?: AbortSignal) =>
    request<Paginated<UptimeEvent>>(eventsPath(deviceId), {
      query: { ...filters },
      signal,
    }),

  current: (deviceId: string, signal?: AbortSignal) =>
    request<CurrentUptime>(`${eventsPath(deviceId)}current/`, { signal }),
};

export interface UptimeWindowData {
  /** The window, in ms since the epoch. */
  from: number;
  to: number;
  /** Every change in the window, plus the one in effect when it began. */
  events: UptimeEvent[];
  /** More changes happened in the window than were fetched. */
  truncated: boolean;
}

/** The changes needed to draw a device's uptime over the last `spanMs`. */
export async function fetchUptimeWindow(
  deviceId: string,
  spanMs: number,
  signal?: AbortSignal,
): Promise<UptimeWindowData> {
  const to = Date.now();
  const from = to - spanMs;
  const since = new Date(from).toISOString();

  const listInWindow = async () => {
    const found: UptimeEvent[] = [];
    let total = 0;
    do {
      const page = await uptimeApi.list(
        deviceId,
        { timestamp_after: since, limit: PAGE_SIZE, offset: found.length },
        signal,
      );
      total = page.count;
      found.push(...page.results);
      if (page.results.length === 0) break;
    } while (found.length < total && found.length < MAX_EVENTS);
    return { found, total };
  };

  const [before, inWindow] = await Promise.all([
    uptimeApi.list(deviceId, { timestamp_before: since, limit: 1 }, signal),
    listInWindow(),
  ]);
  const events = [...before.results, ...inWindow.found];
  // Both filters include an event stamped exactly at `since`.
  const unique = [...new Map(events.map((e) => [e.id, e])).values()];
  return {
    from,
    to,
    events: unique,
    truncated: inWindow.found.length < inWindow.total,
  };
}

export const uptimeKeys = {
  all: ["teleicu", "uptime"] as const,
  current: (deviceId: string) =>
    [...uptimeKeys.all, deviceId, "current"] as const,
  window: (deviceId: string, windowKey: string) =>
    [...uptimeKeys.all, deviceId, "window", windowKey] as const,
};
