import type { CameraDevice } from "@/features/devices/types";

export type CameraEndpoint =
  | { kind: "ok"; mse: string; hls: string }
  /** No gateway, or the gateway has no address. */
  | { kind: "no_gateway" }
  /** The camera has no stream id on the gateway. */
  | { kind: "no_stream" }
  /** A plain-http gateway, which browsers refuse on an https page. */
  | { kind: "insecure_blocked"; gateway: string };

const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i;

/** Whether a camera can stream at all, before asking for a token. */
export function cameraEndpoint(
  camera: CameraDevice,
  pageProtocol: string = globalThis.location?.protocol ?? "https:",
): Exclude<CameraEndpoint, { kind: "ok" }> | { kind: "ok" } {
  const { gateway, stream_id } = camera.care_metadata;
  const host = gateway?.care_metadata.endpoint_address?.trim();
  if (!host) return { kind: "no_gateway" };
  if (!stream_id?.trim()) return { kind: "no_stream" };
  const insecure = !!gateway?.care_metadata.insecure;
  if (insecure && pageProtocol === "https:" && !LOOPBACK.test(host)) {
    return { kind: "insecure_blocked", gateway: host };
  }
  return { kind: "ok" };
}

/**
 * The gateway's stream server (RTSPtoWeb) URLs for a camera: MSE over a
 * WebSocket, and HLS for browsers without Media Source Extensions.
 */
export function streamUrls(
  camera: CameraDevice,
  token: string,
  pageProtocol: string = globalThis.location?.protocol ?? "https:",
): CameraEndpoint {
  const check = cameraEndpoint(camera, pageProtocol);
  if (check.kind !== "ok") return check;

  const { gateway, stream_id } = camera.care_metadata;
  const host = gateway!.care_metadata.endpoint_address!.trim();
  const secure = !gateway!.care_metadata.insecure;
  const id = encodeURIComponent(stream_id.trim());
  const query = new URLSearchParams({ uuid: stream_id.trim(), channel: "0" });
  if (token) query.set("token", token);

  return {
    kind: "ok",
    mse: `${secure ? "wss" : "ws"}://${host}/stream/${id}/channel/0/mse?${query}`,
    hls: `${secure ? "https" : "http"}://${host}/stream/${id}/channel/0/hls/live/index.m3u8?${query}`,
  };
}
