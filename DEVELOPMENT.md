# Developing care_teleicu_devices_fe

This guide is for developers. For what the plugin does in CARE, see
[README.md](README.md).

## CARE compatibility

| Branch     | CARE versions | Served from                                             |
| ---------- | ------------- | ------------------------------------------------------- |
| `care-3.1` | 3.1 and later | `https://care-3-1-653r.care-teleicu-devices.pages.dev/` |
| `care-3.0` | 3.0           | `https://care-3-0.care-teleicu-devices.pages.dev/`      |

This plugin follows CARE's
[compatibility-branch model](https://openhealthcarenetwork.atlassian.net/wiki/spaces/CareEngineering/pages/19038441/Care+Versioning#Care-Plugin-Versioning).
A `care-X.Y` branch names the lowest CARE version it supports, and stays
current until a CARE release changes the plugin interface and a new
`care-X.Z` branch starts. Deploy the newest branch that does not exceed your
CARE version. There is no `main` or `develop`.

`care-3.1` needs care_fe 3.1 or later (encounter workspaces, TanStack Router,
CareUI). Widget titles and descriptions in the workspace editor need
care_fe with ohcnetwork/care_fe#17547; older 3.1 builds show the widget type
instead.

The backend plug, [care_teleicu_devices](https://github.com/10bedicu/care_teleicu_devices),
uses the same branch names. Install the matching branch on the CARE backend.

## Releases and the app store

- **`care.json`** at the repo root is what the CARE app store reads, from
  the newest `care-X.Y` branch. Its `frontend.url` points at that branch's
  Cloudflare Pages address. `backend.healthCheck` is the backend plug's JWKS
  endpoint, so CARE refuses an install on a backend without the plug.
- **`README.md`** is the product page CARE shows under Admin → Apps. Write it
  for clinicians and administrators. Every link, image and video in it must
  be an absolute URL, because CARE renders it on its own page without
  rewriting relative links.
- **Media** live in `docs/media/`, see [Media](#media).
- **Cloudflare Pages** (project `care-teleicu-devices`) builds every pushed
  branch. Each branch keeps its alias for good, even after its deployments
  are deleted; `care-3.1` is `care-3-1-653r` because an earlier `care_3_1`
  branch took `care-3-1`.
- **GitHub Pages** still serves the 3.0 build, deployed only from `care-3.0`
  (`.github/workflows/deploy.yml`).

## Local development

Node 22.9 or later, and `portless` for named `https://*.localhost` URLs (as
the other CARE plugins use).

```bash
npm install
```

### Playground

Runs the widgets outside CARE against a mock CARE API and gateway, with
buttons to switch scenarios (tachycardia, leads off, signal loss, monitor
offline, unlinked, no gateway, two monitors, messy waves, camera without a
backend).

```bash
npm run mock
```

```bash
npm run playground
```

Open https://teleicu-playground.localhost. The mock is
https://teleicu-mock.localhost, which also serves the monitor's WebSocket the
way a gateway does.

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
- **`REACT_ENABLED_APPS` in care_fe:** use the plain-HTTP port instead, for
  example `ohcnetwork/care_teleicu_devices_fe@localhost:4589/assets/remoteEntry.js`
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

```bash
npm run build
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
  widget renders inside `PluginRoot`, which carries that class. Popups
  portal into a body-level `div.teleicu[data-teleicu-portal]`
  (`src/components/portal.ts`) so the scoped styles still reach them.
- **UI primitives.** `src/components/ui/` holds verbatim copies of care_fe's
  CareUI components. Don't restyle them; refresh them from care_fe.
- **Widget chrome.** CARE draws no frame around plugin widgets.
  `WidgetPanel` reproduces core's clinical panel (title, collapse).
- **Config.** Each widget's settings are one zod schema
  (`src/widgets/*/config.ts`), turned into the JSON Schema the workspace
  editor renders and used to parse saved config at render time.
- **Titles.** `src/widgets/titles.ts` names each widget in the workspace
  editor. CARE passes them through `t()`, so plain English must not contain
  `:`.
- **Translations.** Bundled from `public/locale/` and added to CARE's i18next
  under the `teleicu` namespace.

```
src/
  manifest.ts            what CARE loads
  widgets/               workspace widgets and their config schemas
  devices/               device form sections and device page cards
  features/              devices, camera, monitor, locations: API, types, logic
  components/            plugin building blocks (panel, states, root)
  components/ui/         vendored CareUI primitives
  lib/                   request client, i18n, runtime, storage
  shims/                 ESM use-sync-external-store for shared React
playground/              dev harness (not shipped)
scripts/                 mock server, CSS scoping, locale sorting
docs/media/              README screenshots and videos
```

## Workspace widgets

The manifest registers three `encounterWidgets`. Their types are
`<plug config slug>.<name>`: `camera`, `bedside_monitor` and
`bedside_waveforms`. All three set `requiresActiveEncounter`, so they hide on
closed encounters.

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
  The waveforms widget follows the same choice (`usePersistentState`, shared
  across components through `useSyncExternalStore`).

No settings.

### Bedside waveforms (`bedside_waveforms`)

Live waveforms from the same monitor: ECG (lead II when the monitor sends
it), pleth and respiration swept over dark ECG paper at 25 mm/s, each lane
with its current value.

- Shares the readings widget's connection when both are on the page: one
  socket per monitor, however many widgets show it.
- Drawing stops while collapsed, off screen or in a background tab.
- The same monitor discovery, linking and setup notices as the readings
  widget, so it works on its own too.

| Setting    | Default | What it does                                                        |
| ---------- | ------- | ------------------------------------------------------------------- |
| `channels` | all     | Which of ECG, Pleth and Respiration to draw. None ticked means all. |

#### The waveform engine (`src/features/monitor/waveform/`)

- **One clock for every lane** (`renderer.ts`). A sample's x comes from its
  time: `x = ((time − held) × pxPerSecond) mod width`. The same moment sits
  at the same x in every lane, so no trace drifts ahead of another. The
  cursor holds while no lane has data, and each fresh sweep (start, a stall
  over 2 s, a resize, a change of lanes) starts at the left edge.
- **Playout** (`playout.ts`) gives every sample a time: a chunk ends at its
  arrival. It continues the timeline across chunks, corrects drift by
  stretching up to ±12% (0.25/s), and re-anchors when the drift exceeds its
  tolerance. Playback runs behind live by
  `clamp(cadence + max(0.5, cadence / 4), 0.5, 8)` seconds, where cadence is
  the larger of the chunk length and the arrival interval. A lane with no
  data shows a gap rather than holding the others back or inventing
  samples.
- **Merging** (`channel.ts`, `mergeChunks`). The gateway sends about 4 s per
  message as one-second observations, roughly every 4.1 s. They are joined
  per wave before playout, so one second doesn't overwrite the next.

## Device types

Each device type adds a section to CARE's add/edit device form
(`configureForm`) and cards to the device page (`showPageCard`).

| Device  | Form section                                                    | Device page                                                                                                                                     |
| ------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Gateway | Address, secure connection (HTTPS/WSS), a live connection test  | Health from this browser (server, database, round-trip time with a monitor mode and sparkline) and the cameras and monitors that use it         |
| Monitor | Type, gateway, monitor address                                  | Live vitals and waveforms, and whether it's linked to an encounter                                                                              |
| Camera  | Gateway, camera address, ONVIF username and password, stream ID | The live feed with full controls beside its presets, grouped by bed, and Save view with CARE's bed picker (`src/devices/camera/bed-picker.tsx`) |

Forms emit only each type's write-spec fields, with the gateway as an id
(the read spec expands it to an object).

## Media

README screenshots and videos live in `docs/media/` and are linked from the
README by their `raw.githubusercontent.com` URL on `care-3.1`.

| File                                | What it shows                                             |
| ----------------------------------- | --------------------------------------------------------- |
| `encounter-workspace.mp4` / `.webp` | The three widgets live in an encounter workspace          |
| `bed-camera.mp4` / `.webp`          | Hover controls, a pan, and switching between saved views  |
| `camera-presets.mp4` / `.webp`      | The camera device page: presets by bed, Save view, picker |
| `monitor-device-page.webp`          | A monitor's device page                                   |
| `workspace-editor.webp`             | The workspace editor's Add a section, filtered to "bed"   |

### Recording

The media were recorded against a CARE 3.1 test instance with Playwright
driving Google Chrome (`channel: "chrome"`, because Playwright's own
Chromium can't decode the camera's H.264). Each recording is a CDP
screencast (`Page.startScreencast`, JPEG frames with timestamps) at 2×
device pixel ratio with `--force-device-scale-factor=2`, turned into a
constant 30 fps master with ffmpeg's concat demuxer, then cropped to the
widgets. A small overlay draws the mouse pointer, which headless screencasts
don't show.

- Use made-up patients only. Leave out the patient header, and check every
  frame for names, identifiers, gateway addresses and camera IPs.
- Leave the camera where you found it: end camera demos on the bed's
  default view.
- Cancel out of forms; don't save presets or workspace changes for a
  recording.

### Encoding

Videos are H.264 (High profile) MP4 with no audio, `yuv420p`, and the
`moov` atom at the front so they start before they finish downloading:

```bash
ffmpeg -i master.mp4 -an -vf "fps=30,scale=1600:-2:flags=lanczos" \
  -c:v libx264 -preset veryslow -crf 30 \
  -pix_fmt yuv420p -movflags +faststart docs/media/name.mp4
```

CRF 30 for mostly still content, 32 for clips where the camera pans. AV1
(SVT-AV1) was about 45% smaller at the same quality, but Safari plays AV1
only on Apple hardware with an AV1 decoder (M3, A17 Pro and later), so the
videos stay H.264. raw.githubusercontent.com serves MP4 as
`application/octet-stream`; Chrome, Safari and Firefox play it anyway.

Stills and posters are WebP: lossy (`cwebp -q 86 -m 6`) for frames with
camera video, lossless (`cwebp -lossless -z 9`) for plain UI.

### Embedding

CARE renders the README with markdown-it (HTML on) and DOMPurify, which
keeps `<video>`. GitHub keeps `<video>` too, but its content security
policy blocks video from raw.githubusercontent.com, and it strips `style`,
`poster`, `autoplay` and `loop`. One line per video serves both:

<!-- prettier-ignore -->
```html
<video src="…/name.mp4" poster="…/name.webp" width="0" height="0" style="width:100%;height:auto;border-radius:0.75rem" autoplay loop muted playsinline controls aria-label="…"></video><img src="…/name.webp" alt="…" style="display:none">
```

- **In CARE**, `style` overrides `width="0"`, so the video plays full width
  and the still is hidden. CARE still finds the `<img>`: README images make
  up the app's Preview strip, and the first one is the artwork on its app
  card.
- **On GitHub**, `style` is stripped, so the video collapses to 0×0 and the
  still shows instead.

Keep the `<video>` and `<img>` on one line; with `breaks: true` a newline
between them becomes a `<br>`.

## License

[MIT](LICENSE)
