import { lazy, Suspense } from "react";
import { FAILURE_MODES, INSTRUMENTS, alertsAt, failureLabel, formatNumber, formatTime, instrumentAt } from "./replayState.js";

const Twin = lazy(() => import("./Twin.jsx"));
const EngineeringChart = lazy(() => import("./EngineeringChart.jsx"));
const SENSOR_STATUS = { ok: "Disponível", sem_sinal: "Sem sinal", divergencia: "Divergente" };
const PRESSURE_ORIGIN = { fisico: "Leitura do sensor físico", virtual: "Sensor virtual experimental", indisponivel: "Indisponível" };

export function PanelHeading({ title, subtitle, children }) {
  return <div className="ops-panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{children}</div>;
}

export function ReplayControls({ episode, index, busy, playing, onToggle, onSeek, onReset, compact = false }) {
  return (
    <section className={`ops-replay${compact ? " compact" : ""}`} aria-label="Controles do replay histórico">
      <button type="button" className="ops-button primary" disabled={busy} onClick={onToggle}>
        {playing ? <span aria-hidden="true">Ⅱ</span> : (
          <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", flexShrink: 0, alignSelf: "center" }}>
            <path d="M12 3v9M6.34 6.34a8 8 0 1 0 11.32 0" />
          </svg>
        )} <span style={{ lineHeight: 1, alignSelf: "center" }}>{playing ? "Pausar" : "Start"}</span>
      </button>
      {!compact && <>
        <button type="button" className="ops-button" disabled={busy} onClick={onReset} title="Limpar cenários e voltar ao início">↺ Reiniciar</button>
        <input type="range" min="0" max={episode.t.length - 1} value={index} disabled={busy}
          style={{ "--replay-progress": `${100 * index / Math.max(1, episode.t.length - 1)}%` }}
          aria-label="Instante do replay histórico" aria-valuetext={formatTime(episode.t[index])}
          onChange={(event) => onSeek(Number(event.target.value))} />
      </>}
      <time className="ops-mono" dateTime={episode.t[index]}>{formatTime(episode.t[index])}</time>
    </section>
  );
}

export function TwinPanel({ episode, index, selectedSensor, onSelectSensor, onSelectTime, simulation, playback, compactPlayback = false, preview = false }) {
  return (
    <section className="ops-panel ops-twin-panel">
      <PanelHeading title="Gêmeo digital do poço" subtitle={`${episode.poco} · geometria conceitual sem escala`}>
        {preview && <a className="ops-text-link" href="#/twin">Explorar 3D <span aria-hidden="true">↗</span></a>}
      </PanelHeading>
      {playback && <ReplayControls {...playback} compact={compactPlayback} />}
      <Suspense fallback={<div className="twin-loading" role="status">Carregando modelo 3D…</div>}>
        <Twin ep={episode} i={index} selectedTag={selectedSensor} onSelectTag={onSelectSensor} onSelectTime={onSelectTime} simulation={simulation} />
      </Suspense>
    </section>
  );
}

function ChartSimulationButton({ simulation, busy, onToggle }) {
  return <button type="button" className={`ops-button chart-fault-button ${simulation.active ? "restore" : "fault"}`} disabled={busy} onClick={onToggle}>
    {simulation.active ? <span aria-hidden="true">↺</span> : (
      <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4m0 4h.01" />
      </svg>
    )}
    {busy ? "Aplicando…" : simulation.active ? "Restabelecer P-TPT" : "Simular falha"}
  </button>;
}

function ChartSimulationModes({ simulation, busy, mode, onMode }) {
  return <fieldset className="chart-failure-modes" disabled={busy || simulation.active}>
    <legend>Tipo de falha simulada</legend>
    <div className="chart-failure-options">
      {FAILURE_MODES.map(([value, label]) => <label key={value} className={mode === value ? "selected" : ""}>
        <input type="radio" name="chart-failure-mode" value={value} checked={mode === value} onChange={() => onMode(value)} />
        <span>{label}</span>
      </label>)}
    </div>
  </fieldset>;
}

function ChartSimulationStatus({ episode, simulation, index, error }) {
  const latest = simulation.visible.at(-1);
  const restored = latest?.tipo === "retorno";
  const detected = simulation.active && latest?.alerta != null && index >= latest.alerta;
  const message = simulation.active
    ? (detected ? `Alerta detectado em ${formatNumber(latest.atraso, 1)} min.` : "Nenhum alerta detectado até este instante.")
    : restored ? "Leitura histórica restabelecida a partir deste instante, quando disponível." : "A falha começa no instante selecionado.";
  return <div className="chart-simulation-status">
    <div className="chart-status-line" role="status">
      <span className={`chart-status-pill ${simulation.active ? "active" : "normal"}`}><i aria-hidden="true" />{simulation.active ? failureLabel(latest?.modo) : restored ? "Falha encerrada" : "Replay histórico"}</span>
      <span>{message}</span>
    </div>
    {error && <p className="erro" role="alert">{error}</p>}
    {simulation.events.length > simulation.visible.length && <p className="muted small">Uma nova ação a partir deste instante substitui os eventos posteriores.</p>}
    {simulation.visible.length > 0 && <div className="chart-event-history">
      <strong>Histórico da simulação</strong>
      <ul>{simulation.visible.map((event, position) => <li key={`${event.indice}-${position}`} className={event.tipo === "falha" ? "failure" : "recovery"}>
        <i aria-hidden="true" />{event.tipo === "falha" ? failureLabel(event.modo) : "Retorno do P-TPT"} · {episode.t[event.indice]?.slice(11, 19)}
      </li>)}</ul>
    </div>}
  </div>;
}

export function PressureChart({ episode, index, simulation, onSeek, showReference, busy, compact, playback, controlsPosition = "top", simulationControls = null, footerNote = null }) {
  const title = "Pressão na árvore submarina";
  const subtitle = `Unidade: bar · Faixa empírica de ±${formatNumber(episode.faixa_pct, 3)}% (alvo 90%)`;
  return (
    <section className="ops-panel ops-chart-panel classic-pressure-chart">
      <div className="classic-chart-heading">
        <div><p className="eyebrow">SÉRIE TEMPORAL · P-TPT</p><h2>{title}</h2><p className="muted">{subtitle}</p></div>
        {simulationControls && <ChartSimulationButton {...simulationControls} />}
      </div>
      {simulationControls && <ChartSimulationModes {...simulationControls} />}
      {playback && controlsPosition === "top" && <ReplayControls {...playback} />}
      <Suspense fallback={<div className="ops-chart-loading" role="status">Carregando gráfico de pressão…</div>}>
        <EngineeringChart key={episode.id} episode={episode} index={index} events={simulation.events} onSelectIndex={onSeek}
          showReference={showReference} revealFuture={false} compact={compact}
          disabled={busy} />
      </Suspense>
      {((playback && controlsPosition === "bottom") || footerNote || simulationControls) && (
        <div className="ops-chart-footer">
          {footerNote && <p className="muted small ops-chart-footer-note">{footerNote}</p>}
          {playback && controlsPosition === "bottom" && <ReplayControls {...playback} />}
          {simulationControls && <ChartSimulationStatus episode={episode} {...simulationControls} />}
        </div>
      )}
    </section>
  );
}

export function InstrumentPanel({ episode, index, selectedSensor, onSelectSensor, simulation, expanded = false }) {
  const instruments = instrumentAt(episode, index);
  const missing = instruments.filter(({ value }) => value == null).length;
  return (
    <section className="ops-panel instrument-panel">
      <PanelHeading title="Estado dos sensores" subtitle={`${instruments.length - missing} de ${instruments.length} canais com leitura`} />
      <ul className="instrument-rows">
        {instruments.map(({ tag, name, description, value, status }) => {
          const simulated = tag === "P-TPT" && simulation.active;
          return (
            <li key={tag}>
              <button type="button" aria-pressed={tag === selectedSensor} onClick={() => onSelectSensor(tag)}>
                <span className={`instrument-status ${simulated ? "simulated" : status}`} aria-hidden="true" />
                <span><strong>{tag}</strong><small>{name}</small>{expanded && <small>{description}</small>}</span>
                <span className="instrument-value"><strong>{formatNumber(value)}{value != null && <small> bar</small>}</strong>
                  <small>{SENSOR_STATUS[status] || "Estado desconhecido"}{simulated ? " · simulação" : ""}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AlertPanel({ episode, index, simulation, compact = false }) {
  const events = simulation.visible.slice(compact ? -3 : -8).reverse();
  const alerts = alertsAt(episode, index);
  return (
    <section className="ops-panel">
      <PanelHeading title="Alertas e eventos" subtitle="Condição no instante do replay">
        <span className={`ops-count ${alerts.length ? "has-alerts" : ""}`} aria-label={`${alerts.length} alertas no instante`}>{alerts.length}</span>
      </PanelHeading>
      <ul className="ops-events">
        {alerts.map((alert) => <li key={alert.title}><i className={`event-icon ${alert.tone}`} aria-hidden="true">!</i><span><strong>{alert.title}</strong><small>{alert.detail}</small></span></li>)}
        {!alerts.length && <li><i className="event-icon ok" aria-hidden="true">✓</i><span><strong>Sem alertas no instante</strong><small>Diagnóstico experimental do P-TPT.</small></span></li>}
        {events.map((event, position) => (
          <li key={`${event.indice}-${position}`}>
            <i className={`event-icon ${event.tipo === "falha" ? "warn" : "ok"}`} aria-hidden="true">{event.tipo === "falha" ? "↯" : "↺"}</i>
            <span><strong>{event.tipo === "falha" ? failureLabel(event.modo) : "Leitura restabelecida"}</strong>
              <small>Simulação · {formatTime(episode.t[event.indice])}</small></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SignalComparison({ episode, index, simulation, playback, playbackControls = false }) {
  const reading = episode.leitura_bar[index];
  const estimate = episode.estimado_bar[index];
  const low = episode.inf_bar[index];
  const high = episode.sup_bar[index];
  const origin = episode.origem[index];
  const bandAvailable = [estimate, low, high].every(Number.isFinite);
  const span = bandAvailable ? (high - low) * 3 || 1 : null;
  const position = (value) => Math.max(0, Math.min(100, ((value - estimate) / span + 0.5) * 100));
  const difference = Number.isFinite(reading) && Number.isFinite(estimate) && estimate !== 0 ? (reading - estimate) / estimate * 100 : null;

  return (
    <section className="ops-panel">
      <PanelHeading title="Pressão apresentada" subtitle={simulation?.active && origin === "fisico" ? "Leitura simulada do canal físico" : PRESSURE_ORIGIN[origin]} />
      {playbackControls && playback && <ReplayControls {...playback} />}
      <div className="ops-pressure ops-mono">{formatNumber(episode.pressao_apresentada_bar[index], 3)} <small>bar</small></div>
      <dl className="ops-model-facts">
        <div><dt>Leitura P-TPT</dt><dd>{reading == null ? "Sem sinal" : `${formatNumber(reading, 3)} bar`}</dd></div>
        <div><dt>Estimativa calculada</dt><dd>{estimate == null ? "Indisponível" : `${formatNumber(estimate, 3)} bar`}</dd></div>
        <div><dt>Intervalo empírico</dt><dd>{bandAvailable ? `${formatNumber(low, 3)} a ${formatNumber(high, 3)} bar` : "Indisponível"}</dd></div>
      </dl>
      {bandAvailable && <div className="gbar" aria-hidden="true">
        <div className="gband" style={{ left: `${position(low)}%`, width: `${position(high) - position(low)}%` }} />
        <div className="gest" style={{ left: `${position(estimate)}%` }} />
        {reading != null && <div className="gread" style={{ left: `${position(reading)}%` }} />}
      </div>}
      {difference != null && <p className="muted small">Leitura vs. estimativa: {difference > 0 ? "+" : ""}{formatNumber(difference, 1)}%.</p>}
      {episode.fora_faixa[index] && <p className="muted small">Entradas fora da faixa observada no treino.</p>}
      {episode.incerteza_alta && <p className="muted small">Faixa de ±{formatNumber(episode.faixa_pct, 3)}% acima do critério experimental.</p>}
      <p className="muted small">{origin === "indisponivel" ? "Substituição experimental recusada neste ponto." : "A faixa descreve o erro observado na calibração."}</p>
    </section>
  );
}

export function SimulationPanel({ simulation, index, busy, mode, onMode, onToggle, error, compact = false }) {
  const latest = simulation.visible.at(-1);
  const detected = simulation.active && latest.alerta != null && index >= latest.alerta;
  return (
    <section className={`ops-panel simulation-panel${compact ? " compact" : ""}`}>
      <PanelHeading title="Simulação do P-TPT" subtitle="Cenários demonstrativos aplicados ao replay">
        <span className={`ops-chip ${simulation.active ? "warning" : ""}`}>{simulation.active ? "Em simulação" : "Replay histórico"}</span>
      </PanelHeading>
      <fieldset className="ops-scenarios" disabled={busy || simulation.active}>
        <legend>Tipo de falha simulada</legend>
        {FAILURE_MODES.map(([value, label]) => <label key={value}><input type="radio" name="failure-mode" value={value} checked={mode === value} onChange={() => onMode(value)} />{label}</label>)}
      </fieldset>
      <div className="ops-sim-action">
        <button type="button" className={`ops-button ${simulation.active ? "primary" : "danger"}`} disabled={busy} onClick={onToggle}>
          {busy ? "Aplicando…" : simulation.active ? "Restabelecer P-TPT" : "Simular falha"}
        </button>
        <p role="status">{simulation.active ? (detected
          ? `Alerta detectado em ${formatNumber(latest.atraso, 1)} min.`
          : "Nenhum alerta detectado até este instante.") : latest?.tipo === "retorno"
          ? "Leitura histórica restabelecida a partir deste instante."
          : "A falha começa no instante selecionado."}</p>
      </div>
      {error && <p className="erro" role="alert">{error}</p>}
      {simulation.events.length > simulation.visible.length && <p className="muted small">Uma nova ação a partir deste instante substitui os eventos posteriores.</p>}
    </section>
  );
}


// Guia explicativo e painel operacional seguem a disposição da interface anterior.
function InstrumentGuide() {
  return (
    <aside className="ops-panel ops-instrument-guide" aria-label="Guia do poço">
      <p className="eyebrow">GUIA DO POÇO</p>
      <PanelHeading title="Instrumentação" subtitle="Entenda os pontos de medição do sistema." />
      <div className="ops-guide-list">
        {INSTRUMENTS.map(({ tag, name, description }) => (
          <div className="ops-guide-item" key={tag}>
            <span className={`ops-guide-tag${tag === "P-TPT" ? " target" : ""}`}>{tag}</span>
            <strong>{name}</strong>
            <p>{description}</p>
            {tag === "P-TPT" && <small>Sensor alvo · P-TPT</small>}
          </div>
        ))}
      </div>
      <ul className="ops-guide-key">
        <li><i className="instrument-status" /> Normal / disponível</li>
        <li><i className="instrument-status sem_sinal" /> Sem sinal</li>
        <li><i className="instrument-status divergencia" /> Divergência</li>
        <li><i className="instrument-status virtual" /> Estimativa virtual</li>
      </ul>
      <p className="muted small">Geometria conceitual, sem escala.</p>
    </aside>
  );
}

export function OperationalLayout({ chartProps, simulationControls, preview = false, ...replayProps }) {
  return (
    <div className="ops-page-grid ops-classic-layout">
      <div className="ops-classic-top">
        <InstrumentGuide />
        <TwinPanel {...replayProps} preview={preview} playback={null} />
        <div className="ops-stack ops-classic-side">
          <SignalComparison {...replayProps} />
          <InstrumentPanel {...replayProps} />
        </div>
      </div>
      <PressureChart {...chartProps} controlsPosition="bottom" simulationControls={simulationControls} />
      <AlertPanel {...replayProps} />
    </div>
  );
}
