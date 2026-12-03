import type { MonitorDevice } from "@/features/devices/types";

export type MonitorEndpoint =
  | { kind: "ok"; url: string }
  /** The monitor has no gateway, or the gateway has no address. */
  | { kind: "no_gateway" }
  /** The monitor has no address for the gateway to reach it on. */
  | { kind: "no_address" }
  /** Only HL7 monitors stream live data today. */
  | { kind: "unsupported"; type: string }
  /** A plain ws:// gateway, which browsers refuse on an https page. */
  | { kind: "insecure_blocked"; gateway: string };

const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i;

/** Where to open the live socket for a monitor, or why we can't. */
export function monitorEndpoint(
  device: MonitorDevice,
  pageProtocol: string = globalThis.location?.protocol ?? "https:",
): MonitorEndpoint {
  const { type, endpoint_address, gateway } = device.care_metadata;
  if (type !== "HL7-Monitor") return { kind: "unsupported", type };

  const gatewayHost = gateway?.care_metadata.endpoint_address?.trim();
  if (!gatewayHost) return { kind: "no_gateway" };
  const address = endpoint_address?.trim();
  if (!address) return { kind: "no_address" };

  const insecure = !!gateway?.care_metadata.insecure;
  if (insecure && pageProtocol === "https:" && !LOOPBACK.test(gatewayHost)) {
    return { kind: "insecure_blocked", gateway: gatewayHost };
  }

  const scheme = insecure ? "ws" : "wss";
  return {
    kind: "ok",
    url: `${scheme}://${gatewayHost}/observations/${encodeURIComponent(address)}`,
  };
}
