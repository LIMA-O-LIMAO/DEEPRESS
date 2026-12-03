import assert from "node:assert/strict";
import { test } from "node:test";
import { alertTransitionsBetween, alertsAt, eventsThrough, hasNewAlerts, instrumentAt, spliceReplay } from "../src/replayState.js";

const normal = {
  t: ["2016-09-11 09:00:00", "2016-09-11 09:00:30", "2016-09-11 09:01:00"],
  leitura_bar: [250, 251, 252],
  estimado_bar: [249, 251, null],
  inf_bar: [248, 250, null],
  sup_bar: [250, 252, null],
  origem: ["fisico", "fisico", "fisico"],
  status: ["ok", "ok", "ok"],
  pressao_apresentada_bar: [250, 251, 252],
  fora_faixa: [false, false, false],
  sinais: { "P-ANULAR": [90, 91, null], "P-MON-CKP": [120, 122, null], "P-JUS-CKGL": [32, 31, null] },
};

const disconnected = {
  ...normal,
  leitura_bar: [250, null, null],
  origem: ["fisico", "virtual", "indisponivel"],
  status: ["ok", "sem_sinal", "sem_sinal"],
  pressao_apresentada_bar: [250, 251, null],
};

test("splices scenario and restoration without rewriting the model or earlier samples", () => {
  const replay = spliceReplay(normal, disconnected, 1);
  const restored = spliceReplay(replay, normal, 2);
  assert.deepEqual(replay.leitura_bar, [250, null, null]);
  assert.deepEqual(restored.leitura_bar, [250, null, 252]);
  assert.deepEqual(restored.origem, ["fisico", "virtual", "fisico"]);
  assert.equal(restored.estimado_bar, normal.estimado_bar);
  assert.equal(restored.inf_bar, normal.inf_bar);
  assert.equal(restored.sinais, normal.sinais);
  assert.deepEqual(normal.leitura_bar, [250, 251, 252]);
});

test("rejects a scenario from a different episode and excludes events beyond the replay cursor", () => {
  assert.throws(() => spliceReplay(normal, { ...disconnected, t: normal.t.toReversed() }, 1));
  const events = [{ tipo: "falha", indice: 1 }, { tipo: "retorno", indice: 2 }];
  assert.deepEqual(eventsThrough(events, 1), [events[0]]);
});

test("reports missing channels and preserves the API refusal as absence", () => {
  assert.deepEqual(instrumentAt(disconnected, 2).map(({ value }) => value), [null, null, null, null]);
  assert.deepEqual(alertsAt(disconnected, 1).map(({ title }) => title), ["P-TPT sem sinal"]);
  assert.deepEqual(alertsAt(disconnected, 2).map(({ title }) => title), ["P-TPT sem sinal", "Estimativa recusada"]);
});

test("detects only newly surfaced alerts while a replay advances", () => {
  const missing = [{ title: "P-TPT sem sinal" }];
  const refusal = [...missing, { title: "Estimativa recusada" }];
  assert.equal(hasNewAlerts(missing, missing), false);
  assert.equal(hasNewAlerts(missing, refusal), true);
  assert.equal(hasNewAlerts(refusal, missing), false);
});

test("records alert transitions across skipped samples without repeating ongoing alerts", () => {
  const replay = {
    ...normal,
    status: ["ok", "sem_sinal", "sem_sinal", "ok", "divergencia", "divergencia"],
    origem: ["fisico", "virtual", "virtual", "fisico", "fisico", "fisico"],
    t: [...normal.t, "2016-09-11 09:01:30", "2016-09-11 09:02:00", "2016-09-11 09:02:30"],
    leitura_bar: [250, null, null, 253, 254, 254],
    fora_faixa: [false, false, false, false, false, false],
    estimado_bar: [249, 251, 251, 253, 254, 254],
    inf_bar: [248, 250, 250, 252, 253, 253],
    sup_bar: [250, 252, 252, 254, 255, 255],
  };
  assert.deepEqual(
    alertTransitionsBetween(replay, 1, 5).map(({ index, title }) => ({ index, title })),
    [
      { index: 1, title: "P-TPT sem sinal" },
      { index: 4, title: "P-TPT divergente" },
    ],
  );
});
