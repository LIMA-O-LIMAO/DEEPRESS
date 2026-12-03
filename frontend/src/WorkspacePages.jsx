import { PanelHeading, OperationalLayout } from "./ReplayPanels.jsx";
import { formatNumber, formatTime } from "./replayState.js";

const dateLabel = (value) => value
  ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`
  : "—";

function Metric({ label, value, detail }) {
  return (
    <article className="workspace-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="section-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        <p className="muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function OverviewPage({ episode, index, metrics, chartProps, simulationControls, ...props }) {
  return (
    <div className="ops-page-grid command-dashboard">
      <OperationalLayout {...props} episode={episode} index={index} chartProps={chartProps} simulationControls={simulationControls} preview />
        <section className="ops-panel ops-evidence">
          <PanelHeading title="Confiabilidade do modelo" subtitle="Teste cronológico independente" />
          <dl className="ops-model-facts">
            <div><dt>MAE</dt><dd>{formatNumber(metrics.mae_bar, 4)} bar</dd></div>
            <div><dt>MAPE</dt><dd>{formatNumber(metrics.mape_pct, 3)}%</dd></div>
            <div><dt>R²</dt><dd>{formatNumber(metrics.r2, 4)}</dd></div>
            <div><dt>Cobertura empírica</dt><dd>{formatNumber(metrics.cobertura_pct, 1)}%</dd></div>
            <div><dt>Estimativas calculáveis</dt><dd>{formatNumber(metrics.estimativas_pct, 1)}%</dd></div>
            <div><dt>Amostras de teste</dt><dd>{formatNumber(metrics.teste, 0)}</dd></div>
          </dl>
          <a className="ops-text-link" href="#/reports">Abrir relatório <span aria-hidden="true">↗</span></a>
        </section>
      <p className="prototype-notice">Demonstração com dados históricos Petrobras 3W. As falhas afetam apenas o replay e os resultados não se destinam a decisões operacionais ou de segurança.</p>
    </div>
  );
}

export function WellsPage({ wells, selectedWell, onSelectWell }) {
  return (
    <div className="workspace-page">
      <PageHeading
        eyebrow="INTELIGÊNCIA E ANÁLISE"
        title="Poços elegíveis"
        description="Selecione um poço para atualizar sessões e métricas do modelo."
      />
      <section className="well-grid" aria-label="Lista de poços">
        {wells.map((well) => (
          <article className={`well-card ${well === selectedWell ? "selected" : ""}`} key={well}>
            <div className="well-card-top"><span className="well-symbol">P</span><span className="well-tag">{well === selectedWell ? "Selecionado" : "Histórico disponível"}</span></div>
            <h3>{well}</h3>
            <p>Dados históricos elegíveis para análise e simulação.</p>
            <button type="button" className="secondary-button" onClick={() => onSelectWell(well)}>
              {well === selectedWell ? "Poço atual" : "Selecionar poço"}
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

export function EpisodesPage({ well, episodes, selectedId, onSelectEpisode }) {
  return (
    <div className="workspace-page">
      <PageHeading
        eyebrow="INTELIGÊNCIA E ANÁLISE"
        title="Sessões de teste"
        description={`Períodos históricos disponíveis para ${well || "o poço selecionado"}.`}
      />
      {episodes.length === 0 ? (
        <section className="workspace-card empty-state">Nenhuma sessão disponível para este poço.</section>
      ) : (
        <section className="episode-list" aria-label="Sessões disponíveis">
          {episodes.map((episode, index) => (
            <article className={`episode-card ${episode.id === selectedId ? "selected" : ""}`} key={episode.id}>
              <div className="episode-date"><span>Sessão {index + 1}</span><strong>{dateLabel(episode.inicio)}</strong><small>{episode.inicio?.slice(11, 16) || "—"} · {episode.pontos.toLocaleString("pt-BR")} registros</small></div>
              <div className="episode-stat"><span>MAPE histórico</span><strong>{Number(episode.mape_pct).toFixed(2)}%</strong></div>
              <div className="episode-stat"><span>Faixa empírica</span><strong>±{Number(episode.faixa_pct).toFixed(2)}%</strong></div>
              <button type="button" className="secondary-button" onClick={() => onSelectEpisode(episode.id)}>
                {episode.id === selectedId ? "Sessão atual" : "Abrir sessão"}
              </button>
            </article>
          ))}
        </section>
      )}
      <p className="prototype-notice">As sessões são recortes históricos de teste. A reprodução e as falhas na página de monitoramento são simulações.</p>
    </div>
  );
}

function ExplainCard({ number, title, whatItMeans, howToRead }) {
  return (
    <article className="report-legend-card">
      <div className="report-legend-top">
        <span>{String(number).padStart(2, "0")}</span>
        <strong>{title}</strong>
      </div>
      <p><b>O que significa:</b> {whatItMeans}</p>
      <p><b>Como interpretar:</b> {howToRead}</p>
    </article>
  );
}

export function ReportsPage({ metrics, well }) {
  if (!metrics) return null;

  return (
    <div className="workspace-page">
      <PageHeading
        eyebrow="VALIDAÇÃO HISTÓRICA"
        title="Desempenho do sensor virtual"
        description={`Resultados em dados reais do poço selecionado (${well}), separados do treinamento.`}
      />

      <section className="workspace-metrics report-metrics">
        <Metric label="Erro médio de pressão (MAE)" value={`${Number(metrics.mae_bar).toFixed(4)} bar`} detail="Diferença absoluta média entre a pressão real e a estimada." />
        <Metric label="Erro percentual (MAPE)" value={`${Number(metrics.mape_pct).toFixed(4)}%`} detail="Erro absoluto médio em relação à pressão real, em porcentagem." />
        <Metric label="Acertos dentro de ±1 bar" value={`${Number(metrics.acertos_1bar_pct).toFixed(2)}%`} detail="Estimativas avaliadas com erro de até 1 bar (tolerância experimental)." />
        <Metric label="Aderência ao comportamento (R²)" value={metrics.r2 == null ? "—" : Number(metrics.r2).toFixed(4)} detail={`${metrics.r2 == null ? "Sem valor disponível." : Number(metrics.r2) >= 0 ? `${(Number(metrics.r2) * 100).toFixed(2)}% da variação da pressão real explicada pelo modelo.` : "Desempenho inferior à referência da média do teste."}`} />
        <Metric label="Cobertura da faixa de incerteza" value={`${Number(metrics.cobertura_pct).toFixed(1)}%`} detail={`Medições avaliadas dentro da faixa estimada. Meta: 90%.`} />
        <Metric label="Disponibilidade de estimativa" value={`${Number(metrics.estimativas_pct).toFixed(1)}%`} detail="Registros de teste com pressão calculável, antes dos critérios de recusa." />
      </section>

      <section className="workspace-card report-details">
        <p className="eyebrow">LEGENDA DOS INDICADORES</p>
        <h3>Como interpretar os resultados</h3>
        <p>O sensor virtual estima o P-TPT a partir dos outros três sensores. As medições históricas do P-TPT são usadas como referência para medir o erro no teste.</p>

        <div className="report-legend-grid">
          <ExplainCard
            number={1}
            title="Erro médio de pressão (MAE)"
            whatItMeans={`Em média, a estimativa ficou ${Number(metrics.mae_bar).toFixed(4)} bar distante da leitura física.`}
            howToRead="Quanto menor, melhor. O modelo aproxima a relação entre os sensores, mas não conhece todas as condições do poço; ruído e mudanças operacionais também podem contribuir."
          />
          <ExplainCard
            number={2}
            title="Erro percentual (MAPE)"
            whatItMeans={`Em média, a diferença absoluta correspondeu a ${Number(metrics.mape_pct).toFixed(4)}% da pressão física de cada registro.`}
            howToRead="Quanto menor, melhor. O mesmo erro em bar pesa mais quando a pressão real é menor. Esse percentual mede a magnitude do erro, não a quantidade de previsões erradas."
          />
          <ExplainCard
            number={3}
            title="Acertos dentro de ±1 bar"
            whatItMeans={`${Number(metrics.acertos_1bar_pct).toFixed(2)}% das estimativas avaliadas ficaram a até 1 bar da leitura física.`}
            howToRead="Quanto maior, melhor. Uma previsão fora dessa margem conta como erro. A tolerância de 1 bar é experimental, não uma garantia de precisão exata nem um limite de segurança."
          />
          <ExplainCard
            number={4}
            title="Aderência ao comportamento (R²)"
            whatItMeans={metrics.r2 == null ? "Sem valor disponível." : `O R² observado foi ${Number(metrics.r2).toFixed(4)}; ${Number(metrics.r2) >= 0 ? `o modelo explicou ${(Number(metrics.r2) * 100).toFixed(2)}% da variabilidade da pressão real no teste.` : "o desempenho foi inferior à referência da média do teste."}`}
            howToRead="Quanto mais próximo de 1, melhor. Desvios nas oscilações e diferenças sistemáticas de pressão reduzem o R². Não é uma taxa de acertos."
          />
          <ExplainCard
            number={5}
            title="Cobertura da faixa de incerteza"
            whatItMeans={`Em ${Number(metrics.cobertura_pct).toFixed(1)}% das estimativas avaliadas, a pressão física ficou dentro da faixa ao redor da estimativa (±${Number(metrics.faixa_pct).toFixed(3)}%).`}
            howToRead="A meta da calibração é 90%. Mudanças nas condições entre calibração e teste podem reduzir a cobertura. A faixa não garante a pressão real e não é um limite de segurança."
          />
          <ExplainCard
            number={6}
            title="Disponibilidade de estimativa"
            whatItMeans={`Em ${Number(metrics.estimativas_pct).toFixed(1)}% dos ${metrics.teste.toLocaleString("pt-BR")} registros de teste, foi possível calcular uma pressão virtual positiva e finita.`}
            howToRead="Esse indicador é anterior aos critérios de recusa: conseguir calcular não significa que a estimativa seja confiável ou tenha referência física para avaliação."
          />
        </div>
      </section>

      <section className="workspace-card report-why-error">
        <h3>Por que existe erro mesmo com o sensor virtual funcionando?</h3>
        <p>
          A regressão linear aprende uma tendência a partir do histórico do poço; o XGBoost aprende a corrigir os resíduos dessa tendência.
          A estimativa usa as leituras disponíveis de P-ANULAR, P-MON-CKP e P-JUS-CKGL, sem consultar o P-TPT naquele instante.
          Essas três pressões não descrevem necessariamente todo o comportamento do poço. Variações de vazão, temperatura,
          condições operacionais, ruído de medição e situações diferentes das observadas no treino podem gerar diferenças.
        </p>
        <p>
          <strong>Importante:</strong> essa explicação mostra causas possíveis, não um diagnóstico confirmado para este poço.
          O erro é medido em relação à leitura física histórica, que também pode ter imperfeições.
          A falha simulada oculta o P-TPT, mas não é, por si só, a causa do erro do modelo.
        </p>
      </section>

      <section className="workspace-card report-details validation-details">
        <div className="validation-head">
          <small>Fonte: {metrics.fonte} · {metrics.avaliados.toLocaleString("pt-BR")} estimativas avaliadas</small>
          <small>Validação experimental. Não substitui instrumentação de segurança.</small>
        </div>
        <details>
          <summary>Detalhes da validação</summary>
          <div className="validation-grid">
            <div>
              <span>Treinamento</span>
              <strong>{metrics.treino.toLocaleString("pt-BR")} amostras</strong>
              <small>Treino até</small>
              <p>{formatTime(metrics.treino_ate)}</p>
            </div>
            <div>
              <span>Calibração da faixa</span>
              <strong>{metrics.calibracao.toLocaleString("pt-BR")} amostras</strong>
              <small>Teste a partir de</small>
              <p>{formatTime(metrics.teste_inicio)}</p>
            </div>
            <div>
              <span>Teste independente</span>
              <strong>{metrics.teste.toLocaleString("pt-BR")} registros</strong>
              <small>Base utilizada</small>
              <p>{metrics.fonte}</p>
            </div>
          </div>
        </details>
      </section>
    </div>
  );
}

export function DataPage({ metrics, wells }) {
  return (
    <div className="workspace-page">
      <PageHeading
        eyebrow="TRANSPARÊNCIA"
        title="Dados e fontes"
        description="Informações sobre a origem dos dados usados nesta demonstração."
      />
      <section className="workspace-metrics">
        <Metric label="Fonte carregada" value={metrics.fonte.includes("sample.parquet") ? "Parquet" : "CSV de contingência"} detail={metrics.fonte} />
        <Metric label="Poço atual" value={metrics.poco || "—"} detail="Seleção usada no relatório" />
        <Metric label="Poços elegíveis" value={wells.length} detail="Disponíveis nesta amostra" />
        <Metric label="Registros no teste" value={metrics.teste.toLocaleString("pt-BR")} detail="Período separado cronologicamente" />
      </section>
      <section className="workspace-card report-details">
        <h3>Escopo dos dados</h3>
        <p>A aplicação usa uma amostra histórica da base Petrobras 3W. As pressões são convertidas para bar antes do treinamento e da visualização.</p>
        <p>O sinal P-TPT é o alvo estimado. As entradas do modelo são P-ANULAR, P-MON-CKP e P-JUS-CKGL.</p>
        <p className="prototype-notice"><strong>Não é telemetria:</strong> não há ingestão em tempo real nem comunicação com equipamentos. A opção de referência real revela valores históricos apenas para validação.</p>
      </section>
    </div>
  );
}

export function ParametersPage({ metrics }) {
  return (
    <div className="workspace-page">
      <PageHeading
        eyebrow="CONFIGURAÇÃO"
        title="Parâmetros do modelo"
        description="Resumo informativo da configuração usada pelo protótipo; não editável nesta demonstração."
      />
      <section className="parameter-grid">
        <article className="workspace-card"><span className="parameter-label">Modelo</span><h3>Regressão Linear + XGBoost</h3><p>O XGBoost aprende a corrigir os resíduos da regressão linear.</p></article>
        <article className="workspace-card"><span className="parameter-label">Sinal estimado</span><h3>P-TPT</h3><p>Pressão da árvore submarina, em bar.</p></article>
        <article className="workspace-card"><span className="parameter-label">Entradas</span><h3>3 sinais de pressão</h3><p>P-ANULAR · P-MON-CKP · P-JUS-CKGL</p></article>
        <article className="workspace-card"><span className="parameter-label">Separação temporal</span><h3>60 / 10 / 30%</h3><p>Treino · calibração · teste independente.</p></article>
        <article className="workspace-card"><span className="parameter-label">Faixa empírica atual</span><h3>±{Number(metrics.faixa_pct).toFixed(3)}%</h3><p>Calibrada individualmente para o poço selecionado; não é limite de segurança.</p></article>
        <article className="workspace-card"><span className="parameter-label">Critério experimental</span><h3>Incerteza até 15%</h3><p>Estimativa virtual pode ser recusada quando a faixa é maior ou as entradas extrapolam o treino.</p></article>
      </section>
      <p className="prototype-notice"><strong>Parâmetros somente para consulta.</strong> Alterar critérios de modelo requer validação técnica e atualização controlada do backend.</p>
    </div>
  );
}
