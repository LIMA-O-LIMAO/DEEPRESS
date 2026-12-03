export const TWIN_SENSORS = [
  { tag: "P-TPT", label: "Árvore de natal submarina", description: "Sensor de pressão alvo na árvore submarina.", layer: "subsea", position: [0.58, 1.54, 0.53] },
  { tag: "P-ANULAR", label: "Espaço anular", description: "Pressão entre a coluna e o revestimento.", layer: "well", position: [-0.53, -2.74, 0.48] },
  { tag: "P-MON-CKP", label: "Choke de produção", description: "Pressão a montante do choke de produção.", layer: "subsea", position: [1.38, 0.98, 0.6] },
  { tag: "P-JUS-CKGL", label: "Choke de gas lift", description: "Pressão a jusante do choke de gas lift.", layer: "subsea", position: [-1.71, 0.86, 0.62] },
];

export const INSTRUMENT_STATUS = {
  ok: { label: "Disponível", color: 0x66c9bf },
  divergencia: { label: "Divergência detectada", color: 0xf06060 },
  sem_sinal: { label: "Sem sinal", color: 0xa0afb2 },
  simulated: { label: "Simulação ativa", color: 0xf3a56a },
  virtual: { label: "Estimativa virtual", color: 0x72b5fa },
};

const pressureFormatter = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export function formatPressure(value, fallback = "Sem leitura") {
  return Number.isFinite(value) ? `${pressureFormatter.format(value)} bar` : fallback;
}

export function getTwinSensors(episode, index, simulationActive = false) {
  return TWIN_SENSORS.map((sensor) => {
    const target = sensor.tag === "P-TPT";
    const value = target ? episode.leitura_bar[index] : episode.sinais[sensor.tag]?.[index];
    const reportedStatus = target ? episode.status[index] : null;
    const inferredStatus = Number.isFinite(value) ? "ok" : "sem_sinal";
    const status = ["ok", "divergencia", "sem_sinal"].includes(reportedStatus) ? reportedStatus : inferredStatus;
    const simulated = target && simulationActive;
    const alerted = target && ["sem_sinal", "divergencia"].includes(status);
    const highlight = alerted ? "divergencia" : simulated ? "simulated" : status;
    return { ...sensor, value: Number.isFinite(value) ? value : null, status, highlight, simulated, alerted };
  });
}

export function getTwinEstimate(episode, index) {
  const estimate = episode.estimado_bar[index];
  const lo = episode.inf_bar[index];
  const hi = episode.sup_bar[index];
  const origin = episode.origem[index];
  const conditions = [];

  if (!Number.isFinite(estimate)) conditions.push("Entradas insuficientes para calcular a estimativa.");
  if (episode.fora_faixa[index]) conditions.push("Entradas fora da faixa de treinamento.");
  if (episode.incerteza_alta) conditions.push("Faixa empírica acima de 15%.");

  let state = "Estimativa diagnóstica";
  if (origin === "virtual") state = "Substituição experimental";
  else if (origin === "indisponivel") state = "Substituição recusada";
  else if (conditions.length) state = "Indisponível para substituição";

  return {
    state,
    estimate: Number.isFinite(estimate) ? estimate : null,
    bounds: Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : null,
    origin,
    conditions,
  };
}

export function getSensorHistory(episode, index, tag, limit = 6) {
  const readings = tag === "P-TPT" ? episode.leitura_bar : episode.sinais[tag] ?? [];
  const start = Math.max(0, index - limit + 1);

  return episode.t.slice(start, index + 1).map((timestamp, offset) => {
    const sampleIndex = start + offset;
    const reading = readings[sampleIndex];
    const estimate = tag === "P-TPT" ? episode.estimado_bar[sampleIndex] : null;
    return {
      index: sampleIndex,
      timestamp,
      reading: Number.isFinite(reading) ? reading : null,
      estimate: Number.isFinite(estimate) ? estimate : null,
    };
  }).reverse();
}
