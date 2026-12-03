import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Render against the running FastAPI and its bundled 3W data, independently of WebGL.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
    if (!url.endsWith(".jsx")) return nextLoad(url, context);
    const input = readFileSync(new URL(url), "utf8");
    const { code } = transformSync(input, { loader: "jsx", jsx: "automatic", format: "esm" });
    return { format: "module", source: code, shortCircuit: true };
  },
});

const [{ OverviewPage }, { default: Twin }, { default: EngineeringChart }, { default: App }, panels, { SimulationHistory }] = await Promise.all([
  import("../src/WorkspacePages.jsx"),
  import("../src/Twin.jsx"),
  import("../src/EngineeringChart.jsx"),
  import("../src/App.jsx"),
  import("../src/ReplayPanels.jsx"),
  import("../src/AiFeatures.jsx"),
]);

const base = process.env.DEEPRESS_TEST_URL ?? "http://127.0.0.1:8000";
async function request(path, parameters) {
  const url = new URL(path, base);
  if (parameters) url.search = new URLSearchParams(parameters).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, url.pathname);
  return response.json();
}

const { default: well } = await request("/api/wells");
const [metrics, episodes] = await Promise.all([
  request("/api/metrics", { well }), request("/api/episodes", { well }),
]);
assert.ok(well && episodes.length && metrics.fonte.includes("3W"));

const endpoint = `/api/episodes/${encodeURIComponent(episodes[0].id)}`;
const historical = await request(endpoint, { well, modo: "nenhum" });
const index = historical.estimado_bar.findIndex((value, row) => (
  value != null && historical.leitura_bar[row] != null && !historical.fora_faixa[row]
));
assert.ok(index >= 0);
const [episode, frozen, drift] = await Promise.all(["desconexao", "travado", "deriva"].map((modo) => (
  request(endpoint, { well, modo, indice: String(index) })
)));
assert.equal(episode.leitura_bar[index], null);
for (const scenario of [episode, frozen, drift]) {
  assert.deepEqual(scenario.estimado_bar, historical.estimado_bar);
  assert.deepEqual(scenario.inf_bar, historical.inf_bar);
  assert.deepEqual(scenario.sup_bar, historical.sup_bar);
  assert.deepEqual(scenario.sinais, historical.sinais);
}
if (well === "WELL-00024" && episodes.some(({ id }) => id === "WELL-00024_20160911063934")) {
  const gap = await request("/api/episodes/WELL-00024_20160911063934", { well, modo: "desconexao", indice: "0" });
  assert.equal(gap.estimado_bar[394], null);
  assert.equal(gap.pressao_apresentada_bar[394], null);
  assert.equal(gap.origem[394], "indisponivel");
}

const events = [{ tipo: "falha", indice: index, modo: "desconexao" }];
const simulation = { active: true, events, visible: events, label: "Desconexão", time: episode.t[index] };
const playback = { episode, index, busy: false, playing: false, onToggle() {}, onSeek() {}, onReset() {} };
const props = { episode, index, simulation, selectedSensor: "P-TPT", playback };
const chartProps = { ...props, events, onSeek() {}, showReference: false, busy: false };
const simulationPanel = createElement(panels.SimulationPanel, {
  simulation, index, busy: false, mode: "desconexao", onMode() {}, onToggle() {}, error: null,
});

const dashboard = renderToStaticMarkup(createElement(OverviewPage, { ...props, metrics, chartProps, simulationPanel }));
assert.match(dashboard, /ops-twin-panel/);
assert.match(dashboard, /ops-chart-panel/);
assert.equal((dashboard.match(/aria-label="Controles do replay histórico"/g) ?? []).length, 2);
assert.doesNotMatch(dashboard, /ops-kpi-grid|P-TPT físico/);
assert.match(dashboard, /Petrobras 3W/);
assert.match(dashboard, /Simulação do P-TPT/);
assert.doesNotMatch(dashboard, /class="instrument-panel"/);

const twinPanel = renderToStaticMarkup(createElement(panels.TwinPanel, { ...props, compactPlayback: true }));
assert.match(twinPanel, /ops-panel ops-twin-panel/);
assert.match(twinPanel, /class="ops-replay compact"/);
assert.match(twinPanel, /Reproduzir/);
assert.doesNotMatch(twinPanel, /type="range"/);

const chartPanel = renderToStaticMarkup(createElement(panels.PressureChart, chartProps));
assert.match(chartPanel, /ops-panel ops-chart-panel/);
assert.match(chartPanel, /aria-label="Controles do replay histórico"/);
assert.match(chartPanel, /aria-label="Instante do replay histórico"/);

const twin = renderToStaticMarkup(createElement(Twin, { ep: episode, i: index, selectedTag: "P-TPT", simulation }));
assert.match(twin, /Geometria conceitual · sem escala/);
assert.match(twin, /Leitura simulada/);
assert.match(twin, /Estimativa do modelo/);
assert.match(twin, /data-sensor="P-ANULAR"/);
assert.match(twin, /data-sensor="P-MON-CKP"/);
assert.match(twin, /data-sensor="P-JUS-CKGL"/);
assert.match(twin, /data-sensor="P-TPT-V"/);

const instruments = renderToStaticMarkup(createElement(panels.InstrumentPanel, props));
assert.match(instruments, /Sem sinal · simulação/);
assert.match(instruments, /P-ANULAR/);
const comparison = renderToStaticMarkup(createElement(panels.SignalComparison, { ...props, playbackControls: true }));
assert.match(comparison, /ops-replay/);
const chart = renderToStaticMarkup(createElement(EngineeringChart, chartProps));
assert.match(chart, /Janela temporal/);
assert.match(chart, /P-ANULAR/);
assert.match(chart, /CSV/);

const reportHistory = renderToStaticMarkup(createElement(SimulationHistory, {
  events: [
    { number: 1, mode: "desconexao", started_at: "2024-02-01T00:10:00", restored_at: "2024-02-01T00:15:00" },
    { number: 2, mode: "deriva", started_at: "2024-02-01T00:20:00", restored_at: null },
  ],
}));
assert.match(reportHistory, /2 falhas simuladas registradas/);
assert.match(reportHistory, /Desconexão/);
assert.match(reportHistory, /Deriva \(\+30%\)/);
assert.match(reportHistory, /01\/02\/2024 · 00:10:00/);
assert.match(reportHistory, /Não registrado/);

for (const [route, title] of [
  ["overview", "Visão operacional"], ["wells", "Poços"], ["monitoring", "Monitoramento do poço"],
  ["twin", "Gêmeo digital 3D"], ["instrumentation", "Instrumentação"], ["intelligence", "Sensor virtual e confiabilidade"],
  ["episodes", "Episódios"], ["reports", "Relatórios"],
  ["data", "Dados e fontes"], ["parameters", "Parâmetros"],
]) {
  globalThis.window = { location: { hash: `#/${route}` }, matchMedia: () => ({ matches: false }) };
  const shell = renderToStaticMarkup(createElement(App));
  assert.match(shell, new RegExp(`<h1>${title}</h1>`));
  assert.match(shell, /@nandocrvlh/);
  assert.match(shell, /aria-current="page"/);
}
globalThis.window = { location: { hash: "#/simulation" }, matchMedia: () => ({ matches: false }) };
assert.match(renderToStaticMarkup(createElement(App)), /<h1>Visão operacional<\/h1>/);
delete globalThis.window;

console.log(`Render estático com API 3W validado para ${well}, episódio ${episode.id}, índice ${index}.`);
