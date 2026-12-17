# CARE TeleICU Devices

Look in on an ICU bed from wherever you are in CARE. CARE TeleICU Devices brings the bed's camera, the bedside monitor's vitals and its live waveforms into the patient's encounter, next to the rest of the record. Administrators set up the TeleICU gateway, cameras and monitors from CARE's own device pages.

<video src="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/encounter-workspace.mp4" poster="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/encounter-workspace.webp" width="0" height="0" style="width:100%;height:auto;border-radius:0.75rem" autoplay loop muted playsinline controls aria-label="An encounter workspace with the live bed camera, the bedside monitor's vitals and the live waveforms"></video><img src="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/encounter-workspace.webp" alt="An encounter workspace with the live bed camera, the bedside monitor's vitals and the live waveforms" style="display:none">

## What you can do

- **Watch the bed live.** The camera that covers the patient's bed streams straight into the encounter, with how long the feed has been up and how good the connection is.
- **Point the camera.** Pan, tilt and zoom, or jump to a saved view of the bed, such as the patient's face or the chart.
- **Read the monitor at a glance.** Heart rate, SpO₂, blood pressure, respiration and temperature update as the monitor measures them. Values outside the monitor's alarm limits turn amber and say **High** or **Low**.
- **Follow the waveforms.** ECG, pleth and respiration sweep across dark ECG paper at 25 mm/s, as they do on the monitor itself.
- **Tell a device problem from a patient problem.** A loose lead, a lost connection or old readings are each shown for what they are, never as a number you might trust.

## The bed camera

<video src="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/bed-camera.mp4" poster="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/bed-camera.webp" width="0" height="0" style="width:100%;height:auto;border-radius:0.75rem" autoplay loop muted playsinline controls aria-label="Moving the bed camera and switching between saved views of the bed"></video><img src="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/bed-camera.webp" alt="The bed camera with its controls and the menu of saved views for the bed" style="display:none">

- **The picture comes first.** The video fills the section. Move the pointer over it, or tab to it, and the pan and tilt pad, zoom, movement step and saved views appear.
- **Saved views of the bed.** Pick a view from the menu to turn the camera there. If you move the camera off a view, the menu says **moved** and lets you update that view or save the new position as another one.
- **Keyboard shortcuts.** Click the video first. Then the arrow keys pan and tilt, **+** and **−** zoom, **1**–**9** go to a saved view, **0** goes back to the selected view, **S** changes the movement step, **F** goes full screen and **R** reconnects.
- **More than one camera.** When several cameras have a view of the bed, switch between them from the camera's name at the top.
- **Your name on the picture.** Your username is shown faintly over the video.
- **No blank screen on a dropped connection.** The last picture stays on screen, dimmed and with its time, while the camera reconnects on its own.
- Only people who can edit the encounter get the camera controls. Everyone else sees the picture.

## The bedside monitor and waveforms

Two sections that work together or on their own: **Bedside monitor** shows the numbers, **Bedside waveforms** shows the traces. They share one connection to the monitor.

- **Alarm limits, in place.** A value outside the monitor's limits turns amber and says **High** or **Low**, the same way CARE's own vitals table does.
- **Technical alarms instead of numbers.** "Leads off" or "Probe off" from the monitor replaces the value it affects.
- **Old readings look old.** If readings stop for 10 seconds, the values dim and say how old they are. The connection retries by itself; **Retry now** skips the wait.
- **Link the bed's monitor in one tap.** If the monitor at the patient's bed isn't linked to this encounter yet, the section offers **Link to this encounter**. The link ends on its own when the bed gets a new patient.
- **Several monitors on one encounter.** Choose between them in the section; the waveforms follow the same choice.

## Saved views for every bed

<video src="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/camera-presets.mp4" poster="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/camera-presets.webp" width="0" height="0" style="width:100%;height:auto;border-radius:0.75rem" autoplay loop muted playsinline controls aria-label="A camera's device page: pointing the camera at saved views and saving a new view for a bed"></video><img src="https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/camera-presets.webp" alt="A camera's device page with the live feed beside its saved views, grouped by bed" style="display:none">

A camera's device page shows its live feed beside all of its saved views, grouped by bed.

- **Click a view** to point the camera there.
- **Look after the views** from each one's menu: update it to where the camera points now, make it the bed's default, rename it, move it up or down, or delete it.
- **Save the current view for any bed.** Choose the bed with CARE's bed picker, by searching the facility or by walking down from the camera's room. Each bed shows whether it's occupied and how many views it already has, and common names such as "Patient's face" are a click away.
- The bed's default view is where the camera turns when someone opens the patient's encounter.

## Setting up the devices

Each kind of device adds its own section to CARE's device form and its own card to the device page.

- **TeleICU gateway.** Enter the gateway's address and whether it uses a secure connection, and test the connection before you save. Its page checks the gateway's health from your browser (server, database and round-trip time, with a live monitor mode) and lists the cameras and monitors that stream through it.
- **Camera.** For ONVIF pan, tilt and zoom cameras. Choose the gateway, then enter the camera's address, its ONVIF username and password and its stream ID. Its page shows the live feed with full controls and the saved views.
- **Vitals monitor.** For HL7 bedside monitors. Choose the gateway and enter the monitor's address. Its page shows live vitals and waveforms, and whether the monitor is linked to an encounter.

![A vitals monitor's device page with live readings and waveforms](https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/monitor-device-page.webp)

## Adding the sections to a workspace

In the workspace editor, **Add a section** lists **Bed camera**, **Bedside monitor** and **Bedside waveforms** under **From apps**.

![The workspace editor's Add a section dialog, listing Bed camera, Bedside monitor and Bedside waveforms](https://raw.githubusercontent.com/10bedicu/care_teleicu_devices_fe/care-3.1/docs/media/workspace-editor.webp)

Two of them have settings:

| Section           | Setting                         | What it does                                                                                   |
| ----------------- | ------------------------------- | ---------------------------------------------------------------------------------------------- |
| Bed camera        | Hide camera controls            | Makes the camera view only, for everyone.                                                      |
| Bed camera        | Leave the camera where it is    | Stops the camera turning to the bed's default view when the section opens.                     |
| Bed camera        | Keep streaming when not visible | Keeps the video going while the section is off screen or the browser tab is in the background. |
| Bed camera        | Aspect ratio                    | Widescreen or standard (4 by 3).                                                               |
| Bedside waveforms | Channels                        | Which of ECG, pleth and respiration to draw. With none ticked, all three are drawn.            |

## Good to know

- The sections show only on active encounters. They hide once the encounter is closed.
- To spare the gateway's bandwidth, the video and waveforms pause while the section is off screen or the browser tab is in the background.
- When a monitor is linked to an encounter, the TeleICU gateway can also save its readings to the patient's record. They then appear in CARE's own vitals.
- If CARE is opened over a secure (https) address, the gateway needs a secure connection too, because browsers block insecure video and vitals on secure pages. The sections say so, with a link to the device's settings.

## Getting started

CARE TeleICU Devices needs CARE 3.1 or later, and the [care_teleicu_devices](https://github.com/10bedicu/care_teleicu_devices) plug on your CARE server. CARE checks for the server plug before it installs this app.

1. A CARE administrator installs **CARE TeleICU Devices** from the Apps page.
2. Under the facility's **Settings → Devices**, add the TeleICU gateway, then each camera and monitor, and place each one at its bed or room.
3. On each camera's page, save a view for every bed it covers.
4. Under **Settings → Workspaces**, add **Bed camera**, **Bedside monitor** and **Bedside waveforms** to the workspace your ICU team uses.
5. In each patient's encounter, choose **Link to this encounter** in the Bedside monitor section to link the monitor at their bed.

---

For developers: [DEVELOPMENT.md](https://github.com/10bedicu/care_teleicu_devices_fe/blob/care-3.1/DEVELOPMENT.md) covers compatibility, setup, building, how the plugin fits into CARE and how the media on this page are made. Licensed under MIT.
