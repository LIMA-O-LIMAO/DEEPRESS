export const PRESSURE_TARGET = "P-TPT";
export const MINUTE_MS = 60_000;

export function chartTime(timestamp) {
  const iso = timestamp.replace(" ", "T");
  const hasOffset = /(?:z|[+-]\d{2}:?\d{2})$/i.test(iso);
  // Preserve the recorded clock for timestamps that have no recorded offset.
  return Date.parse(hasOffset ? iso : `${iso}Z`);
}

function numberAt(values, index) {
  const value = values?.[index];
  return Number.isFinite(value) ? value : null;
}

export function prepareChart(episode) {
  const sensors = Object.keys(episode.sinais ?? {});
  const rows = episode.t.map((timestamp, index) => {
    const lower = numberAt(episode.inf_bar, index);
    const upper = numberAt(episode.sup_bar, index);
    return {
      index,
      timestamp,
      time: chartTime(timestamp),
      reading: numberAt(episode.leitura_bar, index),
      estimate: numberAt(episode.estimado_bar, index),
      band: lower == null || upper == null ? null : [lower, upper],
      reference: numberAt(episode.real_bar, index),
      delivered: numberAt(episode.pressao_apresentada_bar, index),
      origin: episode.origem?.[index],
      status: episode.status?.[index],
      outsideTraining: episode.fora_faixa?.[index] === true,
      signals: Object.fromEntries(sensors.map((sensor) => [sensor, numberAt(episode.sinais[sensor], index)])),
    };
  });

  const points = [];
  const gaps = [];
  for (const row of rows) {
    if (!Number.isFinite(row.time)) continue;
    const last = points[points.length - 1];
    if (last && row.time - last.time > MINUTE_MS) {
      gaps.push({ start: last.time, end: row.time, kind: "gap" });
      // A null point splits every curve and the area without inventing a measurement.
      points.push({ time: (last.time + row.time) / 2, index: null });
    }
    points.push(row);
  }

  return { rows, points, gaps, sensors };
}

export function chartRange(points, selectedTime, duration) {
  const first = points[0]?.time;
  const last = points[points.length - 1]?.time;
  if (first == null) return null;
  if (first === last) return [first - MINUTE_MS / 2, last + MINUTE_MS / 2];
  if (!duration || last - first <= duration) return [first, last];
  const center = Number.isFinite(selectedTime) ? selectedTime : first;
  const start = Math.max(first, Math.min(center - duration / 2, last - duration));
  return [start, start + duration];
}

export function chartViewport(series, range, selectedIndex, revealFuture, sensor) {
  if (!range) return { points: [], bands: [] };
  const [start, end] = range;
  const lastTime = revealFuture ? end : series.rows[selectedIndex]?.time;
  const cutoff = Number.isFinite(lastTime) ? Math.min(end, lastTime) : start;
  const points = series.points.filter((point) => point.time >= start && point.time <= cutoff);
  const bands = series.gaps.filter((gap) => gap.end > start && gap.start < cutoff)
    .map((gap) => ({ ...gap, start: Math.max(gap.start, start), end: Math.min(gap.end, cutoff) }));

  let currentBand = null;
  for (let position = 0; position < points.length; position++) {
    const row = points[position];
    const kind = statusBand(row, sensor);
    if (!kind) {
      currentBand = null;
      continue;
    }
    const next = points[position + 1];
    const bandEnd = next?.index != null ? next.time : row.time;
    if (currentBand?.kind === kind && currentBand.end === row.time) {
      currentBand.end = bandEnd;
    } else {
      currentBand = { start: row.time, end: bandEnd, kind };
      bands.push(currentBand);
    }
  }

  return { points, bands };
}

function statusBand(row, sensor) {
  if (row.index == null) return null;
  if (sensor !== PRESSURE_TARGET) return row.signals[sensor] == null ? "absent" : null;
  if (row.origin === "indisponivel") return "refused";
  if (row.status === "sem_sinal") return "absent";
  return null;
}

export function estimateState(row, highUncertainty) {
  if (row.origin === "virtual") return "Estimativa utilizada";
  if (row.estimate == null) return row.origin === "indisponivel" ? "Substituição recusada · entradas insuficientes" : "Estimativa indisponível";
  const reasons = [];
  if (row.outsideTraining) reasons.push("entradas fora da faixa de treino");
  if (highUncertainty) reasons.push("incerteza acima do critério experimental");
  if (row.origin === "indisponivel") return ["Substituição recusada", ...reasons].join(" · ");
  if (reasons.length) return ["Estimativa fora dos critérios de substituição", ...reasons].join(" · ");
  return "Estimativa calculada";
}

const selectionFields = {
  reading: ["leitura_replay_bar"],
  estimate: ["estimada_bar"],
  band: ["inferior_bar", "superior_bar"],
  delivered: ["apresentada_bar"],
  reference: ["referencia_historica_bar"],
};

function csvValue(value) {
  if (value == null) return "";
  if (typeof value === "number") return String(value).replace(".", ",");
  const content = String(value);
  return /[;"\r\n]/.test(content) ? `"${content.replaceAll('"', '""')}"` : content;
}

export function exportChartCsv(points, sensor, fields, events) {
  const pressureTarget = sensor === PRESSURE_TARGET;
  const header = pressureTarget
    ? ["timestamp", ...fields.flatMap((field) => selectionFields[field]), "status_sensor", "origem_apresentada", "fora_faixa_treino", "simulacao"]
    : ["timestamp", `${sensor}_bar`];
  const lines = [header.map(csvValue).join(";")];
  let eventIndex = 0;
  let simulation = null;

  for (const point of points) {
    if (point.index == null) continue;
    while (eventIndex < events.length && events[eventIndex].indice <= point.index) {
      const event = events[eventIndex++];
      simulation = event.tipo === "falha" ? event.modo : null;
    }
    const values = pressureTarget
      ? [...fields.flatMap((field) => field === "band" ? point.band ?? [null, null] : [point[field]]), point.status, point.origin, point.outsideTraining, simulation]
      : [point.signals[sensor]];
    lines.push([point.timestamp, ...values].map(csvValue).join(";"));
  }

  return lines.join("\r\n");
}
