import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  chartRange, chartViewport, estimateState, exportChartCsv, MINUTE_MS,
  prepareChart, PRESSURE_TARGET,
} from "./chartData.js";
import "./engineering-chart.css";

const EMPTY_EVENTS = [];
const SERIES = {
  reading: { label: "Leitura no replay", color: "var(--chart-reading)" },
  estimate: { label: "Estimativa do modelo", color: "var(--chart-estimate)" },
  band: { label: "Faixa empírica", color: "var(--chart-estimate)" },
  delivered: { label: "Pressão apresentada", color: "var(--chart-delivered)" },
  reference: { label: "Referência histórica", color: "var(--chart-reference)", dash: "5 4" },
};
const PERIODS = [[15, "15 min"], [60, "1 h"], [360, "6 h"], [1440, "24 h"]];
const BANDS = {
  absent: { label: "Sem leitura", color: "var(--chart-absent)" },
  refused: { label: "Substituição recusada", color: "var(--bad)" },
  gap: { label: "Lacuna de registros", color: "var(--muted)" },
};
const READING_STATUS = { ok: "Normal", sem_sinal: "Sem sinal", divergencia: "Divergência" };
const formatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const tickNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const tickTime = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const tickDate = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function pressure(value) {
  if (value == null) return "—";
  if (Array.isArray(value)) return `${value.map((item) => formatter.format(item)).join(" a ")} bar`;
  return `${formatter.format(value)} bar`;
}

function yRange(points, fields, sensor) {
  let low = Infinity;
  let high = -Infinity;
  for (const point of points) {
    const values = sensor === PRESSURE_TARGET
      ? fields.flatMap((field) => point[field] ?? [])
      : [point.signals?.[sensor]];
    for (const value of values) {
      if (!Number.isFinite(value)) continue;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  if (!Number.isFinite(low)) return ["auto", "auto"];
  const padding = Math.max((high - low) * 0.12, 0.1);
  return [low - padding, high + padding];
}

function timeLabel(timestamp) {
  if (!timestamp) return "—";
  const [datePart, timePart = ""] = String(timestamp).replace("T", " ").split(" ");
  const [year, month, day] = datePart.split("-");
  return `${day}-${month}-${year}${timePart ? ` · ${timePart}` : ""}`;
}

function eventAt(events, index) {
  return events.findLast(({ indice }) => indice <= index);
}

function ChartTooltip({ active, payload, sensor, fields, events, highUncertainty }) {
  if (!active) return null;
  const point = payload?.[0]?.payload;
  if (!point) return null;
  if (point.index == null) return <div className="engineering-tooltip">Lacuna de registros</div>;
  const target = sensor === PRESSURE_TARGET;
  const isSimulated = target && eventAt(events, point.index)?.tipo === "falha";

  return (
    <div className="engineering-tooltip">
      <strong>{timeLabel(point.timestamp)}</strong>
      <span>{isSimulated ? "Trecho simulado do replay" : "Dados históricos"}</span>
      <dl>
        {target ? fields.map((field) => (
          <div key={field}><dt>{SERIES[field].label}</dt><dd>{pressure(point[field])}</dd></div>
        )) : <div><dt>{sensor}</dt><dd>{pressure(point.signals[sensor])}</dd></div>}
      </dl>
      <small>{target ? estimateState(point, highUncertainty) : point.signals[sensor] == null ? "Sem registro" : "Disponível"}</small>
    </div>
  );
}

export default function EngineeringChart({
  episode,
  index,
  events = EMPTY_EVENTS,
  onSelectIndex,
  showReference = false,
  revealFuture = false,
  disabled = false,
  compact = false,
}) {
  const instructionsId = useId();
  const dialogTitleId = useId();
  const dialog = useRef(null);
  const expandButton = useRef(null);
  const wasExpanded = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [period, setPeriod] = useState(0);
  const [visibility, setVisibility] = useState({ reading: true, estimate: true, band: true, delivered: false, reference: true });
  const series = useMemo(() => prepareChart(episode), [episode]);
  const sensor = PRESSURE_TARGET;
  const target = sensor === PRESSURE_TARGET;
  const row = series.rows[index];
  const range = chartRange(series.points, row?.time, period * MINUTE_MS);
  const [rangeStart, rangeEnd] = range ?? [];
  const first = series.points[0]?.time;
  const last = series.points[series.points.length - 1]?.time;
  const duration = last - first;
  const canRevealFuture = revealFuture && events.length === 0;
  const { points, bands } = useMemo(() => chartViewport(
    series, rangeStart == null ? null : [rangeStart, rangeEnd], index, canRevealFuture, sensor,
  ), [series, rangeStart, rangeEnd, index, canRevealFuture, sensor]);
  const applicableFields = Object.keys(SERIES).filter((field) => field !== "reference" || showReference);
  const fields = applicableFields.filter((field) => visibility[field]);
  const domain = yRange(points, fields, sensor);
  const highlights = Object.keys(BANDS).filter((kind) => bands.some((band) => band.kind === kind));
  const markers = events.filter((event, eventIndex) => (
    event.indice <= index && events[eventIndex + 1]?.indice !== event.indice
  ));

  useEffect(() => {
    if (expanded && !dialog.current.open) {
      dialog.current.showModal();
      wasExpanded.current = true;
    } else if (!expanded && wasExpanded.current) {
      expandButton.current?.focus();
      wasExpanded.current = false;
    }
  }, [expanded]);

  function pickPoint(state) {
    const next = state?.activePayload?.[0]?.payload?.index;
    if (!disabled && Number.isInteger(next)) onSelectIndex?.(next);
  }

  function useKeyboard(event) {
    if (disabled || !onSelectIndex) return;
    const shift = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!shift) return;
    event.preventDefault();
    onSelectIndex(Math.max(0, Math.min(series.rows.length - 1, index + shift)));
  }

  function download() {
    const content = exportChartCsv(points, sensor, fields, events);
    const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `deepress-${episode.id ?? "sessao"}-${sensor}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const plot = (
    <div className={`engineering-chart${compact ? " engineering-chart-compact" : ""}`}>
      <div className="engineering-chart-toolbar">
        <div className="engineering-chart-fixed-filter" aria-label="Variável mostrada no gráfico">
          <span>Variável</span>
          <strong>{PRESSURE_TARGET}</strong>
        </div>
        <label>Janela temporal
          <select value={period} onChange={(event) => setPeriod(Number(event.target.value))}>
            <option value={0}>Sessão inteira</option>
            {PERIODS.filter(([minutes]) => minutes === period || minutes * MINUTE_MS < duration).map(([minutes, label]) => (
              <option value={minutes} key={minutes}>{label}</option>
            ))}
          </select>
        </label>
        <div className="engineering-chart-actions">
          <button type="button" className="secondary-button" onClick={download} disabled={!points.some((point) => point.index != null)}
            title={canRevealFuture ? "Exportar dados na janela exibida" : "Exportar dados na janela, até o instante exibido no replay"}>Exportar CSV</button>
          {expanded ? (
            <button type="button" className="secondary-button" onClick={() => dialog.current.close()}>Fechar tela cheia</button>
          ) : (
            <button type="button" className="secondary-button" ref={expandButton} onClick={() => setExpanded(true)}>Tela cheia</button>
          )}
        </div>
      </div>

      <p className="engineering-visually-hidden" id={instructionsId}>Selecione um ponto do gráfico ou use as setas esquerda e direita para mudar o instante do replay.</p>
      {range && (!target || fields.length) ? (
        <div className="engineering-chart-plot" tabIndex={onSelectIndex && !disabled ? 0 : undefined} onKeyDown={useKeyboard}
          role="group" aria-label={`Série temporal de ${sensor}, em bar`} aria-describedby={instructionsId}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points} margin={{ top: 12, right: 15, left: 0, bottom: 4 }} onClick={pickPoint}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="time" type="number" domain={range} allowDataOverflow scale="time"
                minTickGap={34} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={{ stroke: "var(--line)" }} tickLine={false}
                tickFormatter={(time) => (rangeEnd - rangeStart >= 86400000 ? tickDate : tickTime).format(time)} />
              <YAxis domain={domain} width={52} tickCount={5} tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false} tickLine={false} tickFormatter={tickNumber.format}
                label={{ value: "bar", position: "insideTopLeft", fill: "var(--muted)", fontSize: 10 }} />
              <Tooltip filterNull={false} cursor={{ stroke: "var(--chart-reference)", strokeDasharray: "3 3" }}
                content={<ChartTooltip sensor={sensor} fields={fields} events={events} highUncertainty={episode.incerteza_alta} />} />
              {bands.map((band) => band.start === band.end ? (
                <ReferenceLine key={`${band.kind}-${band.start}`} x={band.start}
                  stroke={BANDS[band.kind].color} strokeOpacity={0.6} strokeDasharray="2 3" />
              ) : (
                <ReferenceArea key={`${band.kind}-${band.start}`} x1={band.start} x2={band.end}
                  stroke="none" fill={BANDS[band.kind].color} fillOpacity={band.kind === "refused" ? 0.15 : 0.1} />
              ))}
              {target ? fields.map((field) => field === "band" ? (
                <Area key={field} dataKey="band" name={SERIES.band.label} stroke="none" fill={SERIES.band.color}
                  fillOpacity={0.16} connectNulls={false} isAnimationActive={false} />
              ) : (
                <Line key={field} dataKey={field} name={SERIES[field].label} stroke={SERIES[field].color}
                  strokeDasharray={SERIES[field].dash} strokeWidth={field === "reference" ? 1.5 : 2}
                  connectNulls={false} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
              )) : (
                <Line dataKey={(point) => point.signals?.[sensor]} name={sensor} stroke={SERIES.reading.color}
                  strokeWidth={2} dot={false} activeDot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
              )}
              {markers.map((event) => (
                <ReferenceLine key={`${event.tipo}-${event.indice}`} x={series.rows[event.indice]?.time}
                  stroke={event.tipo === "falha" ? "var(--bad)" : "var(--ok)"} strokeDasharray="4 3"
                  label={{ value: event.tipo === "falha" ? "Falha" : "Retorno", position: "insideTopRight", fill: event.tipo === "falha" ? "var(--bad)" : "var(--ok)", fontSize: 10 }} />
              ))}
              {Number.isFinite(row?.time) && <ReferenceLine x={row.time} stroke="var(--chart-cursor)" strokeWidth={1.5} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="engineering-chart-empty">{range ? "Ative uma série para exibir o gráfico." : "Sem registros com instantes válidos nesta sessão."}</p>}

      <div className="engineering-chart-legend" role="group" aria-label="Séries visíveis">
        {target ? applicableFields.map((key) => (
          <button type="button" key={key} aria-pressed={visibility[key]}
            onClick={() => setVisibility((current) => ({ ...current, [key]: !current[key] }))}>
            <i data-series={key} style={{ "--series-color": SERIES[key].color }} aria-hidden="true" />
            {SERIES[key].label}
          </button>
        )) : <span className="engineering-legend-item"><i style={{ "--series-color": SERIES.reading.color }} aria-hidden="true" />{sensor} · Leitura histórica</span>}
      </div>

      {highlights.length > 0 && (
        <div className="engineering-chart-highlights" aria-label="Estados no período mostrado">
          {highlights.map((kind) => <span key={kind} className="engineering-legend-item"><i style={{ "--series-color": BANDS[kind].color }} aria-hidden="true" />{BANDS[kind].label}</span>)}
        </div>
      )}
      {row && (
        <div className="engineering-chart-current" aria-label="Amostra selecionada">
          <div><span>Instante do replay</span><strong>{timeLabel(row.timestamp)}</strong></div>
          {target ? <>
            <div><span>Leitura do P-TPT · {READING_STATUS[row.status] ?? "Estado indisponível"}</span><strong>{pressure(row.reading)}</strong></div>
            <div><span>Estimativa · {estimateState(row, episode.incerteza_alta)}</span><strong>{pressure(row.estimate)}</strong></div>
            <div><span>Faixa empírica</span><strong>{pressure(row.band)}</strong></div>
          </> : <div><span>{sensor} · {row.signals[sensor] == null ? "Sem registro" : "Disponível"}</span><strong>{pressure(row.signals[sensor])}</strong></div>}
        </div>
      )}
    </div>
  );

  return (
    <>
      {!expanded && plot}
      <dialog ref={dialog} className="engineering-chart-dialog" aria-labelledby={dialogTitleId} onClose={() => setExpanded(false)}>
        <h3 id={dialogTitleId}>Série temporal · {sensor}</h3>
        {expanded && plot}
      </dialog>
    </>
  );
}
