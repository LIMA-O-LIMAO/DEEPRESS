export const FAILURE_MODES = [
  ["desconexao", "Desconexão"],
  ["travado", "Leitura travada"],
  ["deriva", "Deriva (+30%)"],
];

export const INSTRUMENTS = [
  { tag: "P-TPT", name: "Árvore de natal submarina", description: "Pressão P-TPT, alvo do sensor virtual." },
  { tag: "P-ANULAR", name: "Espaço anular", description: "Pressão no espaço entre coluna e revestimento." },
  { tag: "P-MON-CKP", name: "Choke de produção", description: "Pressão a montante da válvula de controle." },
  { tag: "P-JUS-CKGL", name: "Choke de gas lift", description: "Pressão a jusante da válvula de gas lift." },
];

const REPLAY_FIELDS = ["leitura_bar", "status", "origem", "pressao_apresentada_bar"];

export function spliceReplay(previous, next, index) {
  if (previous.t.length !== next.t.length || previous.t.some((time, position) => time !== next.t[position])) {
    throw new Error("A resposta não corresponde à sessão atual.");
  }
  return {
    ...previous,
    ...Object.fromEntries(REPLAY_FIELDS.map((field) => [field, [
      ...previous[field].slice(0, index),
      ...next[field].slice(index),
    ]])),
  };
}

export function eventsThrough(events, index) {
  return events.filter((event) => event.indice <= index);
}

export const failureLabel = (mode) => FAILURE_MODES.find(([value]) => value === mode)?.[1] ?? "Falha simulada";

export function formatNumber(value, digits = 2) {
  return Number.isFinite(value)
    ? value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : "—";
}

export function formatTime(value) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year} · ${value.slice(11, 19)}`;
}

export function instrumentAt(episode, index) {
  return INSTRUMENTS.map((instrument) => {
    const target = instrument.tag === "P-TPT";
    const value = target ? episode.leitura_bar[index] : episode.sinais[instrument.tag]?.[index];
    const status = value == null ? "sem_sinal" : target ? episode.status[index] : "ok";
    return { ...instrument, value, status };
  });
}

export function alertsAt(episode, index) {
  const alerts = [];
  if (episode.status[index] === "sem_sinal") alerts.push({ tone: "warn", title: "P-TPT sem sinal", detail: "Leitura física ausente neste ponto do replay." });
  if (episode.status[index] === "divergencia") alerts.push({ tone: "bad", title: "P-TPT divergente", detail: "A leitura divergiu da referência empírica do modelo." });
  if (episode.origem[index] === "indisponivel") {
    const reasons = [];
    if (episode.estimado_bar[index] == null) reasons.push("entradas insuficientes");
    if (episode.fora_faixa[index]) reasons.push("entradas fora da faixa de treino");
    if (episode.incerteza_alta) reasons.push("incerteza acima do critério experimental");
    alerts.push({ tone: "bad", title: "Estimativa recusada", detail: reasons.length ? `${reasons.join(" · ")}.` : "Critérios experimentais de substituição não satisfeitos." });
  }
  return alerts;
}

export function hasNewAlerts(previous, current) {
  const previousTitles = new Set(previous.map(({ title }) => title));
  return current.some(({ title }) => !previousTitles.has(title));
}

export function alertTransitionsBetween(episode, start, end) {
  const first = Math.max(0, start);
  const last = Math.min(end, episode.t.length - 1);
  if (first > last) return [];

  let previous = first > 0 ? alertsAt(episode, first - 1) : [];
  const transitions = [];
  for (let index = first; index <= last; index += 1) {
    const current = alertsAt(episode, index);
    if (hasNewAlerts(previous, current)) {
      const previousTitles = new Set(previous.map(({ title }) => title));
      for (const alert of current) {
        if (!previousTitles.has(alert.title)) transitions.push({ ...alert, index });
      }
    }
    previous = current;
  }
  return transitions;
}
