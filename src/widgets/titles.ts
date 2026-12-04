/**
 * How each widget is named in CARE's workspace editor: the section picker,
 * layout preview and settings sheet (care_fe with ohcnetwork/care_fe#17547).
 * Plain English without ":", which CARE's `t()` reads as a namespace
 * separator. The widgets' own default panel titles say the same.
 */
export const WIDGET_TITLES = {
  camera: {
    title: "Bed camera",
    description:
      "Live video of the patient's bed, with camera controls and saved views.",
  },
  bedside_monitor: {
    title: "Bedside monitor",
    description: "Live vitals from the bed's monitor, with alarm limits.",
  },
  bedside_waveforms: {
    title: "Bedside waveforms",
    description:
      "Live ECG, pleth and respiration traces from the bed's monitor.",
  },
} as const;
