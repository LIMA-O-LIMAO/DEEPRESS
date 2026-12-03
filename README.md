# DEEPRESS — Sensor Virtual de Pressão

Frontend original em React/Vite/Recharts, backend FastAPI. Dados reais da Petrobras [3W](https://github.com/petrobras/3W) (CC BY 4.0). O modelo anterior, global, foi substituído por **Regressão Linear + XGBoost nos resíduos**, treinados individualmente por poço. Não há modelo global de contingência.

## Executar o projeto

Na raiz do projeto, com Python 3.10+ (recomendado 3.11/3.12):

```bash
python -m venv .venv
# Linux/Fedora:
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
cd backend
python -m uvicorn main:app --port 8000
```

Abra [DEEPRESS local](http://127.0.0.1:8000). O FastAPI serve a versão compilada em `frontend/dist`, utilizável sem Node. O treinamento acontece quando o poço é selecionado. Se elegível, WELL-00024 é a seleção inicial.

1. Escolha o poço no cabeçalho e o episódio histórico. Use o controle de tempo ou **Reproduzir** para avançar no replay.
2. Em **Visão geral** ou **Monitoramento**, selecione **Desconexão**, **Leitura travada** ou **Deriva (+30%)** e clique em **Simular falha**. O cenário começa no instante selecionado e usa a amostra Petrobras 3W já presente no projeto.
3. Clique em **Restabelecer P-TPT** para recuperar a leitura histórica a partir do instante atual. **Reiniciar** limpa o cenário e volta ao início. A opção **Referência para validação** mostra a pressão histórica original como série adicional para comparação.

## Navegação para avaliação

O avaliador entra diretamente em **Visão operacional**. A barra lateral recolhível dá acesso às páginas de poços, episódios, monitoramento, gêmeo 3D, instrumentação, sensor virtual, simulação, relatórios, dados e parâmetros. O tema pode ser alternado no menu. O perfil **Eng. de produção** é ilustrativo e o acesso é demonstrativo. Para uma demonstração pública, o QR code deve apontar para a URL raiz do site hospedado.

No gêmeo 3D, arraste para orbitar, use a roda para aproximar e selecione uma tag para consultar leitura, estado e histórico. Também é possível mudar de perspectiva, alternar camadas e isolar o instrumento. A geometria é conceitual. O gráfico oferece seleção de pressão, zoom temporal, controle de séries e exportação CSV. O gráfico, a instrumentação e o 3D compartilham a seleção de canais de pressão.

## Assistente de IA experimental

A página **Monitoramento** mostra MAE, cobertura empírica, disponibilidade de estimativas e a condição do instante selecionado. O botão de análise interpreta esses dados; na página **Relatórios** é possível gerar e baixar um relatório `.txt` com uma seção explícita de confiabilidade. Ao entrar no protótipo, o avaliador recebe uma saudação e pode abrir **Tirar dúvidas** em qualquer página. Com LLM conectado, o chat responde perguntas sobre o protótipo e dúvidas gerais, separando explicações gerais dos fatos do poço selecionado. O histórico da conversa fica somente no navegador.

Sem configuração, o protótipo identifica claramente o **modo demonstração**: chat com respostas locais contextualizadas sobre métricas, sensores, estado e simulações; análise/relatório por templates, sem um LLM. Perguntas abertas sobre assuntos fora desse contexto dependem de um provedor generativo ativo. Para geração livre, configure uma chave no backend. Por padrão, a integração usa a OpenAI Responses API com `gpt-6.2-sol`; também é possível configurar um provedor compatível com Chat Completions:

```powershell
$env:DEEPRESS_AI_API_KEY = "sua-chave"
# Opcional: modelo e URL HTTPS completa do provedor.
$env:DEEPRESS_AI_MODEL = "gpt-6.2-sol"
# Exemplo alternativo de endpoint compatível com Chat Completions:
# $env:DEEPRESS_AI_BASE_URL = "https://provedor.example/v1/chat/completions"
cd backend
python -m uvicorn main:app --port 8000
```

Configure a chave como segredo de ambiente no serviço de hospedagem; **nunca** a inclua no frontend, em arquivos versionados ou na URL. O backend envia ao provedor somente um resumo do contexto (identificador do poço/episódio, métricas e estado selecionado), não a série temporal bruta. Na Responses API, a solicitação usa `store: false`; isso não substitui a revisão dos termos e políticas de retenção do provedor. As rotas de IA limitam entradas e aplicam até 12 solicitações por minuto por endereço IP neste processo; uma publicação com múltiplos workers deve também usar rate limiting no gateway.

A URL do provedor precisa usar HTTPS; HTTP é aceito somente para um serviço em `localhost`.
O estado da configuração está em `/api/ai/status`; as rotas generativas são `/api/ai/chat`, `/api/ai/report` e `/api/ai/reliability`.

Respostas generativas podem conter erros. A cobertura apresentada é uma proporção observada no teste histórico, não uma probabilidade futura, nota de aprovação ou limite de segurança. O chat e os relatórios não fazem diagnóstico de falha real, não dão recomendações operacionais e não são controles de segurança. Os dados continuam sendo históricos; as falhas são simuladas.

Para desenvolvimento do frontend (terminal separado; o gêmeo 3D usa Three.js):

```bash
cd frontend
npm ci
npm run dev
```

Abra [Vite local](http://localhost:5173), mantendo o FastAPI na porta 8000. Para atualizar `dist` após editar os fontes, execute `npm run build`. Use `npm run build -- --emptyOutDir false` para preservar arquivos anteriores na pasta de saída.

## Dados

- `data/sample.parquet`: amostra real original fornecida no ZIP, a cada 30 linhas (aprox. 30 s), utilizada por padrão. O backend lê somente os três sinais de entrada, o alvo e identificadores necessários.
- `data/sample_demo.csv`: amostra de contingência real de WELL-00001, derivada do `3W_amostra.csv` fornecido anteriormente (1 em cada 30 registros de cada instância). Usada somente se PyArrow ou o Parquet estiver indisponível. A fonte é explicitada no frontend. Não há medições sintéticas.
- Para substituir a amostra pelo recorte mais recente do experimento no Colab (10 s), baixe o 3W e regenere:

```bash
git lfs install
git clone --depth 1 https://github.com/petrobras/3W.git
# Execute na pasta sensor-virtual; ajuste o caminho:
python backend/build_dataset.py /caminho/3W/dataset --well WELL-00024 --step 10
```

O comando substitui `data/sample.parquet`. Omita `--well` para incluir todos os poços reais na base, mantendo o treino individual por seleção. Reinicie o backend depois de substituir a base. A base não é um banco transacional e não acessa o GitHub durante a simulação.

## Modelo e validação

Entradas: P-ANULAR, P-MON-CKP, P-JUS-CKGL. Alvo: P-TPT (árvore submarina). Os valores em Pa são convertidos para bar. Filtro preliminar de pressão: maior que zero e até 1000 bar; não é um limite de segurança. Timestamps duplicados idênticos são consolidados; conflitos são excluídos. Nenhuma pressão-alvo futura é usada para prever.

Por poço, a divisão cronológica é 60% treino, 10% calibração da faixa empírica de erro relativo e 30% teste. A calibração é separada para evitar ajustar a faixa nos dados de teste. Regressão linear ajustada nas entradas; XGBoost de 500 árvores, learning_rate 0,03, profundidade 4, regularização e demais hiperparâmetros mantidos do experimento do Colab. Predição = linear(X) + XGBoost(X). O modelo é congelado antes do teste. Registros com entradas indisponíveis não recebem estimativa; os com alvo ausente não entram nas métricas. Só poços com histórico mínimo de treino, calibração e teste são elegíveis.

A faixa empírica tem alvo nominal de 90%; a cobertura real é medida no teste e pode ser muito menor devido a mudanças temporais. Não é um intervalo garantido. O painel indica entradas fora dos mínimos/máximos de treino; quando o P-TPT está sem sinal, a saída operacional experimental é recusada se faltarem entradas, houver extrapolação ou a faixa superar 15%. A estimativa calculável permanece visível como diagnóstico no gráfico. A deriva e a leitura travada disparam alertas de divergência, sem concluir que o sensor físico realmente falhou.

Para avaliar um único poço via terminal:

```bash
python backend/train.py --well WELL-00024
```

API: `/api/wells`, `/api/metrics?well=WELL-00024`, `/api/episodes?well=WELL-00024`, `/api/episodes/{id}?well=WELL-00024&modo=desconexao&indice=100 (índice da amostra; o parâmetro legado `em` continua disponível)`.

## Testes e documentação

Na raiz, execute `node --test frontend/tests/*.test.js` para verificar a semântica do replay, os gráficos e a cena 3D. Com o FastAPI ativo e Node 22.15+, `node frontend/tests/render-live.mjs` verifica o contrato 3W e a renderização estática. As verificações do backend e os resultados observados no Parquet constam do [relatório de testes](docs/RELATORIO_TESTES.md). Uma verificação anterior da contingência WELL-00001 observou MAE de 1,3489 bar, MAPE de 0,9522%, R² de -0,3354 e cobertura de 28,1% em seu recorte de teste.

- [Auditoria](docs/AUDITORIA_PROJETO.md), [arquitetura inicial](docs/ARQUITETURA_ATUAL.md) e [inventário funcional](docs/INVENTARIO_FUNCIONAL.md)
- [Estratégia](docs/ESTRATEGIA_REDIGN.md), [benchmark SIMAM](docs/COMPARATIVO_SIMAM_DEEPRESS.md) e [Design System](docs/DESIGN_SYSTEM.md)
- [Arquitetura final](docs/ARQUITETURA_FINAL.md), [integração do 3D](docs/INTEGRACAO_DIGITAL_TWIN.md) e [changelog](docs/CHANGELOG.md)

Protótipo experimental, não substitui instrumentação de segurança ou decisões operacionais. Não conecta nem desliga sensores reais.

## Integração do chatbot Unificado e legenda dos relatórios

Esta versão mantém o DEMO (2), acrescentando ao assistente relatórios individuais,
comparação entre poços, ranking histórico e download em PDF. A aba Relatórios
contém a legenda detalhada dos indicadores. A análise de confiabilidade e o gerador
de relatórios da DEMO continuam disponíveis e conservam sua configuração original.

Instale as dependências na raiz com `python -m pip install -r requirements.txt`.
Para usar Gemini no chatbot, configure `GEMINI_API_KEY` e `GEMINI_MODEL` no `.env`
(raiz do projeto) ou nas variáveis de ambiente do servidor. Use o identificador
que funciona na sua conta. Sem a chave, as respostas factuais locais da DEMO e
os novos PDFs demonstrativos continuam disponíveis; a redação Gemini não é executada.
O benchmark arquivado (18 sinais, 27 poços) é distinto do modelo atual de três
pressões e não representa seus resultados de teste.

O frontend distribuído contém o bundle da DEMO com os componentes de chat e relatório
atualizados. Para validar/recompilar a partir dos fontes, execute `npm ci` e `npm run build`
na pasta `frontend`. Inicie o backend com `python -m uvicorn main:app --port 8000`
na pasta `backend`. Nenhuma chave privada foi incluída. Proteja as rotas de IA antes
de uma divulgação pública ampla; o limite por IP existente não substitui autenticação.
