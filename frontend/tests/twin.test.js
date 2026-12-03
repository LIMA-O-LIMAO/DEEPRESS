import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { disposeTwinScene, makeTwinScene, pickTwinObject, syncTwinScene, TWIN_EQUIPMENT, TWIN_LAYERS } from "../src/twinScene.js";
import { formatPressure, getSensorHistory, getTwinEstimate, getTwinSensors, INSTRUMENT_STATUS } from "../src/twinTelemetry.js";

const episode = {
  t: ["2020-01-01 00:00:00", "2020-01-01 00:00:01", "2020-01-01 00:00:02"],
  leitura_bar: [85, null, 107],
  estimado_bar: [84, 83, undefined],
  inf_bar: [80, 79, null],
  sup_bar: [88, 87, null],
  fora_faixa: [false, true, false],
  incerteza_alta: false,
  origem: ["fisico", "indisponivel", "fisico"],
  status: ["ok", "sem_sinal", "divergencia"],
  sinais: {
    "P-ANULAR": [0, 11, 12],
    "P-MON-CKP": [26, 27, 28],
    "P-JUS-CKGL": [35, 36, null],
  },
};

test("keeps the physical status, simulation treatment and model refusal distinct", () => {
  const [target, annular] = getTwinSensors(episode, 1, true);
  assert.equal(target.status, "sem_sinal");
  assert.equal(target.highlight, "divergencia");
  assert.equal(target.alerted, true);
  assert.equal(target.simulated, true);
  assert.equal(target.value, null);
  assert.equal(annular.status, "ok");
  assert.equal(annular.simulated, false);
  assert.equal(getTwinSensors(episode, 2, true)[0].highlight, "divergencia");

  const estimate = getTwinEstimate(episode, 1);
  assert.equal(estimate.state, "Substituição recusada");
  assert.equal(estimate.estimate, 83);
  assert.deepEqual(estimate.bounds, [79, 87]);
  assert.match(estimate.conditions[0], /fora da faixa/);
  assert.equal(getTwinEstimate(episode, 2).bounds, null);
  assert.equal(getTwinEstimate(episode, 2).estimate, null);
});

test("keeps missing history samples nullable, preserves zero and reveals no future samples", () => {
  assert.ok(formatPressure(0).includes("0"));
  assert.equal(formatPressure(null), "Sem leitura");
  assert.equal(getSensorHistory(episode, 0, "P-ANULAR")[0].reading, 0);
  assert.deepEqual(
    getSensorHistory(episode, 1, "P-TPT").map(({ index, reading, estimate }) => [index, reading, estimate]),
    [[1, null, 83], [0, 85, 84]],
  );
});

test("builds selectable assets and applies layers, simulation colors and isolation", () => {
  const model = makeTwinScene();
  try {
    assert.equal(model.equipment.size, TWIN_EQUIPMENT.length);
    assert.equal(model.hotspots.size, 5);
    const layers = Object.fromEntries(TWIN_LAYERS.map(({ id }) => [id, true]));
    const sensors = getTwinSensors(episode, 1, true);
    const estimate = getTwinEstimate(episode, 1);
    syncTwinScene(model, { layers, sensors, selectedTag: "P-TPT", isolated: true, estimate, viewId: "tree" });
    assert.equal(model.layers.sensors.visible, true);
    assert.equal(model.layers.platform.visible, false);
    assert.equal(model.layers.well.visible, false);
    assert.equal(model.hotspots.get("P-ANULAR").marker.visible, false);
    assert.equal(model.hotspots.get("P-TPT").material.color.getHex(), INSTRUMENT_STATUS.divergencia.color);
    assert.equal(model.hotspots.get("P-TPT-V").material.color.getHex(), INSTRUMENT_STATUS.sem_sinal.color);

    model.scene.updateMatrixWorld(true);
    const marker = model.hotspots.get("P-TPT").marker.position;
    const raycaster = new THREE.Raycaster(new THREE.Vector3(marker.x, marker.y, marker.z + 5), new THREE.Vector3(0, 0, -1));
    assert.deepEqual(pickTwinObject(model, raycaster), { sensorTag: "P-TPT" });

    syncTwinScene(model, { layers: { ...layers, sensors: false }, sensors, selectedTag: "P-TPT", isolated: false, estimate, viewId: "tree" });
    assert.equal(model.layers.sensors.visible, false);
    assert.equal(pickTwinObject(model, raycaster)?.sensorTag, undefined);
  } finally {
    disposeTwinScene(model.scene);
  }
});
