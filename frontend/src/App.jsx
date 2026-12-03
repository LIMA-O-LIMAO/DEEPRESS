import { useEffect, useRef, useState } from "react";
import Sidebar from "./Navigation.jsx";
import { ChatAssistant, ReliabilityAnalysis, ReportGenerator } from "./AiFeatures.jsx";
import { OperationalLayout, TwinPanel } from "./ReplayPanels.jsx";
import { DataPage, EpisodesPage, OverviewPage, ParametersPage, ReportsPage, WellsPage } from "./WorkspacePages.jsx";
import { alertTransitionsBetween, eventsThrough, failureLabel, formatTime, spliceReplay } from "./replayState.js";
import { playAlertTone } from "./alertSound.js";

const PAGE_INFO = {
  overview: ["Operação", "Visão operacional", "Acompanhe as pressões, a instrumentação e a condição do sensor virtual no replay do poço."],
  wells: ["Inteligência e análise", "Poços", "Selecione um poço histórico da amostra Petrobras 3W."],
  monitoring: ["Operação", "Monitoramento do poço", "Inspecione a pressão da árvore submarina e os sinais redundantes."],
  twin: ["Operação", "Gêmeo digital 3D", "Explore a geometria conceitual e inspecione os instrumentos no instante do replay."],
  episodes: ["Inteligência e análise", "Sessões", "Escolha um recorte cronológico do conjunto de teste."],
  reports: ["Inteligência e análise", "Relatórios", "Desempenho observado no teste independente do poço selecionado."],
  data: ["Sistema", "Dados e fontes", "Origem, escopo e limites dos dados da demonstração."],
  parameters: ["Sistema", "Parâmetros", "Configuração informativa do modelo e critérios experimentais."],
};

function readPage() {
  const requested = window.location.hash.replace(/^#\/?/, "");
  if (requested === "instrumentation" || requested === "intelligence") return "monitoring";
  return Object.hasOwn(PAGE_INFO, requested) ? requested : "overview";
}

async function get(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function ContextHeader({ page, well, wells, onSelectWell, connection, lastReceived, notifications, alertSoundEnabled, onToggleAlertSound, alertSoundError }) {
  const [group, title] = PAGE_INFO[page];
  return (
    <div className="ops-topbar">
      <div className="ops-breadcrumb"><span>{group}</span><span aria-hidden="true">/</span><strong>{title}</strong></div>
      <div className="ops-topbar-actions">
        <label className="ops-well-select"><span>Poço</span>
          <select aria-label="Poço monitorado" value={well || ""} disabled={!wells.length} onChange={(event) => onSelectWell(event.target.value)}>
            {!wells.length && <option value="">Aguardando dados</option>}
            {wells.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <span className={`connection-status ${connection}`} title={lastReceived ? `Sessão recebida às ${lastReceived}` : undefined}>
          <i aria-hidden="true" />{connection === "online" ? "API conectada" : connection === "offline" ? "Sem conexão" : "Conectando…"}
        </span>
        <details className="ops-popover">
          <summary aria-label={`Notificações do replay: ${notifications.length}`} title="Alertas do replay">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-9 12a3 3 0 0 0 6 0" /></svg>
            {notifications.length > 0 && <span className="notification-count">{notifications.length}</span>}
          </summary>
          <div className="ops-popover-body"><strong>Alertas do replay</strong>
            {notifications.length ? (
              <ul className="notification-list" aria-label="Notificações desta sessão">
                {notifications.slice().reverse().map((notification) => (
                  <li key={notification.id}>
                    <strong>{notification.title}</strong>
                    {notification.simulationMode && <small>Simulação: {failureLabel(notification.simulationMode)}</small>}
                    <p>{notification.detail}</p>
                    <small>{notification.well} · {notification.episodeId} · {formatTime(notification.timestamp)}</small>
                  </li>
                ))}
              </ul>
            ) : <p>Sem notificações nesta sessão.</p>}
            <button type="button" className="notification-sound-toggle" aria-pressed={alertSoundEnabled} onClick={onToggleAlertSound}>
              {alertSoundEnabled ? "Silenciar sinal sonoro" : "Ativar sinal sonoro"}
            </button>
            {alertSoundError && <p className="notification-sound-error" role="alert">{alertSoundError}</p>}
            <a href="#/monitoring" onClick={(event) => event.currentTarget.closest("details").open = false}>Abrir monitoramento</a>
          </div>
        </details>
        <details className="ops-popover profile-popover">
          <summary aria-label="Perfil demonstrativo" title="Perfil demonstrativo"><span className="profile-avatar" aria-hidden="true">EP</span></summary>
          <div className="ops-popover-body"><strong>Eng. de produção</strong><p>Perfil ilustrativo · ambiente demonstrativo</p></div>
        </details>
      </div>
    </div>
  );
}

function DataContext({ episodes, id, episode, index, onSelectEpisode, showReference, onShowReference, lastReceived }) {
  return (
    <section className="ops-context" aria-label="Contexto dos dados">
      <label className="ops-episode-select">Sessão histórica
        <select value={id || ""} onChange={(event) => onSelectEpisode(event.target.value)} disabled={!episodes.length}>
          {!episodes.length && <option value="">Sem sessões</option>}
          {episodes.map((item, position) => <option key={item.id} value={item.id}>Sessão {position + 1} · {formatTime(item.inicio)}</option>)}
        </select>
      </label>
      {episode && <div className="ops-context-date"><span>Instante histórico</span><time dateTime={episode.t[index]} className="ops-mono">{formatTime(episode.t[index])}</time></div>}
      {lastReceived && <div className="ops-context-date"><span>Recebido às</span><span className="ops-mono">{lastReceived}</span></div>}
      {onShowReference && <label className="ops-checkbox"><input type="checkbox" checked={showReference} onChange={(event) => onShowReference(event.target.checked)} /> Referência para validação</label>}
    </section>
  );
}

function LoadingState({ error, onRetry }) {
  if (error) return <section className="ops-panel ops-load-state"><h2>Dados indisponíveis</h2><p role="alert">{error}</p><button type="button" className="ops-button" onClick={onRetry}>Tentar novamente</button></section>;
  return <section className="ops-panel ops-load-state" aria-busy="true"><p role="status">Carregando dados históricos e modelo do poço…</p><div className="ops-skeleton" aria-hidden="true"><span /><span /><span /></div></section>;
}

export default function App() {
  const [metrics, setMetrics] = useState(null);
  const [wells, setWells] = useState([]);
  const [well, setWell] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [id, setId] = useState(null);
  const [episode, setEpisode] = useState(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [events, setEvents] = useState([]);
  const [mode, setMode] = useState("desconexao");
  const [busy, setBusy] = useState(false);
  const [simulationError, setSimulationError] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [selectedSensor, setSelectedSensor] = useState("P-TPT");
  const [showReference, setShowReference] = useState(false);
  const [page, setPage] = useState(readPage);
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => window.matchMedia("(max-width: 760px)").matches);
  const [connection, setConnection] = useState("pending");
  const [lastReceived, setLastReceived] = useState(null);
  const [aiStatus, setAiStatus] = useState(null);
  const [alertSoundEnabled, setAlertSoundEnabled] = useState(false);
  const [alertSoundError, setAlertSoundError] = useState("");
  const [notifications, setNotifications] = useState([]);
  const original = useRef(null);
  const actionController = useRef(null);
  const main = useRef(null);
  const audioContext = useRef(null);
  const notificationCursor = useRef({ replayKey: null, episode: null, index: -1 });
  const seenNotificationIds = useRef(new Set());
  const simulationRun = useRef(0);

  useEffect(() => {
    const syncPage = () => {
      setPage(readPage());
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", syncPage);
    return () => window.removeEventListener("hashchange", syncPage);
  }, []);

  useEffect(() => {
    document.title = `DEEPRESS | ${PAGE_INFO[page][1]}`;
  }, [page]);

  useEffect(() => {
    const controller = new AbortController();
    const ping = () => get("/api/health", controller.signal)
      .then(() => { if (!controller.signal.aborted) setConnection("online"); })
      .catch(() => { if (!controller.signal.aborted) setConnection("offline"); });
    const offline = () => setConnection("offline");
    ping();
    window.addEventListener("online", ping);
    window.addEventListener("offline", offline);
    const interval = window.setInterval(ping, 30000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("online", ping);
      window.removeEventListener("offline", offline);
    };
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    get("/api/wells", controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setWells(data.pocos);
      setWell((current) => data.pocos.includes(current) ? current : data.default);
      if (!data.default) setError("Nenhum poço com histórico elegível.");
    }).catch(() => {
      if (!controller.signal.aborted) setError("A API local está indisponível. Inicie o serviço FastAPI e tente novamente.");
    });
    get("/api/ai/status", controller.signal).then((status) => {
      if (!controller.signal.aborted) setAiStatus(status);
    }).catch(() => {
      if (!controller.signal.aborted) setAiStatus({ configured: false, mode: "demonstracao", model: null });
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!well) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ well });
    Promise.all([get(`/api/metrics?${query}`, controller.signal), get(`/api/episodes?${query}`, controller.signal)])
      .then(([modelMetrics, availableEpisodes]) => {
        if (controller.signal.aborted) return;
        setMetrics(modelMetrics);
        setEpisodes(availableEpisodes);
        setId((current) => availableEpisodes.some((item) => item.id === current) ? current : availableEpisodes[0]?.id ?? null);
        if (!availableEpisodes.length) setError("Nenhuma sessão de teste elegível para este poço.");
      }).catch(() => {
        if (!controller.signal.aborted) setError("Não foi possível carregar as métricas e as sessões deste poço.");
      });
    return () => controller.abort();
  }, [well, attempt]);

  useEffect(() => {
    if (!id || !well) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ well, modo: "nenhum" });
    get(`/api/episodes/${encodeURIComponent(id)}?${query}`, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      if (!data.t?.length) throw new Error("Sessão vazia");
      original.current = data;
      setEpisode(data);
      setLastReceived(new Date().toLocaleTimeString("pt-BR"));
      setError(null);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Não foi possível carregar a sessão selecionada.");
    });
    return () => controller.abort();
  }, [id, well, attempt]);

  useEffect(() => () => actionController.current?.abort(), []);

  useEffect(() => () => {
    if (audioContext.current && audioContext.current.state !== "closed") {
      void audioContext.current.close();
    }
  }, []);

  const length = episode?.t.length ?? 0;
  useEffect(() => {
    if (!playing || !length) return;
    const timer = window.setInterval(() => setIndex((current) => Math.min(current + 2, length - 1)), 60);
    return () => window.clearInterval(timer);
  }, [playing, length]);

  useEffect(() => {
    if (length && index === length - 1) setPlaying(false);
  }, [index, length]);

  function clearReplay() {
    actionController.current?.abort();
    actionController.current = null;
    original.current = null;
    setEpisode(null);
    setLastReceived(null);
    resetReplay();
    setSelectedSensor("P-TPT");
    setError(null);
  }

  function selectWell(next) {
    if (next === well) return;
    clearReplay();
    setMetrics(null);
    setEpisodes([]);
    setId(null);
    setWell(next);
  }

  function selectEpisode(next) {
    if (next === id) return;
    clearReplay();
    setId(next);
  }

  function resetReplay() {
    setEpisode(original.current);
    setEvents([]);
    setPlaying(false);
    setIndex(0);
    setBusy(false);
    setSimulationError(null);
  }

  function retry() {
    clearReplay();
    setAttempt((current) => current + 1);
  }

  function selectTime(next) {
    if (busy || !Number.isInteger(next) || next < 0 || next >= length) return;
    setPlaying(false);
    setIndex(next);
  }

  function togglePlayback() {
    if (busy) return;
    if (playing) setPlaying(false);
    else {
      if (index >= length - 1) setIndex(0);
      setPlaying(true);
    }
  }

  const visible = eventsThrough(events, index);
  const latest = visible.at(-1);
  const active = latest?.tipo === "falha";
  const simulation = {
    active, visible, events,
    label: active ? failureLabel(latest.modo) : null,
    time: active ? episode?.t[latest.indice] : null,
  };

  async function toggleSimulation() {
    if (!episode || busy || !original.current) return;
    setSimulationError(null);
    if (active) {
      setEpisode(spliceReplay(episode, original.current, index));
      setEvents([...visible, { tipo: "retorno", indice: index }]);
      return;
    }
    const resume = playing;
    const controller = new AbortController();
    actionController.current = controller;
    setBusy(true);
    setPlaying(false);
    try {
      const query = new URLSearchParams({ well, modo: mode, indice: String(index) });
      const replay = await get(`/api/episodes/${encodeURIComponent(id)}?${query}`, controller.signal);
      if (actionController.current !== controller || controller.signal.aborted) return;
      simulationRun.current += 1;
      setEpisode(spliceReplay(episode, replay, index));
      setEvents([...visible, { tipo: "falha", indice: index, modo: mode, alerta: replay.primeiro_alerta_em, atraso: replay.atraso_alerta_min }]);
      setLastReceived(new Date().toLocaleTimeString("pt-BR"));
      // Após aplicar a falha, continua o replay a partir do instante escolhido.
      // No fim da sessão, o botão Reproduzir permite iniciar outra reprodução.
      setPlaying(index < length - 1);
    } catch {
      if (actionController.current === controller && !controller.signal.aborted) {
        setSimulationError("Não foi possível aplicar a simulação. Tente novamente.");
        setPlaying(resume);
      }
    } finally {
      if (actionController.current === controller) {
        actionController.current = null;
        setBusy(false);
      }
    }
  }

  const [group, title, subtitle] = PAGE_INFO[page];
  const replayKey = episode ? `${well}:${id}` : null;
  useEffect(() => {
    if (!replayKey) {
      notificationCursor.current = { replayKey: null, episode: null, index: -1 };
      return;
    }

    const previous = notificationCursor.current;
    let start;
    if (previous.replayKey !== replayKey) {
      start = 0;
    } else if (previous.episode !== episode) {
      start = index;
    } else if (index > previous.index) {
      start = previous.index + 1;
    } else {
      notificationCursor.current = { replayKey, episode, index };
      return;
    }

    const transitions = alertTransitionsBetween(episode, start, index);
    const newNotifications = [];
    for (const alert of transitions) {
      const notificationId = `${replayKey}:${simulationRun.current}:${alert.index}:${alert.title}`;
      if (seenNotificationIds.current.has(notificationId)) continue;
      seenNotificationIds.current.add(notificationId);
      const event = eventsThrough(events, alert.index).at(-1);
      newNotifications.push({
        ...alert,
        id: notificationId,
        well,
        episodeId: id,
        timestamp: episode.t[alert.index],
        simulationMode: event?.tipo === "falha" ? event.modo : null,
      });
    }

    notificationCursor.current = { replayKey, episode, index };
    if (newNotifications.length) {
      setNotifications((current) => [...current, ...newNotifications]);
      if (alertSoundEnabled) playAlertTone(audioContext.current);
    }
  }, [alertSoundEnabled, episode, events, id, index, replayKey, well]);

  async function toggleAlertSound() {
    setAlertSoundError("");
    if (alertSoundEnabled) {
      setAlertSoundEnabled(false);
      return;
    }
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      setAlertSoundError("Este navegador não oferece suporte a áudio de alerta.");
      return;
    }
    try {
      audioContext.current ??= new AudioContextConstructor();
      await audioContext.current.resume();
      setAlertSoundEnabled(true);
    } catch {
      setAlertSoundError("Não foi possível ativar o som. Verifique as permissões de áudio do navegador.");
    }
  }
  const context = {
    well, episode_id: id,
    failure_mode: active ? latest.modo : null,
    failure_index: active ? latest.indice : null,
    current_index: index,
    simulation_events: events.map(({ tipo, indice, modo }) => ({ tipo, indice, modo: modo ?? null })),
  };
  const playback = { episode, index, busy, playing, onToggle: togglePlayback, onSeek: selectTime, onReset: resetReplay };
  const replayProps = { episode, index, selectedSensor, onSelectSensor: setSelectedSensor, onSelectTime: selectTime, simulation, playback };
  const chartProps = { ...replayProps, onSeek: selectTime, showReference, busy };
  const simulationControls = { simulation, index, busy, mode, onMode: setMode, onToggle: toggleSimulation, error: simulationError };
  const reliability = episode && metrics && <ReliabilityAnalysis context={context} metrics={metrics} ep={episode} index={index} status={aiStatus} playing={playing} />;
  const canRender = page === "wells" ? wells.length > 0
    : page === "episodes" ? metrics != null
    : ["parameters", "data", "reports"].includes(page) ? metrics != null
    : Boolean(episode && metrics);
  const withReplay = canRender && episode && ["overview", "monitoring", "twin", "reports"].includes(page);
  const withChart = ["overview", "monitoring"].includes(page);

  return (
    <div className={`app-shell ${darkMode ? "theme-dark" : ""}`}>
      <Sidebar activePage={page} darkMode={darkMode} onToggleTheme={() => setDarkMode((value) => !value)}
        collapsed={sidebarCollapsed} onToggleCollapse={() => setSidebarCollapsed((value) => !value)} />
      <main className="workspace" id="workspace" ref={main} tabIndex={-1}>
        <ContextHeader page={page} well={well} wells={wells} onSelectWell={selectWell} connection={connection} lastReceived={lastReceived} notifications={notifications}
          alertSoundEnabled={alertSoundEnabled} onToggleAlertSound={toggleAlertSound} alertSoundError={alertSoundError} />
        <div className="wrap ops-wrap">
          <header className="ops-page-header">
            <div><p className="eyebrow">{group}</p><h1>{title}</h1><p className="sub">{subtitle}</p></div>
            <span className={`ops-chip ${active ? "warning" : ""}`}><i aria-hidden="true" />{active ? "Falha simulada ativa" : "Replay histórico · 3W"}</span>
          </header>
          {!canRender && <LoadingState error={error} onRetry={retry} />}
          {canRender && error && <LoadingState error={error} onRetry={retry} />}
          {withReplay && <>
            <DataContext episodes={episodes} id={id} episode={episode} index={index} lastReceived={lastReceived}
              onSelectEpisode={selectEpisode} showReference={showReference} onShowReference={withChart ? setShowReference : null} />
          </>}
          {canRender && page === "overview" && <OverviewPage {...replayProps} metrics={metrics} chartProps={chartProps} simulationControls={simulationControls} />}
          {canRender && page === "monitoring" && (
            <div className="ops-page-grid">
              <OperationalLayout {...replayProps} chartProps={chartProps} simulationControls={simulationControls} preview />
              {reliability}
            </div>
          )}
          {canRender && page === "twin" && (
            <div className="ops-page-grid ops-twin-only">
              <TwinPanel {...replayProps} />
            </div>
          )}
          {canRender && page === "wells" && <WellsPage wells={wells} selectedWell={well} onSelectWell={selectWell} />}
          {canRender && page === "episodes" && <EpisodesPage well={well} episodes={episodes} selectedId={id} onSelectEpisode={(next) => { selectEpisode(next); window.location.hash = "#/monitoring"; }} />}
          {canRender && page === "reports" && <div className="ops-page-grid"><ReportsPage metrics={metrics} well={well} />
            {episode && <ReportGenerator context={context} status={aiStatus} playing={playing} playback={playback} />}</div>}
          {canRender && page === "data" && <DataPage metrics={metrics} wells={wells} />}
          {canRender && page === "parameters" && <ParametersPage metrics={metrics} />}
        </div>
      </main>
      {episode && <ChatAssistant context={context} status={aiStatus} selectedSensor={selectedSensor} timestamp={episode.t[index]} />}
    </div>
  );
}
