import assert from "node:assert/strict";
import { test } from "node:test";

import { heartRate, observation } from "@/features/monitor/test-fixtures";
import {
  applyMessage,
  displayUnit,
  flagOf,
  parseGatewayTime,
  technicalAlarm,
} from "@/features/monitor/vitals";

test("gateway time is read as local wall-clock time", () => {
  const time = parseGatewayTime("2026-12-03 14:02:51");
  assert.equal(time, new Date(2026, 11, 3, 14, 2, 51).getTime());
  assert.equal(parseGatewayTime(null), null);
  assert.equal(parseGatewayTime("yesterday"), null);
});

test("flags follow the monitor's interpretation, then its limits", () => {
  assert.equal(flagOf(130, 50, 120, "normal"), "high");
  assert.equal(flagOf(40, 50, 120, null), "low");
  assert.equal(flagOf(88, 50, 120, "normal"), null);
  assert.equal(flagOf(88, 50, 120, "high"), "high");
  assert.equal(flagOf(null, 50, 120, "high"), null);
});

test("technical alarms and units read the way clinicians write them", () => {
  assert.equal(technicalAlarm("Message-Leads Off"), "Leads Off");
  assert.equal(technicalAlarm("final"), null);
  assert.equal(technicalAlarm(null), null);
  assert.equal(displayUnit("deg C"), "°C");
  assert.equal(displayUnit("bpm"), "bpm");
});

test("a message updates scalar vitals and blood pressure", () => {
  const { vitals, monitorOnline } = applyMessage({}, [
    heartRate(132, { interpretation: "high" }),
    observation({
      observation_id: "body-temperature1",
      value: 37.1,
      unit: "deg C",
    }),
    observation({
      observation_id: "blood-pressure",
      "date-time": "2026-12-03 13:50:00",
      systolic: {
        value: 126,
        unit: "mmHg",
        interpretation: "normal",
        "low-limit": 90,
        "high-limit": 160,
      },
      diastolic: {
        value: 78,
        unit: "mmHg",
        interpretation: "normal",
        "low-limit": 50,
        "high-limit": 90,
      },
      map: null,
    }),
  ]);
  assert.equal(monitorOnline, true);
  assert.equal(vitals.hr?.value, 132);
  assert.equal(vitals.hr?.flag, "high");
  assert.equal(vitals.t1?.unit, "°C");
  assert.equal(vitals.nibp?.systolic.value, 126);
  assert.equal(vitals.nibp?.mean.value, null);
  assert.equal(
    vitals.nibp?.measuredAt,
    new Date(2026, 11, 3, 13, 50, 0).getTime(),
  );
});

test("leads off keeps the alarm and clears the value", () => {
  const { vitals } = applyMessage({}, [
    heartRate(null, { status: "Message-Leads Off", interpretation: "NA" }),
  ]);
  assert.equal(vitals.hr?.value, null);
  assert.equal(vitals.hr?.alarm, "Leads Off");
  assert.equal(vitals.hr?.flag, null);
});

test("unchanged readings keep their identity across messages", () => {
  const first = applyMessage({}, [heartRate(88)]).vitals;
  const second = applyMessage(first, [
    heartRate(88, { "date-time": "2026-12-03 14:02:52" }),
  ]).vitals;
  assert.equal(second.hr, first.hr);
  const third = applyMessage(second, [heartRate(89)]).vitals;
  assert.notEqual(third.hr, first.hr);
});

test("a disconnected status marks the monitor offline", () => {
  const { monitorOnline } = applyMessage({}, [
    observation({
      observation_id: "device-connection",
      status: "Disconnected",
    }),
  ]);
  assert.equal(monitorOnline, false);
});

test("waveforms are passed through, not stored as vitals", () => {
  const { vitals, waveforms } = applyMessage({}, [
    observation({ observation_id: "waveform", "wave-name": "II", data: "1 2" }),
  ]);
  assert.deepEqual(vitals, {});
  assert.equal(waveforms.length, 1);
});
