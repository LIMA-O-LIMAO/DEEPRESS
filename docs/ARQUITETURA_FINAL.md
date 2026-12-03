# Arquitetura da DEEPRESS

A aplicação reúne monitoramento, gêmeo digital e análise de confiabilidade sobre os episódios Petrobras 3W já distribuídos com o projeto. O frontend React e Vite coordena o replay. O FastAPI fornece os dados, as métricas, os cenários de falha e os recursos de IA existentes.

```mermaid
flowchart LR
    D["Amostra 3W local em Parquet ou CSV"] --> M["train.py · preparo e modelo por poço"]
    M --> F["FastAPI · saúde, poços, métricas e episódios"]
    F --> A["App.jsx · poço, episódio, instante, instrumento e eventos"]
    A --> V["Dashboard, instrumentação e alertas"]
    A --> G["EngineeringChart · Recharts"]
    A --> T["Twin · Three.js"]
    G -->|Seleção de sensor ou instante| A
    T -->|Seleção de sensor| A
    A --> I["AiFeatures · relatório, confiabilidade e chat"]
    I <-->|Contexto escolhido| B["Endpoints de IA existentes"]
    M --> B
```

## Navegação e estado

| Rotas com hash | Módulo |
| --- | --- |
| `#/overview`, `#/wells`, `#/episodes` | Visão operacional, seleção de poços e episódios históricos |
| `#/monitoring`, `#/twin`, `#/instrumentation` | Replay, gêmeo digital e comparação dos canais de pressão |
| `#/intelligence`, `#/reports` | Confiabilidade, métricas de teste e relatório do histórico de falhas simuladas |
| `#/data`, `#/parameters` | Proveniência dos dados e parâmetros informativos |

`App.jsx` mantém a seleção ao navegar. `ReplayPanels.jsx` distribui o episódio e o índice para os painéis e carrega o gráfico e a cena sob demanda. A seleção em um painel atualiza o instrumento compartilhado pela tabela, pelo gráfico e pelo gêmeo. Cada visualização preserva seus próprios controles de apresentação, como câmera, camadas e legenda.

O contexto da aplicação carrega `GET /api/wells`, `GET /api/metrics?well=…` e `GET /api/episodes?well=…`. O replay usa `GET /api/episodes/{id}?well=…&modo=nenhum`. A simulação usa o mesmo recurso com `modo` e `indice`. O controle de conexão consulta `GET /api/health`. Trocas de contexto cancelam requisições obsoletas e uma falha de carregamento oferece nova tentativa.

## Contrato do episódio

Os vetores compartilham o índice de `t`. Pressões são publicadas em bar, com `null` para valores indisponíveis.

| Campos | Uso na interface |
| --- | --- |
| `t`, `poco`, `id` | Identificação do ativo e posição temporal do replay |
| `leitura_bar`, `real_bar` | Leitura do replay e referência histórica opcional para validação |
| `estimado_bar`, `inf_bar`, `sup_bar` | Estimativa calculada e seus limites empíricos |
| `pressao_apresentada_bar`, `origem` | Valor efetivamente apresentado e origem `fisico`, `virtual` ou `indisponivel` |
| `status`, `fora_faixa`, `incerteza_alta` | Condição da leitura física e critérios de substituição virtual |
| `sinais`, `primeiro_alerta_em`, `atraso_alerta_min` | Entradas alternativas e diagnóstico do cenário simulado |

`replayState.js` confere o alinhamento dos timestamps antes de aplicar um trecho simulado. Desconexão, leitura travada e deriva usam a resposta do servidor. O restabelecimento recupera o trecho futuro da resposta-base. O histórico em memória conserva falhas e retornos até o instante atual. Uma nova ação após recuar no replay substitui os eventos posteriores.

`chartData.js` converte os timestamps para coordenadas temporais e interrompe as curvas em lacunas superiores a 60 segundos. O gráfico usa os limites fornecidos pela API, ajusta a janela ao instante selecionado, distingue recusa de ausência da leitura e exporta somente a janela e as séries visíveis. Quando há eventos de simulação, as séries são exibidas até o instante corrente.

## Modelo e dados

`backend/train.py` usa Regressão Linear seguida de XGBoost para corrigir resíduos. P-ANULAR, P-MON-CKP e P-JUS-CKGL são as entradas e P-TPT é o alvo. A separação cronológica é de 60% para ajuste, 10% para calibração da faixa relativa e 30% para teste independente. O valor substituto exige estimativa válida, entradas dentro da faixa de treino e incerteza de até 15%. Um candidato calculado pode permanecer visível mesmo quando `origem` indica que o servidor recusou a substituição.

O redesign usa os arquivos 3W e as regras de API, treinamento, inferência e recusa existentes. O perfil continua demonstrativo. A aplicação trabalha com quatro canais de pressão em replay, e temperatura, vazão e abertura de choke estão fora do contrato atual do episódio. Os estados de teste estão registrados no [relatório de testes](RELATORIO_TESTES.md). O ciclo de vida gráfico e a seleção no 3D estão detalhados na [integração do gêmeo digital](INTEGRACAO_DIGITAL_TWIN.md).
