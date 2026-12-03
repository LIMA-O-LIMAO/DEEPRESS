# Auditoria do workspace DEEPRESS

Linha de base registrada em 3 de dezembro de 2026, antes das mudanças de interface. A referência é o workspace do usuário, incluindo seu trabalho em andamento sobre o commit `28b7e5b`. O status inicial incluía README, backend, frontend, arquivos do build, recursos de IA ainda sem rastreamento e alterações na configuração de dependências. O build de referência foi gerado fora do diretório dist.

## Estrutura e dependências

| Área | Conteúdo observado |
| --- | --- |
| Frontend | React 18.3.1, Vite 5.4.21, Recharts 2.12.7, Three.js 0.187.0, JavaScript/JSX/CSS. Dependências instaladas em `frontend/node_modules` |
| Backend | Python, FastAPI, Uvicorn, Pydantic, NumPy, pandas, PyArrow, scikit-learn e XGBoost. Faixas declaradas em `requirements.txt` |
| Dados | Parquet de aproximadamente 29,9 MB, CSV de contingência de 1,5 MB, além de artefatos legados model.joblib e metrics.json |
| Build | HTML de entrada e bundles estáticos de CSS e JavaScript em `frontend/dist` |
| Testes iniciais | `test_smoke.py` com dois cenários e `test_ai_assistant.py` com 13 testes de demonstração, contexto e integração simulada de provedor |

## Comportamento inicial

O FastAPI local respondeu 200 em `/api/health` e na raiz. O Parquet retornou 13 poços elegíveis. WELL-00024 foi selecionado por padrão e apresentou oito episódios de teste. O acionamento de desconexão, travamento e deriva alterava o trecho futuro da leitura no replay, com restabelecimento e reinício locais. Um episódio 3W reproduziu uma recusa no índice 394 quando os sinais de entrada estavam ausentes. As respostas de IA indicaram modo demonstração, com relatório, análise de confiabilidade e chat sobre o contexto.

A interface inicial tinha sete rotas hash, uma sidebar, alternância de tema, gêmeo procedural Three.js e gráficos Recharts distintos entre visão geral e monitoramento. O gráfico da visão geral usava o histórico base, enquanto o de monitoramento refletia a simulação. O painel do gêmeo tinha quatro instrumentos selecionáveis, órbita e controles básicos de visão. A seleção de instrumento era interna ao gêmeo e o histórico detalhado não aparecia em seu painel.

## Limites e gargalos encontrados

- A importação de dados acontece na inicialização do backend. O treino de poços ocorre sob demanda, com serialização via lock e cache de dois poços.
- O replay retorna séries completas por episódio. A visualização inicial do monitoramento processava todas as amostras a cada avanço.
- O ambiente 3D inicial atualizava frames mesmo com a vista parada. Os módulos JavaScript inicial e do gêmeo superavam 500 kB minificados.
- CSS inicial acumulava sucessivas versões de regras de dashboard e relatórios. Os pontos de navegação e as escolhas de seleção se repetiam entre os painéis.
- A API expõe quatro pressões. A disponibilidade de vazão, temperatura, posição de choke, geometria de campo e telemetria ao vivo não foi evidenciada.
- Perfil demonstrativo, sem usuário autenticado. O armazenamento de trabalho é histórico local em arquivo e memória, sem banco transacional.
- A medição visual em desktop e mobile e a inspeção interativa do benchmark ficaram limitadas pela indisponibilidade do acesso ao navegador.

A linha de base do backend foi exercitada via HTTP sobre a instância local. O Python não estava no PATH, e a suíte foi executada depois da localização do interpretador da instância. Consulte o [relatório de testes](RELATORIO_TESTES.md) para medições e comandos.
