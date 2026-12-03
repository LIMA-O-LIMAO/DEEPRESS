import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chartRange, chartTime, chartViewport, estimateState, exportChartCsv, MINUTE_MS,
  prepareChart, PRESSURE_TARGET,
} from "../src/chartData.js";

const episode = {
  t: ["2025-12-01 23:59:30", "2025-12-02 00:00:00", "2025-12-02 00:00:30", "2025-12-02 00:03:00"],
  leitura_bar: [81.25, null, null, 82],
  estimado_bar: [80.5, 81, 84, null],
  inf_bar: [79, 79.5, 75, null],
  sup_bar: [83, 82, 93, null],
  real_bar: [81.25, 82, 82, 82],
  pressao_apresentada_bar: [81.25, 81, null, 82],
  origem: ["fisico", "virtual", "indisponivel", "fisico"],
  fora_faixa: [false, false, true, false],
  status: ["ok", "sem_sinal", "sem_sinal", "ok"],
  sinais: { "P-ANULAR": [0, 13, null, 14] },
};

test("uses the recorded clock and actual spacing across midnight", () => {
  const series = prepareChart(episode);
  assert.equal(chartTime("2025-12-02 00:00:00"), Date.UTC(2025, 11, 2));
  assert.equal(chartTime("2025-12-02 03:00:00+03:00"), Date.UTC(2025, 11, 2));
  assert.equal(series.rows[1].time - series.rows[0].time, 30_000);
  assert.equal(series.points[3].index, null);
  assert.equal(series.gaps[0].end - series.gaps[0].start, 150_000);
});

test("keeps null readings, measured zero and exact empirical bounds", () => {
  const { rows } = prepareChart(episode);
  assert.equal(rows[0].signals["P-ANULAR"], 0);
  assert.equal(rows[2].signals["P-ANULAR"], null);
  assert.equal(rows[1].reading, null);
  assert.deepEqual(rows[2].band, [75, 93]);
  assert.equal(rows[3].band, null);
  assert.equal(rows[2].delivered, null);
  assert.equal(rows[2].estimate, 84);
});

test("shows only elapsed replay and separates sample gaps from refusal", () => {
  const series = prepareChart(episode);
  const range = chartRange(series.points, series.rows[1].time, 0);
  const replay = chartViewport(series, range, 1, false, PRESSURE_TARGET);
  assert.deepEqual(replay.points.map(({ index }) => index), [0, 1]);

  const full = chartViewport(series, range, 3, true, PRESSURE_TARGET);
  assert.deepEqual(full.bands.map(({ kind }) => kind), ["gap", "absent", "refused"]);
  assert.match(estimateState(series.rows[2], false), /Substituição recusada.*fora da faixa de treino/);
  assert.equal(estimateState(series.rows[1], false), "Estimativa utilizada");
});

test("centers zoom around the chosen instant and clips to episode limits", () => {
  const { points, rows } = prepareChart(episode);
  assert.deepEqual(chartRange(points, rows[0].time, MINUTE_MS), [rows[0].time, rows[0].time + MINUTE_MS]);
  assert.deepEqual(chartRange(points, rows[3].time, MINUTE_MS), [rows[3].time - MINUTE_MS, rows[3].time]);
});

test("exports the selected series with blanks for unavailable data and excludes hidden reference", () => {
  const { points } = prepareChart(episode);
  const events = [{ indice: 1, tipo: "falha", modo: "desconexao" }, { indice: 3, tipo: "retorno" }];
  const [header, first, second, third, fourth, extra] = exportChartCsv(points, PRESSURE_TARGET, ["reading", "band"], events).split("\r\n");
  assert.equal(header, "timestamp;leitura_replay_bar;inferior_bar;superior_bar;status_sensor;origem_apresentada;fora_faixa_treino;simulacao");
  assert.match(first, /81,25;79;83;ok;fisico;false;$/);
  assert.match(second, /;;79,5;82;sem_sinal;virtual;false;desconexao$/);
  assert.match(third, /;;75;93;sem_sinal;indisponivel;true;desconexao$/);
  assert.match(fourth, /;82;;;ok;fisico;false;$/);
  assert.equal(extra, undefined);
});

test("exports pressure telemetry without labeling it as simulated P-TPT", () => {
  const { points } = prepareChart(episode);
  const lines = exportChartCsv(points, "P-ANULAR", [], []).split("\r\n");
  assert.equal(lines[0], "timestamp;P-ANULAR_bar");
  assert.match(lines[1], /;0$/);
  assert.match(lines[3], /;$/);
});
