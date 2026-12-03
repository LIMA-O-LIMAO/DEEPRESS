# Changelog

## 2026-12-03

- Evolução da experiência de operação, com seleção global de poço e episódio, estado da API, relógio histórico, notificações e navegação responsiva.
- Visão operacional com pressão física e virtual, incerteza empírica, canais disponíveis, evidência e eventos.
- Rotas funcionais para gêmeo digital, instrumentação, sensor virtual e simulação, integradas às telas existentes.
- Three.js procedural com perspectivas, camadas, isolamento, equipamentos selecionáveis, histórico contextual e fallback textual.
- Recharts com eixo temporal, zoom, legenda, seleção de pressão, exportação CSV e tela cheia. Recusas, lacunas e intervalos mantêm sua semântica original.
- Aplicação e restauração dos cenários existentes sobre o replay da amostra Petrobras 3W, com estado de simulação distinto do diagnóstico.
- Ações rápidas no chat para perguntas, relatório e análise de confiabilidade; dados dos sensores e da estimativa posicionados nos respectivos pontos do gêmeo.
- Gráfico e simulação de P-TPT agrupados na visão geral e no monitoramento; aviso sonoro curto e opcional para novos alertas.
- Remoção da aba dedicada de simulação, mantendo os cenários nos painéis existentes e adicionando ao relatório uma seção separada com contagem, data/hora de início e restabelecimento.
- Detalhes e histórico do sensor recolhidos por padrão para reduzir a densidade visual sem remover informações.
- Controles de reprodução colocados dentro dos painéis do gêmeo e do gráfico em todas as páginas com replay; o gêmeo usa controle compacto quando o gráfico também está presente.
- Remoção dos cartões redundantes de leitura na Visão geral, priorizando as medições junto aos sensores no gêmeo digital.
- Inventário de preservação, matriz de referência, documentação técnica e testes de regressão em Node.

| Área | Arquivos da entrega |
| --- | --- |
| Navegação, dashboard e estado | `frontend/src/App.jsx`, `Navigation.jsx`, `WorkspacePages.jsx`, `ReplayPanels.jsx`, `replayState.js` |
| Design system | `frontend/src/operations.css`, `main.jsx` |
| Gráfico | `frontend/src/EngineeringChart.jsx`, `chartData.js`, `engineering-chart.css` |
| Gêmeo digital | `frontend/src/Twin.jsx`, `twinScene.js`, `twinTelemetry.js`, `twin.css` |
| Verificação | `frontend/tests/alertSound.test.js`, `chartData.test.js`, `replayState.test.js`, `twin.test.js`, `render-live.mjs` |
| Execução | `frontend/dist/index.html`, novos módulos em `frontend/dist/assets`, `README.md` |
| Documentação | Arquivos em `docs/`, indexados no README |
