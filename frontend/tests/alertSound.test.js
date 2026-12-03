import assert from "node:assert/strict";
import test from "node:test";
import { playAlertTone } from "../src/alertSound.js";

function fakeNode() {
  return {
    connect() {},
    disconnect() {},
    frequency: { setValueAtTime() {} },
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    start() {},
    stop() {},
  };
}

test("plays one short tone only after audio has been enabled by the user", () => {
  const context = {
    state: "suspended",
    currentTime: 0,
    destination: {},
    createOscillator: fakeNode,
    createGain: fakeNode,
  };
  assert.equal(playAlertTone(context), false);
  context.state = "running";
  assert.equal(playAlertTone(context), true);
});
