/**
 * Local stand-in for CARE's device endpoints and a TeleICU gateway, for the
 * playground (`npm run playground`) and for manual testing.
 *
 *   npm run mock            # https://teleicu-mock.localhost (portless)
 *   npx tsx scripts/mock-server.ts   # http://localhost:10121
 *
 * HTTP (CARE API shape):
 *   GET  /api/v1/facility/:facility/device/?care_type&current_encounter&current_location
 *   POST /api/v1/facility/:facility/device/:id/associate_encounter/
 *   GET  /api/camera_device/preset_encounter_cameras/:encounter/
 *   GET  /api/camera_device/actions/:camera/(stream_token|get_status)/
 *   POST /api/camera_device/actions/:camera/(relative_move|absolute_move)/
 *   GET|POST /api/camera_device/:camera/position_presets/
 *   PUT  /api/camera_device/:camera/position_presets/:preset/
 *   POST /api/camera_device/:camera/position_presets/:preset/set_default/
 * WebSocket (gateway shapes):
 *   /observations/:monitorAddress        vitals, src/features/monitor/protocol.ts
 *   /stream/:streamId/channel/0/mse      fMP4 video, scripts/mock-camera.ts
 * Control:
 *   GET  /__mock/state
 *   POST /__mock/scenario/:name   normal | tachycardia | desaturation |
 *                                 leads_off | silent | monitor_offline |
 *                                 disconnect | unlink | link |
 *                                 no_gateway | gateway |
 *                                 camera_ok | camera_forbidden |
 *                                 camera_offline | camera_drop |
 *                                 camera_no_backend (TeleICU backend
 *                                 plugin missing: /api/camera_device 404s) |
 *                                 one_camera | two_cameras |
 *                                 one_monitor | two_monitors |
 *                                 messy_waves | clean_waves (waveform
 *                                 chunks split, jittered and mis-rated,
 *                                 the way real gateways deliver them) |
 *                                 gateway_ok | gateway_db_down | gateway_down
 */
import http from "node:http";
import { type WebSocket, WebSocketServer } from "ws";

import type {
  Interpretation,
  Observation,
  ObservationMessage,
} from "../src/features/monitor/protocol";
import {
  type PTZ,
  absoluteMove,
  addViewer,
  camera,
  status as cameraStatus,
  dropViewers,
  relativeMove,
  seedPresets,
  viewerCount,
} from "./mock-camera";
import { listLocations, locationJson } from "./mock-locations";

// portless provides PORT, HOST and the public https URL.
const PORT = Number(process.env.PORT ?? 10121);
const HOST = process.env.HOST ?? "127.0.0.1";
const PUBLIC_URL = new URL(
  process.env.PORTLESS_URL ?? `http://localhost:${PORT}`,
);
const TICK_MS = 500;

const ENCOUNTER_ID = "enc-1";
const LOCATION_ID = "loc-icu-04";
const MONITOR_ADDRESS = "192.168.1.14";
/** A second monitor for `two_monitors`; it streams the same simulation. */
const SPARE_MONITOR_ADDRESS = "192.168.1.15";

type Scenario =
  | "normal"
  | "tachycardia"
  | "desaturation"
  | "leads_off"
  | "silent"
  | "monitor_offline";

const state = {
  scenario: "normal" as Scenario,
  monitorLinked: true,
  monitorHasGateway: true,
  camera: "ok" as "ok" | "forbidden" | "offline" | "no_backend",
  twoCameras: false,
  twoMonitors: false,
  messyWaves: false,
  gateway: "ok" as "ok" | "db_down" | "down",
};

/** The patient's bed, as CARE returns it (see mock-locations.ts). */
const LOCATION = locationJson(LOCATION_ID) as { id: string; name: string };
/** Cameras hang in a room and cover its beds. */
const CAMERA_ROOM_ID = "loc-icu-room-1";
seedPresets(LOCATION, [
  locationJson("loc-icu-03") as { id: string; name: string },
  locationJson("loc-icu-05") as { id: string; name: string },
]);

// ─── Devices ────────────────────────────────────────────────────────────────

/** The mock is its own gateway: the monitor socket is served from here too. */
const gateway = {
  id: "gw-1",
  registered_name: "ICU-GW-01",
  user_friendly_name: "ICU gateway",
  status: "active",
  availability_status: "available",
  care_type: "gateway",
  care_metadata: {
    endpoint_address: PUBLIC_URL.host,
    insecure: PUBLIC_URL.protocol === "http:",
  },
};

function devices() {
  return [
    {
      ...gateway,
      current_location: LOCATION_ID,
      current_encounter: null,
    },
    {
      id: "mon-1",
      registered_name: "MX450-0412",
      user_friendly_name: "Bed 4 monitor",
      status: "active",
      availability_status: "available",
      care_type: "vitals-observation",
      care_metadata: {
        type: "HL7-Monitor",
        endpoint_address: MONITOR_ADDRESS,
        gateway: state.monitorHasGateway ? gateway : null,
      },
      current_location: LOCATION_ID,
      current_encounter: state.monitorLinked ? ENCOUNTER_ID : null,
    },
    ...(state.twoMonitors
      ? [
          {
            id: "mon-2",
            registered_name: "MX450-0977",
            user_friendly_name: "Spare monitor",
            status: "active",
            availability_status: "available",
            care_type: "vitals-observation",
            care_metadata: {
              type: "HL7-Monitor",
              endpoint_address: SPARE_MONITOR_ADDRESS,
              gateway,
            },
            current_location: LOCATION_ID,
            current_encounter: ENCOUNTER_ID,
          },
        ]
      : []),
    {
      id: "cam-1",
      registered_name: "CAM-ICU-04",
      user_friendly_name: "ICU camera",
      status: "active",
      availability_status: "available",
      care_type: "camera",
      care_metadata: {
        type: "ONVIF",
        endpoint_address: "192.168.1.64",
        stream_id: "cam-icu-04",
        gateway,
      },
      current_location: CAMERA_ROOM_ID,
      current_encounter: null,
    },
    ...(state.twoCameras
      ? [
          {
            id: "cam-2",
            registered_name: "CAM-ICU-CEIL",
            user_friendly_name: "Ceiling camera",
            status: "active",
            availability_status: "available",
            care_type: "camera",
            care_metadata: {
              type: "ONVIF",
              endpoint_address: "192.168.1.65",
              stream_id: "cam-icu-ceil",
              gateway,
            },
            current_location: LOCATION_ID,
            current_encounter: null,
          },
        ]
      : []),
  ];
}

const listResponse = <T>(results: T[]) => ({ count: results.length, results });

function publicDevice(device: ReturnType<typeof devices>[number]) {
  const { current_location: _l, current_encounter: _e, ...rest } = device;
  return rest;
}

// ─── Vitals simulator ───────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");
const gatewayTime = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
  `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

const drift = (value: number, target: number, step: number) =>
  value + (target - value) * 0.08 + (Math.random() - 0.5) * step;

const interpret = (value: number, low: number, high: number): Interpretation =>
  value < low ? "low" : value > high ? "high" : "normal";

const sim = {
  hr: 84,
  spo2: 97,
  rr: 18,
  t1: 37.1,
  t2: 36.8,
  bp: { sys: 126, dia: 78, at: new Date(Date.now() - 12 * 60_000) },
  /** Cycle phase (0–1) per wave, advanced sample by sample so a drifting
   *  rate bends the rhythm smoothly instead of jumping. */
  phase: { ecg: 0, pleth: 0.85, resp: 0 },
};

/** One heartbeat, P-QRS-T, over a cycle phase p in [0, 1). */
function ecgAt(p: number) {
  const g = (c: number, w: number, a: number) =>
    a * Math.exp(-(((p - c) / w) ** 2));
  return (
    g(0.12, 0.035, 0.12) +
    g(0.27, 0.012, -0.18) +
    g(0.3, 0.012, 1) +
    g(0.33, 0.014, -0.32) +
    g(0.58, 0.06, 0.24)
  );
}

/** One pulse: quick upstroke, decay and a dicrotic notch. */
function plethAt(p: number) {
  const rise = p < 0.18 ? Math.sin(((p / 0.18) * Math.PI) / 2) : 0;
  const fall = p >= 0.18 ? Math.exp(-(p - 0.18) * 4.2) : 0;
  const notch = 0.12 * Math.exp(-(((p - 0.42) / 0.05) ** 2));
  return rise + fall + notch;
}

const respAt = (p: number) => Math.sin(p * Math.PI * 2);

function samples(
  wave: keyof typeof sim.phase,
  rate: number,
  cyclesPerMinute: number,
  fn: (phase: number) => number,
  scale: (v: number) => number,
) {
  const count = Math.round((rate * TICK_MS) / 1000);
  const step = cyclesPerMinute / 60 / rate;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    sim.phase[wave] = (sim.phase[wave] + step) % 1;
    out.push(Math.round(scale(fn(sim.phase[wave]))));
  }
  return out.join(" ");
}

function base(id: Observation["observation_id"]): Observation {
  return {
    observation_id: id,
    device_id: MONITOR_ADDRESS,
    "date-time": gatewayTime(),
    "patient-id": "MRN-0042",
    "patient-name": null,
    status: "final",
    value: null,
    unit: null,
    interpretation: null,
    "low-limit": null,
    "high-limit": null,
    systolic: null,
    diastolic: null,
    map: null,
    "wave-name": null,
    resolution: null,
    "sampling rate": null,
    "data-baseline": null,
    "data-low-limit": null,
    "data-high-limit": null,
    data: null,
  };
}

function numeric(
  id: Observation["observation_id"],
  value: number | null,
  unit: string,
  low: number,
  high: number,
  status: Observation["status"] = "final",
): Observation {
  return {
    ...base(id),
    status,
    value,
    unit,
    interpretation: value === null ? "NA" : interpret(value, low, high),
    "low-limit": low,
    "high-limit": high,
  };
}

function bloodPressure(): Observation {
  const { sys, dia, at } = sim.bp;
  const map = Math.round(dia + (sys - dia) / 3);
  const part = (value: number, low: number, high: number) => ({
    value,
    unit: "mmHg",
    interpretation: interpret(value, low, high),
    "low-limit": low,
    "high-limit": high,
  });
  return {
    ...base("blood-pressure"),
    "date-time": gatewayTime(at),
    systolic: part(sys, 90, 160),
    diastolic: part(dia, 50, 90),
    map: part(map, 60, 110),
  };
}

function waveform(
  name: "II" | "Pleth" | "Respiration",
  rate: number,
  data: string,
  baseline: number,
  low: number,
  high: number,
): Observation {
  return {
    ...base("waveform"),
    "wave-name": name,
    resolution: "1uV",
    "sampling rate": `${rate}/sec`,
    "data-baseline": baseline,
    "data-low-limit": low,
    "data-high-limit": high,
    data,
  };
}

function nextMessage(): ObservationMessage {
  if (state.scenario === "monitor_offline") {
    // What the gateway relays when it loses the monitor.
    return [{ ...base("device-connection"), status: "Disconnected" }];
  }
  const target = {
    hr: state.scenario === "tachycardia" ? 134 : 84,
    spo2: state.scenario === "desaturation" ? 86 : 97,
  };
  sim.hr = drift(sim.hr, target.hr, 1.2);
  sim.spo2 = Math.min(100, drift(sim.spo2, target.spo2, 0.4));
  sim.rr = drift(sim.rr, 18, 0.6);
  sim.t1 = drift(sim.t1, 37.1, 0.02);
  sim.t2 = drift(sim.t2, 36.8, 0.02);
  if (Date.now() - sim.bp.at.getTime() > 15 * 60_000) {
    sim.bp = {
      sys: Math.round(118 + Math.random() * 14),
      dia: Math.round(72 + Math.random() * 10),
      at: new Date(),
    };
  }

  const leadsOff = state.scenario === "leads_off";
  const hr = Math.round(sim.hr);
  const message: ObservationMessage = [
    numeric(
      "heart-rate",
      leadsOff ? null : hr,
      "bpm",
      50,
      120,
      leadsOff ? "Message-Leads Off" : "final",
    ),
    numeric("pulse-rate", hr - 2, "bpm", 50, 120),
    numeric("SpO2", Math.round(sim.spo2), "%", 90, 100),
    numeric("respiratory-rate", Math.round(sim.rr), "/min", 8, 30),
    numeric("body-temperature1", Number(sim.t1.toFixed(1)), "deg C", 36, 38),
    numeric("body-temperature2", Number(sim.t2.toFixed(1)), "deg C", 36, 38),
    waveform(
      "II",
      250,
      samples(
        "ecg",
        250,
        sim.hr,
        (phase) => (leadsOff ? 0 : ecgAt(phase)),
        (v) => 2048 + v * 600,
      ),
      2048,
      1448,
      2848,
    ),
    waveform(
      "Pleth",
      125,
      // Messy: declares 125/sec but really samples at 118.
      samples(
        "pleth",
        state.messyWaves ? 118 : 125,
        sim.hr,
        plethAt,
        (v) => 20 + v * 200,
      ),
      0,
      0,
      255,
    ),
    waveform(
      "Respiration",
      50,
      samples("resp", 50, sim.rr, respAt, (v) => 128 + v * 90),
      128,
      0,
      255,
    ),
    // The gateway resends the last blood pressure with every message.
    bloodPressure(),
  ];
  return message;
}

// ─── Servers ────────────────────────────────────────────────────────────────

const sockets = new Set<WebSocket>();

const broadcast = (message: ObservationMessage) => {
  const payload = JSON.stringify(message);
  for (const socket of sockets) socket.send(payload);
};

let tick = 0;
let heldResp: Observation[] = [];

setInterval(() => {
  if (sockets.size === 0 || state.scenario === "silent") return;
  const message = nextMessage();
  if (!state.messyWaves) return broadcast(message);

  // Each wave in its own message, late by a random amount; respiration
  // batched into one-second chunks.
  tick += 1;
  const wave = (name: string) => message.filter((o) => o["wave-name"] === name);
  const rest = message.filter((o) => o.observation_id !== "waveform");
  const later = (ms: number, part: ObservationMessage) =>
    part.length && setTimeout(() => broadcast(part), ms);
  later(Math.random() * 250, [...rest, ...wave("II")]);
  later(Math.random() * 400, wave("Pleth"));
  heldResp.push(...wave("Respiration"));
  if (tick % 2 === 0) {
    const merged = {
      ...heldResp[0],
      data: heldResp.map((o) => o.data).join(" "),
    };
    heldResp = [];
    later(150 + Math.random() * 300, [merged]);
  }
}, TICK_MS);

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        resolve({});
      }
    });
  });
}

const isCamera = (id: string) =>
  devices().some((d) => d.id === id && d.care_type === "camera");

async function handleCamera(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  parts: string[],
  query: URLSearchParams,
) {
  // /api/camera_device/actions/:camera/:action/
  if (parts[2] === "actions") {
    const [, , , cameraId, action] = parts;
    if (!isCamera(cameraId)) return send(res, 404, { detail: "Not found" });
    if (state.camera === "forbidden") {
      return send(res, 403, {
        detail: "You do not have permission to view video stream",
      });
    }
    if (state.camera === "offline") {
      return send(res, 502, { detail: "Camera did not respond" });
    }
    if (action === "stream_token")
      return send(res, 200, { token: "mock-token" });
    if (action === "get_status") return send(res, 200, cameraStatus());
    if (action === "relative_move" || action === "absolute_move") {
      const body = (await readJson(req)) as unknown as PTZ;
      (action === "relative_move" ? relativeMove : absoluteMove)(body);
      return send(res, 200, {});
    }
    return send(res, 404, { detail: "Not found" });
  }

  // /api/camera_device/:camera/position_presets/[:preset/[set_default/]]
  if (parts[3] === "position_presets") {
    const [, , cameraId, , presetId, extra] = parts;
    if (!isCamera(cameraId)) return send(res, 404, { detail: "Not found" });
    if (req.method === "GET" && !presetId) {
      const location = query.get("location");
      const results = camera.presets
        .filter((p) => !location || p.location.id === location)
        .sort((a, b) => a.sort_index - b.sort_index);
      return send(res, 200, listResponse(results));
    }
    if (req.method === "POST" && !presetId) {
      const body = await readJson(req);
      const preset = {
        id: crypto.randomUUID(),
        name: String(body.name ?? "Preset"),
        ptz: body.ptz as PTZ,
        sort_index: camera.presets.length,
        is_default: false,
        location: (locationJson(String(body.location)) ?? LOCATION) as {
          id: string;
          name: string;
        },
      };
      camera.presets.push(preset);
      return send(res, 200, preset);
    }
    const preset = camera.presets.find((p) => p.id === presetId);
    if (!preset) return send(res, 404, { detail: "Not found" });
    if (req.method === "DELETE") {
      camera.presets = camera.presets.filter((p) => p.id !== preset.id);
      res.writeHead(204).end();
      return;
    }
    if (req.method === "PUT") {
      const body = await readJson(req);
      if (typeof body.name === "string") preset.name = body.name;
      if (body.ptz) preset.ptz = body.ptz as PTZ;
      if (typeof body.sort_index === "number") {
        preset.sort_index = body.sort_index;
      }
      return send(res, 200, preset);
    }
    if (req.method === "POST" && extra === "set_default") {
      for (const p of camera.presets) p.is_default = p.id === preset.id;
      return send(res, 200, preset);
    }
  }

  return send(res, 404, { detail: "Not found" });
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS",
  );
  if (req.method === "OPTIONS") return void res.writeHead(204).end();

  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  const parts = url.pathname.split("/").filter(Boolean);
  const query = url.searchParams;

  // /api/v1/facility/:facility/device/
  if (
    req.method === "GET" &&
    parts.length === 5 &&
    parts[2] === "facility" &&
    parts[4] === "device"
  ) {
    const results = devices().filter(
      (d) =>
        (!query.get("care_type") || d.care_type === query.get("care_type")) &&
        (!query.get("current_encounter") ||
          d.current_encounter === query.get("current_encounter")) &&
        (!query.get("current_location") ||
          d.current_location === query.get("current_location")),
    );
    return send(res, 200, listResponse(results.map(publicDevice)));
  }

  // The mock is also the gateway: /health/status
  if (req.method === "GET" && url.pathname === "/health/status") {
    if (state.gateway === "down") return send(res, 503, { detail: "down" });
    return send(res, 200, { server: true, database: state.gateway === "ok" });
  }

  // /api/v1/facility/:facility/location/[:id/]
  if (
    req.method === "GET" &&
    parts[2] === "facility" &&
    parts[4] === "location"
  ) {
    if (parts[5]) {
      const location = locationJson(parts[5]);
      return send(
        res,
        location ? 200 : 404,
        location ?? { detail: "Not found" },
      );
    }
    return send(res, 200, listLocations(query));
  }

  // /api/v1/facility/:facility/device/:id/ (detail, as CARE's DeviceDetail)
  if (
    req.method === "GET" &&
    parts.length === 6 &&
    parts[2] === "facility" &&
    parts[4] === "device"
  ) {
    const device = devices().find((d) => d.id === parts[5]);
    if (!device) return send(res, 404, { detail: "Not found" });
    return send(res, 200, {
      ...device,
      current_location: device.current_location
        ? locationJson(device.current_location)
        : null,
      current_encounter: device.current_encounter
        ? { id: device.current_encounter }
        : null,
    });
  }

  // /api/v1/facility/:facility/device/:id/associate_encounter/
  if (req.method === "POST" && parts[6] === "associate_encounter") {
    void readJson(req).then(({ encounter }) => {
      if (parts[5] === "mon-1")
        state.monitorLinked = encounter === ENCOUNTER_ID;
      const device = devices().find((d) => d.id === parts[5]);
      send(res, device ? 200 : 404, device ?? { detail: "Not found" });
    });
    return;
  }

  // Without the TeleICU backend plugin, CARE has no such routes at all.
  if (parts[1] === "camera_device" && state.camera === "no_backend") {
    return send(res, 404, { detail: "Not found" });
  }

  // /api/camera_device/preset_encounter_cameras/:encounter/
  if (req.method === "GET" && parts[2] === "preset_encounter_cameras") {
    const cameras =
      parts[3] === ENCOUNTER_ID
        ? devices().filter((d) => d.care_type === "camera")
        : [];
    return send(res, 200, listResponse(cameras.map(publicDevice)));
  }

  if (parts[0] === "api" && parts[1] === "camera_device") {
    void handleCamera(req, res, parts, query);
    return;
  }

  if (parts[0] === "__mock") {
    if (req.method === "POST" && parts[1] === "scenario") {
      const name = parts[2];
      if (name === "disconnect") {
        for (const socket of sockets) socket.close(1012, "mock disconnect");
      } else if (name === "unlink" || name === "link") {
        state.monitorLinked = name === "link";
      } else if (name === "no_gateway" || name === "gateway") {
        state.monitorHasGateway = name === "gateway";
      } else if (name.startsWith("camera_")) {
        if (name === "camera_drop") dropViewers();
        else state.camera = name.slice("camera_".length) as typeof state.camera;
        if (state.camera === "offline") dropViewers();
      } else if (name.startsWith("gateway_")) {
        state.gateway = name.slice("gateway_".length) as typeof state.gateway;
      } else if (name === "one_camera" || name === "two_cameras") {
        state.twoCameras = name === "two_cameras";
      } else if (name === "one_monitor" || name === "two_monitors") {
        state.twoMonitors = name === "two_monitors";
      } else if (name === "messy_waves" || name === "clean_waves") {
        state.messyWaves = name === "messy_waves";
      } else {
        state.scenario = name as Scenario;
      }
    }
    return send(res, 200, {
      ...state,
      clients: sockets.size,
      viewers: viewerCount(),
      position: camera.position,
    });
  }

  send(res, 404, { detail: "Not found" });
});

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const path = req.url ?? "";
  const monitor = path.match(/^\/observations\/([^/?]+)/);
  const address = monitor && decodeURIComponent(monitor[1]);
  if (
    address === MONITOR_ADDRESS ||
    (state.twoMonitors && address === SPARE_MONITOR_ADDRESS)
  ) {
    wss.handleUpgrade(req, socket, head, (ws) => {
      sockets.add(ws);
      ws.on("close", () => sockets.delete(ws));
    });
    return;
  }
  if (/^\/stream\/[^/]+\/channel\/0\/mse/.test(path)) {
    if (state.camera !== "ok") {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => addViewer(ws));
    return;
  }
  socket.destroy();
});

server.listen(PORT, HOST, () => {
  const ws = PUBLIC_URL.protocol === "https:" ? "wss:" : "ws:";
  console.log(`TeleICU mock: ${PUBLIC_URL.origin}`);
  console.log(
    `  monitor socket  ${ws}//${PUBLIC_URL.host}/observations/${MONITOR_ADDRESS}`,
  );
  console.log(
    `  camera stream   ${ws}//${PUBLIC_URL.host}/stream/<id>/channel/0/mse`,
  );
  console.log(`  scenarios       POST /__mock/scenario/<name>`);
});
