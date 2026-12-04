# CARE TeleICU Devices

A CARE plugin for TeleICU hardware: gateways, bedside vitals monitors (HL7)
and PTZ cameras. It adds three encounter workspace widgets and the device
management screens for each device type.

Requires **care_fe 3.1 or later** (encounter workspaces, TanStack Router,
CareUI). Earlier versions are not supported.

> **Rebuilt for care_fe 3.1.** All features are in place and checked against
> the mock gateway, and the plugin loads in a live CARE; real hardware is
> still to be verified.

## Workspace widgets

Add them from the workspace editor's **From apps** group, where they're
listed as Bed camera, Bedside monitor and Bedside waveforms, each with a
one-line description (care_fe with ohcnetwork/care_fe#17547; older
versions show the widget type instead). Their types are
`<plug config slug>.<name>`: `camera`, `bedside_monitor` and
`bedside_waveforms`. All three hide on closed encounters.

### Bed camera (`camera`)

The live feed of the camera that has a saved position preset for the
patient's bed, in a full-bleed tile.

- Always visible: a LIVE / CONNECTING / RECONNECTING / OFFLINE chip, the bed
  and camera (a switcher when several cameras cover the bed), how long the
  feed has been up with a connection-quality indicator, the current preset,
  and the camera ID, resolution and bed. The viewer's username is
  watermarked over the picture.
- On hover or keyboard focus: a pan/tilt pad, zoom, movement step, the
  preset menu (jump to a preset, update the current one to this view, save
  the view as a new preset; "moved" shows when the camera is off its
  preset), reconnect, a shortcut list and full screen. With the feed
  focused: arrows, + and −, 1–9 for presets, 0, S, F and R.
- The player speaks the gateway's MSE-over-WebSocket protocol (Safari's
  ManagedMediaSource included), falls back to HLS where MSE is missing,
  keeps playback within 1.5 s of live, and reconnects with backoff and a
  fresh stream token after drops or stalls, keeping the last frame on
  screen, dimmed and timestamped, meanwhile.
- Separate states for a camera the gateway can't reach, a viewer without
  access to the feed (403), a browser that can't play it, and setup
  problems (no gateway, no stream ID, a plain-http gateway on an HTTPS
  page).
- Read-only viewers, and anyone the backend refuses camera control (403),
  get the picture without movement controls.

| Setting                      | Default    | What it does when on                                                        |
| ---------------------------- | ---------- | --------------------------------------------------------------------------- |
| `hide_controls`              | off        | No pan, tilt, zoom or presets for anyone (read-only users never get them).  |
| `keep_camera_position`       | off        | Don't turn the camera to this bed's default preset when the widget opens.   |
| `keep_streaming_when_hidden` | off        | Keep streaming while off screen or in a background tab (paused by default). |
| `aspect_ratio`               | Widescreen | `16:9` or `4:3`.                                                            |

Every switch is off by default on purpose: CARE's workspace editor doesn't
apply schema defaults and draws an unsaved switch as off, so a switch that
defaulted to on would look wrong there.

### Bedside monitor (`bedside_monitor`)

Live vitals (heart rate, SpO₂, NIBP, respiration, temperature) streamed from
the monitor linked to the encounter, through its TeleICU gateway.

- Values outside the monitor's alarm limits turn amber and say "High" or
  "Low", the same treatment as core's vitals table.
- Technical alarms from the monitor ("Leads off", "Probe off") replace the
  affected value.
- If data stops for 10 seconds, the values dim and the widget says how old
  they are. Dropped connections retry on their own with backoff; "Retry now"
  skips the wait.
- A monitor at the bed that isn't linked to the encounter gets a one-tap
  "Link to this encounter" (hidden from read-only viewers).
- Setup problems (no gateway, no address, a plain `ws://` gateway on an
  HTTPS page) are named, with a link to the device's settings.
- With several monitors on one encounter, a picker chooses between them.
  The waveforms widget follows the same choice.

No settings. Waveforms are a separate widget, so a workspace can show the
readings alone, the traces alone, or both.

### Bedside waveforms (`bedside_waveforms`)

Live waveforms from the same monitor: ECG (lead II when the monitor sends
it), pleth and respiration swept over dark ECG paper at 25 mm/s, each lane
with its current value.

- Shares the readings widget's connection when both are on the page: one
  socket per monitor, however many widgets show it.
- All lanes share one clock and one sweep: a sample's position comes from
  its time, so the same moment sits at the same x in every lane and no
  trace drifts ahead of another. Playback runs a chunk and a half behind
  live, enough to absorb the gateway's send interval and its jitter; a
  lane with no data for a moment shows a gap rather than holding the
  others back or inventing samples.
- Collapsible like any panel, remembered per viewer. Drawing stops while
  collapsed, off screen or in a background tab.
- The same monitor discovery, linking and setup notices as the readings
  widget, so it works on its own too.

| Setting    | Default | What it does                                                        |
| ---------- | ------- | ------------------------------------------------------------------- |
| `channels` | all     | Which of ECG, Pleth and Respiration to draw. None ticked means all. |

## Device setup and pages

Each device type adds a section to CARE's add/edit device form and cards to
the device page.

| Device  | Form section                                                    | Device page                                                                                                                                                                                                                                                                                                                                                                  |
| ------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gateway | Address, secure connection (HTTPS/WSS), a live connection test  | Health from this browser (server, database, round-trip time with a monitor mode and sparkline) and the cameras and monitors that use it                                                                                                                                                                                                                                      |
| Monitor | Type, gateway, monitor address                                  | Live vitals and waveforms, and whether it's linked to an encounter                                                                                                                                                                                                                                                                                                           |
| Camera  | Gateway, camera address, ONVIF username and password, stream ID | The live feed with full controls beside its presets, grouped by bed: click a view to point the camera; its menu updates it to the current view, makes it the bed's default, renames, reorders or deletes it. Save view stores the current position for a bed chosen with CARE's bed picker (search the facility or walk down from the camera's room; occupied beds included) |

Forms emit only each type's write-spec fields, with the gateway as an id
(the read spec expands it to an object).

## Development

Node 22.9 or later, and `portless` for named `https://*.localhost` URLs (as
the other CARE plugins use).

```bash
npm install
```

### Playground

Runs the widgets outside CARE against a mock CARE API and gateway, with
buttons to switch scenarios (tachycardia, leads off, signal loss, monitor
offline, unlinked, no gateway…).

```bash
npm run mock
```

```bash
npm run playground
```

Open https://teleicu-playground.localhost. The mock is
https://teleicu-mock.localhost, which also serves the monitor's WebSocket
the way a gateway does.

### Inside CARE

Build the remote, rebuild on change, and serve it through portless:

```bash
portless
```

That serves `https://care-teleicu-devices.localhost/assets/remoteEntry.js`
(prefixed with the worktree name inside a git worktree; `portless list`
shows it).

- **Admin → Apps** in a running CARE: add the plug with that `https://` URL
  as its `meta.url`. This is how the other plugins load under portless.
- **`REACT_ENABLED_APPS` in care_fe:** use the plain-HTTP port instead,
  e.g. `ohcnetwork/care_teleicu_devices_fe@localhost:4589/assets/remoteEntry.js`
  (the port is in portless's output), and open care_fe on its plain
  `http://localhost:<port>` too. care_fe's `parseCareApp` currently turns
  any `https://` address into `http://https//…` and forces `http` for every
  `*.localhost` host, so an HTTPS URL can't be given there yet.

Without portless, `npm run dev` serves the remote on http://localhost:10120.

### Checks

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

## How it fits into CARE

- **Federation.** `vite build` produces `dist/assets/remoteEntry.js`
  exposing `./manifest` (`src/manifest.ts`). React, react-dom,
  react-i18next, TanStack Query, TanStack Router and sonner come from the
  host; keep `shared` in `vite.config.mts` in step with care_fe's.
- **Styles.** The plugin ships Tailwind utilities but no preflight. Colours,
  radii and fonts resolve to CARE's own CSS variables, so colour-blind
  themes, high contrast and the font-size setting apply unchanged. The build
  scopes every utility under `.teleicu` (`scripts/vite-scope-css.ts`); every
  widget renders inside `PluginRoot`, which carries that class.
- **UI primitives.** `src/components/ui/` holds verbatim copies of care_fe's
  CareUI components. Don't restyle them; refresh them from care_fe.
- **Widget chrome.** CARE draws no frame around plugin widgets.
  `WidgetPanel` reproduces core's clinical panel (title, collapse).
- **Config.** Each widget's settings are one zod schema
  (`src/widgets/*/config.ts`), turned into the JSON Schema the workspace
  editor renders and used to parse saved config at render time.
- **Translations.** Bundled from `public/locale/` and added to CARE's i18next
  under the `teleicu` namespace.

```
src/
  manifest.ts            what CARE loads
  widgets/               workspace widgets and their config schemas
  features/              devices, camera, monitor: API, types, logic
  components/            plugin building blocks (panel, states, root)
  components/ui/         vendored CareUI primitives
  lib/                   request client, i18n, runtime, storage
  shims/                 ESM use-sync-external-store for shared React
playground/              dev harness (not shipped)
scripts/                 mock server, CSS scoping, locale sorting
```

## License

[MIT](LICENSE)
