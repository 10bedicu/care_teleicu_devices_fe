import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import {
  MonitorFeed,
  STALE_AFTER_MS,
  type SocketLike,
  backoffDelay,
} from "@/features/monitor/feed";
import { heartRate, observation } from "@/features/monitor/test-fixtures";

class FakeSocket implements SocketLike {
  onopen: SocketLike["onopen"] = null;
  onmessage: SocketLike["onmessage"] = null;
  onclose: SocketLike["onclose"] = null;
  onerror: SocketLike["onerror"] = null;
  closed = false;

  open() {
    this.onopen?.({});
  }
  send(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop() {
    this.onclose?.({});
  }
  close() {
    this.closed = true;
  }
}

let sockets: FakeSocket[];
let feed: MonitorFeed;
const latest = () => sockets[sockets.length - 1];

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  sockets = [];
  feed = new MonitorFeed("wss://gw/observations/1", {
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
    random: () => 0.5,
  });
});

afterEach(() => {
  feed.stop();
  mock.timers.reset();
});

test("backoff doubles up to 15 s, with jitter around the base", () => {
  assert.equal(
    backoffDelay(0, () => 0.5),
    1000,
  );
  assert.equal(
    backoffDelay(3, () => 0.5),
    8000,
  );
  assert.equal(
    backoffDelay(10, () => 0.5),
    15000,
  );
  assert.equal(
    backoffDelay(0, () => 0),
    800,
  );
});

test("connecting, then live once data arrives", () => {
  feed.start();
  assert.equal(feed.getSnapshot().status, "connecting");
  latest().open();
  latest().send([heartRate(88)]);
  const snapshot = feed.getSnapshot();
  assert.equal(snapshot.status, "live");
  assert.equal(snapshot.hasData, true);
  assert.equal(snapshot.vitals.hr?.value, 88);
});

test("silence turns a live feed stale, and data revives it", () => {
  feed.start();
  latest().open();
  latest().send([heartRate(88)]);
  mock.timers.tick(STALE_AFTER_MS + 1000);
  assert.equal(feed.getSnapshot().status, "stale");
  assert.equal(feed.getSnapshot().vitals.hr?.value, 88);
  latest().send([heartRate(90)]);
  assert.equal(feed.getSnapshot().status, "live");
});

test("an open socket with no data goes stale instead of spinning forever", () => {
  feed.start();
  latest().open();
  mock.timers.tick(STALE_AFTER_MS + 1000);
  assert.equal(feed.getSnapshot().status, "stale");
  assert.equal(feed.getSnapshot().hasData, false);
});

test("a dropped socket reconnects with backoff, keeping last values", () => {
  feed.start();
  latest().open();
  latest().send([heartRate(88)]);
  latest().drop();
  assert.equal(feed.getSnapshot().status, "reconnecting");
  assert.equal(feed.getSnapshot().vitals.hr?.value, 88);
  assert.equal(sockets.length, 1);
  mock.timers.tick(999);
  assert.equal(sockets.length, 1);
  mock.timers.tick(1);
  assert.equal(sockets.length, 2);
  latest().drop();
  mock.timers.tick(1999);
  assert.equal(sockets.length, 2);
  mock.timers.tick(1);
  assert.equal(sockets.length, 3);
});

test("retryNow skips the wait", () => {
  feed.start();
  latest().drop();
  assert.equal(sockets.length, 1);
  feed.retryNow();
  assert.equal(sockets.length, 2);
});

test("the gateway reporting the monitor disconnected means offline", () => {
  feed.start();
  latest().open();
  latest().send([heartRate(88)]);
  latest().send([
    observation({
      observation_id: "device-connection",
      status: "Disconnected",
    }),
  ]);
  assert.equal(feed.getSnapshot().status, "offline");
  latest().send([heartRate(88)]);
  assert.equal(feed.getSnapshot().status, "live");
});

test("stop closes the socket and never reconnects", () => {
  feed.start();
  const socket = latest();
  feed.stop();
  assert.equal(socket.closed, true);
  mock.timers.tick(60_000);
  assert.equal(sockets.length, 1);
});

test("malformed messages are ignored", () => {
  feed.start();
  latest().onmessage?.({ data: "not json" });
  latest().onmessage?.({ data: JSON.stringify({ hello: 1 }) });
  assert.equal(feed.getSnapshot().status, "connecting");
});

test("waveform observations reach waveform listeners", () => {
  const batches: number[] = [];
  feed.onWaveforms((batch) => batches.push(batch.length));
  feed.start();
  latest().send([
    observation({ observation_id: "waveform", "wave-name": "II", data: "1" }),
  ]);
  assert.deepEqual(batches, [1]);
});
