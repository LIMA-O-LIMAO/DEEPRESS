import { useEffect, useId, useRef, useState } from "react";
import { failureLabel, formatTime, INSTRUMENTS } from "./replayState.js";
import "./chat.css";

const modeLabel = (mode) => mode === "generativa"
  ? "IA generativa"
  : "Demonstração sem LLM";

function simulationHistoryText(events) {
  const lines = [
    "HISTÓRICO DE FALHAS SIMULADAS — EVENTOS REGISTRADOS",
    `Quantidade de falhas simuladas: ${events.length}.`,
  ];
  if (!events.length) {
    lines.push("Nenhuma falha simulada foi registrada nesta sessão.");
    return lines.join("\n");
  }
  events.forEach((event, index) => {
    lines.push(
      `${index + 1}. ${failureLabel(event.mode)} · início: ${formatTime(event.started_at)} · `
      + `restabelecimento: ${event.restored_at ? formatTime(event.restored_at) : "não registrado"}.`,
    );
  });
  return lines.join("\n");
}

export function SimulationHistory({ events = [] }) {
  const headingId = useId();
  return (
    <section className="ai-simulation-history" aria-labelledby={headingId}>
      <div>
        <p className="eyebrow">EVENTOS REGISTRADOS NO REPLAY</p>
        <h4 id={headingId}>Histórico de falhas simuladas</h4>
        <p className="muted">
          {events.length
            ? `${events.length} ${events.length === 1 ? "falha simulada registrada" : "falhas simuladas registradas"}.`
            : "Nenhuma falha simulada registrada nesta sessão."}
        </p>
      </div>
      {events.length > 0 && (
        <ol>
          {events.map((event, index) => (
            <li key={event.number ?? `${event.mode}-${event.started_at}-${index}`}>
              <strong>{failureLabel(event.mode)}</strong>
              <dl>
                <div><dt>Início</dt><dd><time dateTime={event.started_at}>{formatTime(event.started_at)}</time></dd></div>
                <div><dt>Restabelecimento</dt><dd>{event.restored_at
                  ? <time dateTime={event.restored_at}>{formatTime(event.restored_at)}</time>
                  : "Não registrado"}</dd></div>
              </dl>
            </li>
          ))}
        </ol>
      )}
      <small>Eventos de simulação do replay; não representam falhas físicas confirmadas.</small>
    </section>
  );
}

const welcomeMessage = {
  role: "assistant",
  content: "Olá! Posso explicar o que aparece na tela: o estado do P-TPT, a estimativa do modelo, os alertas e as métricas do poço. Também posso gerar relatórios em PDF, comparar poços e consultar o ranking histórico.",
  mode: null,
};

async function postJson(url, payload, signal) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof data.detail === "string" ? data.detail : "";
    throw new Error(detail || "Não foi possível concluir a solicitação de IA.");
  }
  return data;
}

export function AiModeNotice({ status }) {
  if (!status) {
    return <p className="ai-mode-notice" role="status">Verificando configuração da IA…</p>;
  }
  return status.configured ? (
    <p className="ai-mode-notice connected" role="status">
      IA generativa configurada · modelo {status.model}. A disponibilidade do provedor é confirmada em cada solicitação; respostas experimentais, sujeitas a erro.
    </p>
  ) : (
    <p className="ai-mode-notice" role="status">
      {status.error
        ? `Configuração do provedor inválida: ${status.error} `
        : "Modo demonstração: provedor de IA não configurado. "}
      O texto usa respostas-modelo locais, não um LLM; configure a chave no backend para ativar geração generativa.
    </p>
  );
}

export function ReportGenerator({ context, status, playing, playback }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestController = useRef(null);
  const simulationEventsKey = JSON.stringify(context.simulation_events ?? []);

  useEffect(() => {
    requestController.current?.abort();
    requestController.current = null;
    setResult(null);
    setError("");
    setBusy(false);
    return () => requestController.current?.abort();
  }, [
    context.well,
    context.episode_id,
    context.failure_mode,
    context.failure_index,
    context.current_index,
    simulationEventsKey,
  ]);

  async function generate() {
    setBusy(true);
    setError("");
    const controller = new AbortController();
    requestController.current = controller;
    try {
      const response = await postJson("/api/ai/report", context, controller.signal);
      if (requestController.current === controller) setResult(response);
    } catch (requestError) {
      if (requestError.name !== "AbortError" && requestController.current === controller) {
        setError(requestError.message);
      }
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        setBusy(false);
      }
    }
  }

  function download() {
    if (!result) return;
    const history = Array.isArray(result.simulation_history) ? result.simulation_history : [];
    const blob = new Blob(
      [`${result.content}\n\n${simulationHistoryText(history)}`],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `relatorio-deepress-${context.well}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="workspace-card ai-report-card">
      <div className="ai-section-heading">
        <div>
          <p className="eyebrow">ASSISTENTE EXPERIMENTAL</p>
          <h3>Relatório técnico com IA</h3>
          <p className="muted">
            Gera um resumo do teste do poço e da sessão selecionada, com limitações explícitas.
          </p>
        </div>
        <span className={`ai-mode-badge ${status?.configured ? "connected" : ""}`}>
          {status ? modeLabel(status.mode) : "Verificando…"}
        </span>
      </div>
      <AiModeNotice status={status} />
      <p className="ai-disclaimer">
        O texto é experimental e pode conter erros. Não é diagnóstico, recomendação operacional
        nem instrumento de segurança. A geração usa métricas resumidas, sem enviar a série temporal bruta.
      </p>
      <div className="ai-actions">
        <button
          type="button"
          className="ai-primary-button"
          onClick={generate}
          disabled={busy || playing}
        >
          {busy ? "Gerando relatório…" : result ? "Gerar novamente" : "Gerar relatório"}
        </button>
        {playing && <span className="muted small">Pause o replay para gerar um relatório de um instante fixo.</span>}
        {result && (
          <button type="button" className="secondary-button" onClick={download}>
            Baixar .txt
          </button>
        )}
      </div>
      {error && <p className="ai-error" role="alert">{error}</p>}
      {result && (
        <div className="ai-result" aria-live="polite">
          <div className="ai-result-meta">
            <strong>{modeLabel(result.mode)}</strong>
            {result.model && <span>Modelo: {result.model}</span>}
          </div>
          <pre>{result.content}</pre>
          <SimulationHistory events={result.simulation_history ?? []} />
        </div>
      )}
    </section>
  );
}

export function ReliabilityAnalysis({ context, metrics, ep, index, status, playing }) {
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestController = useRef(null);
  const format = (value, digits = 2) => (
    value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(digits)
  );
  const currentStatus = ep.status[index];
  const currentOrigin = ep.origem[index];
  const originLabel = currentOrigin === "fisico"
    ? "Leitura histórica disponível"
    : currentOrigin === "virtual"
      ? "Estimativa virtual experimental em uso"
      : "Estimativa indisponível pelos critérios atuais";

  useEffect(() => {
    requestController.current?.abort();
    requestController.current = null;
    setAnalysis(null);
    setError("");
    setBusy(false);
    return () => requestController.current?.abort();
  }, [
    context.well,
    context.episode_id,
    context.failure_mode,
    context.failure_index,
    context.current_index,
  ]);

  async function generate() {
    setBusy(true);
    setError("");
    const controller = new AbortController();
    requestController.current = controller;
    try {
      const response = await postJson("/api/ai/reliability", context, controller.signal);
      if (requestController.current === controller) setAnalysis(response);
    } catch (requestError) {
      if (requestError.name !== "AbortError" && requestController.current === controller) {
        setError(requestError.message);
      }
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section className="card reliability-panel" aria-labelledby="reliability-title">
      <div className="ai-section-heading">
        <div>
          <p className="eyebrow">EVIDÊNCIA DO TESTE · EXPERIMENTAL</p>
          <h3 id="reliability-title">Confiabilidade observada</h3>
          <p className="muted">
            Métricas do teste cronológico independente e condição da estimativa no instante atual.
          </p>
        </div>
        <span className={`ai-mode-badge ${status?.configured ? "connected" : ""}`}>
          {status ? modeLabel(status.mode) : "Verificando…"}
        </span>
      </div>
      <div className="reliability-grid">
        <article className="reliability-metric">
          <span>MAE no teste</span>
          <strong>{format(metrics.mae_bar, 4)} bar</strong>
          <small>Erro absoluto médio observado</small>
        </article>
        <article className="reliability-metric">
          <span>Cobertura empírica</span>
          <strong>{format(metrics.cobertura_pct, 1)}%</strong>
          <small>Teste observado · alvo nominal 90%</small>
        </article>
        <article className="reliability-metric">
          <span>Estimativas calculáveis</span>
          <strong>{format(metrics.estimativas_pct, 1)}%</strong>
          <small>Antes dos critérios de recusa</small>
        </article>
        <article className="reliability-metric">
          <span>Faixa empírica</span>
          <strong>±{format(metrics.faixa_pct, 3)}%</strong>
          <small>Calibrada para este poço</small>
        </article>
      </div>
      <div className="reliability-current">
        <strong>Instante selecionado</strong>
        <span>{originLabel} · estado: {currentStatus}</span>
        <span>
          {ep.fora_faixa[index]
            ? "Há entrada fora dos extremos observados no treino."
            : "Entradas dentro dos extremos observados no treino."}
          {" "}
          {ep.incerteza_alta
            ? `Faixa acima do critério experimental de 15% (${format(ep.faixa_pct, 3)}%).`
            : `Faixa dentro do critério experimental de 15% (${format(ep.faixa_pct, 3)}%).`}
        </span>
      </div>
      <p className="ai-disclaimer">
        Cobertura é uma proporção observada nesse teste, não uma probabilidade futura, nota de aprovação
        ou limite de segurança. Os resultados não validam operação em tempo real.
      </p>
      <div className="ai-actions">
        <button
          type="button"
          className="ai-primary-button"
          onClick={generate}
          disabled={busy || playing}
        >
          {busy
            ? "Analisando…"
            : status?.configured
              ? "Analisar confiabilidade com IA"
              : "Ver análise demonstrativa"}
        </button>
        {playing && <span className="muted small">Pause o replay para analisar um instante fixo.</span>}
      </div>
      {error && <p className="ai-error" role="alert">{error}</p>}
      {analysis && (
        <div className="ai-result" aria-live="polite">
          <div className="ai-result-meta">
            <strong>{modeLabel(analysis.mode)}</strong>
            {analysis.model && <span>Modelo: {analysis.model}</span>}
          </div>
          <pre>{analysis.content}</pre>
        </div>
      )}
    </section>
  );
}

const CHAT_LIMIT = 1000;
const boundChatText = (text) => Array.from(text).slice(0, CHAT_LIMIT).join("");
const ANSWER_SOURCES = {
  local: "Resposta local",
  provider: "IA generativa",
  fallback: "Resposta local de contingência",
  topic: "Orientação do protótipo",
};

async function downloadChatPdf(report) {
  const response = await fetch("/api/relatorio/pdf", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ relatorio: report }),
  });
  if (!response.ok) throw new Error("Não foi possível gerar o PDF deste relatório.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `${report.arquivo || "relatorio"}.pdf`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ChatMessage({ message }) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  async function baixar() {
    if (pdfBusy) return;
    setPdfBusy(true); setPdfError("");
    try { await downloadChatPdf(message.relatorio); }
    catch (error) { setPdfError(error.message); }
    finally { setPdfBusy(false); }
  }
  const { evidence } = message;
  const source = Object.hasOwn(ANSWER_SOURCES, message.answerSource)
    ? ANSWER_SOURCES[message.answerSource] : message.mode ? modeLabel(message.mode) : "";
  return (
    <article className={`ai-message ${message.role}`}>
      <p>{message.content}</p>
      {message.relatorio?.origem_benchmark && <small className="chat-benchmark-note">{message.relatorio.origem_benchmark}</small>}
      {message.relatorio && <button type="button" className="chat-pdf" disabled={pdfBusy} onClick={baixar}>{pdfBusy ? "Gerando PDF…" : "Baixar PDF"}</button>}
      {pdfError && <small role="alert" className="chat-pdf-error">{pdfError}</small>}
      {source && <small>{source}{message.model ? ` · ${message.model}` : ""}</small>}
      {evidence && (
        <small title={[evidence.source, evidence.episode_id].filter(Boolean).join(" · ")}>
          {["Consulta", evidence.well, evidence.selected_sensor, evidence.timestamp && formatTime(evidence.timestamp), evidence.scenario].filter(Boolean).join(" · ")}
        </small>
      )}
    </article>
  );
}

export function ChatAssistant({ context, status, selectedSensor, timestamp }) {
  const panelId = useId();
  const composerId = useId();
  const [open, setOpen] = useState(false);
  const [greetingVisible, setGreetingVisible] = useState(true);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState([welcomeMessage]);
  const [pending, setPending] = useState(null);
  const messageList = useRef(null);
  const composer = useRef(null);
  const launcher = useRef(null);
  const requestController = useRef(null);
  const sensor = INSTRUMENTS.some(({ tag }) => tag === selectedSensor) ? selectedSensor : "P-TPT";
  const scenario = context.failure_mode ? failureLabel(context.failure_mode) : "Replay histórico";
  const previousSuggestions = messages.at(-1).followUps;
  const suggestions = previousSuggestions?.length ? previousSuggestions : [
    sensor === "P-TPT" ? "Qual é a pressão apresentada do P-TPT?" : `Qual é a leitura de ${sensor}?`,
    "Como interpretar a faixa de incerteza?",
    "O que acontece quando o P-TPT perde sinal?",
  ];
  const mode = status == null ? "Verificando modo do assistente…" : (status.chat_configured || status.configured)
    ? "IA generativa configurada" : "Modo demonstração · respostas locais";

  useEffect(() => {
    requestController.current?.abort();
    requestController.current = null;
    setMessages([welcomeMessage]);
    setPending(null);
    setError("");
    setQuestion("");
    setBusy(false);
    return () => {
      requestController.current?.abort();
      requestController.current = null;
    };
  }, [context.well, context.episode_id, context.failure_mode, context.failure_index]);

  useEffect(() => {
    if (open) composer.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    const list = messageList.current;
    if (open && list) list.scrollTop = list.scrollHeight;
  }, [open, messages, pending, busy]);

  function toggleChat() {
    if (open) launcher.current?.focus({ preventScroll: true });
    setOpen(!open);
    setGreetingVisible(false);
  }

  async function sendRequest(request) {
    if (requestController.current) return;
    const controller = new AbortController();
    requestController.current = controller;
    setPending(request);
    setError("");
    setBusy(true);
    composer.current?.focus({ preventScroll: true });

    try {
      const response = await postJson(request.url, request.payload, controller.signal);
      if (requestController.current !== controller) return;
      if (typeof response.content !== "string" || !response.content.trim()) {
        throw new Error("O assistente retornou uma resposta vazia. Tente novamente.");
      }
      const followUps = Array.isArray(response.follow_ups)
        ? [...new Set(response.follow_ups.filter((item) => typeof item === "string").map((item) => item.trim()))]
          .filter((item) => item && item.length <= CHAT_LIMIT).slice(0, 3)
        : [];
      const content = request.url === "/api/ai/report" && Array.isArray(response.simulation_history)
        ? `${response.content}\n\n${simulationHistoryText(response.simulation_history)}`
        : response.content;
      setMessages((current) => [
        ...current,
        { role: "user", content: request.userText },
        { role: "assistant", content, mode: response.mode, model: response.model, answerSource: response.answer_source,
          evidence: { ...request.evidence, ...response.evidence }, followUps, relatorio: response.relatorio || null },
      ]);
      setPending(null);
    } catch (requestError) {
      if (requestError.name !== "AbortError" && requestController.current === controller) {
        setError(requestError.message);
      }
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        setBusy(false);
      }
    }
  }

  function send(text) {
    const clean = text.trim();
    if (!clean || requestController.current) return;
    const history = messages.slice(1).slice(-8).map(({ role, content }) => ({ role, content: boundChatText(content) }));
    setQuestion("");
    sendRequest({
      url: "/api/chat",
      userText: clean,
      payload: { ...context, selected_sensor: sensor, question: boundChatText(clean), history },
      evidence: { timestamp, scenario, well: context.well, episode_id: context.episode_id, selected_sensor: sensor },
    });
  }

  function runAction(action) {
    if (requestController.current) return;
    sendRequest({
      url: action.url,
      userText: action.label,
      payload: context,
      evidence: { timestamp, scenario, well: context.well, episode_id: context.episode_id, selected_sensor: sensor },
    });
  }

  return (
    <div className={`ai-chat ${open ? "open" : ""}`} onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        toggleChat();
      }
    }}>
      {greetingVisible && !open && (
        <aside className="ai-welcome-popover" role="status" aria-live="polite">
          <button
            type="button"
            className="ai-welcome-dismiss"
            onClick={() => setGreetingVisible(false)}
            aria-label="Dispensar mensagem de boas-vindas"
          >
            ×
          </button>
          <strong>Assistente DEEPRESS</strong>
          <p>{welcomeMessage.content}</p>
          <button
            type="button"
            className="ai-welcome-action"
            onClick={toggleChat}
          >
            Fazer uma pergunta
          </button>
        </aside>
      )}
      {open && (
        <section className="ai-chat-panel" id={panelId} aria-label="Chat com o assistente DEEPRESS">
          <header className="ai-chat-header">
            <div>
              <strong>Assistente DEEPRESS</strong>
              <small>{mode}</small>
            </div>
            <button type="button" className="ai-chat-close" onClick={toggleChat} aria-label="Fechar chat">×</button>
          </header>
          <div className="ai-chat-context" aria-label="Contexto atual da consulta">
            <strong>{context.well} · {sensor}</strong>
            <span>{scenario}{timestamp ? ` · ${formatTime(timestamp)}` : ""}</span>
          </div>
          <div ref={messageList} className="ai-chat-messages" role="log" aria-label="Conversa" aria-busy={busy}>
            {messages.map((message, index) => (
              <ChatMessage message={message} key={`${index}-${message.role}`} />
            ))}
            {pending && <ChatMessage message={{ role: "user", content: pending.userText }} />}
            {!busy && !error && <>
              <div className="ai-chat-suggestions" role="group" aria-label="Perguntas sugeridas">
                {suggestions.map((item) => <button type="button" key={item} onClick={() => send(item)}>{item}</button>)}
              </div>
              <div className="ai-chat-actions" role="group" aria-label="Ações do assistente">
                <button type="button" onClick={() => send("Gerar relatório deste poço")}>Relatório do poço · PDF</button>
                <button type="button" onClick={() => send("Comparativo geral dos poços")}>Ranking geral · PDF</button>
                <button type="button" onClick={() => { setQuestion("Compare o poço " + context.well.replace("WELL-", "") + " com o poço "); composer.current?.focus(); }}>Comparar poços</button>
                <button type="button" onClick={() => runAction({ label: "Gerar relatório técnico da sessão", url: "/api/ai/report" })}>Relatório da sessão</button>
                <button type="button" onClick={() => runAction({ label: "Analisar confiabilidade", url: "/api/ai/reliability" })}>Analisar confiabilidade</button>
              </div>
            </>}
          </div>
          {busy && <p className="ai-chat-wait" role="status">Consultando o contexto da pergunta…</p>}
          {error && pending && <div className="ai-chat-retry"><p className="ai-error ai-chat-error" role="alert">{error}</p>
            <button type="button" className="secondary-button" onClick={() => sendRequest(pending)}>Tentar novamente</button>
          </div>}
          <p className="ai-chat-disclaimer">
            Dados históricos e falhas simuladas. Não substitui procedimentos, especialista ou sistemas de segurança.
          </p>
          <form className="ai-chat-form" onSubmit={(event) => { event.preventDefault(); send(question); }}>
            <label className="sr-only" htmlFor={composerId}>Sua pergunta</label>
            <textarea
              ref={composer}
              id={composerId}
              maxLength={CHAT_LIMIT}
              rows={2}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  send(question);
                }
              }}
              placeholder={status?.configured
                ? "Pergunte sobre o poço ou tire uma dúvida geral…"
                : "Pergunte sobre o poço, pressão ou simulação…"}
            />
            <button type="submit" className="ai-primary-button" disabled={busy || !question.trim()}>
              {busy ? "…" : "Enviar"}
            </button>
          </form>
        </section>
      )}
      <button
        ref={launcher}
        type="button"
        className="ai-chat-launcher"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? "Fechar assistente de IA" : "Abrir chat com IA"}
        onClick={toggleChat}
      >
        <span aria-hidden="true" className="chat-ia-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4"/><path d="M5 20c2-4 5-5 7-5s5 1 7 5"/></svg></span>
        <span>{open ? "Fechar IA" : "IA · Tirar dúvidas"}</span>
      </button>
    </div>
  );
}
