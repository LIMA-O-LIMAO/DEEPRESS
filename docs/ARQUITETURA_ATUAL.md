# Arquitetura antes da evolução

## Fluxo de dados

```mermaid
flowchart LR
    A["Amostra local Petrobras 3W"] --> T["train.py\nlimpeza, conversão e treino por poço"]
    T --> F["FastAPI\nmétricas e replay"]
    F --> R["React\nnavegação hash e contexto do episódio"]
    R --> C["Recharts\nvisão geral e monitoramento"]
    R --> V["Three.js<br/>órbita e leitura de sensores"]
    F --> I["Assistente, análise e relatório"]
    I --> P["Provedor de IA opcional"]
```

O script `build_dataset.py` prepara a amostra. O backend projeta identificadores e quatro canais do Parquet. O CSV histórico de WELL-00001 é contingência do mesmo conjunto de dados. Os artefatos legados `metrics.json` e `model.joblib` não são consultados pelo runtime. O treino trabalha com dados em bar, descarta valores inválidos, consolida duplicatas de mesmo conteúdo e descarta timestamps em conflito. A sequência cronológica reserva 60% para treino, 10% para calibração e 30% para teste.

A Regressão Linear estima o alvo P-TPT a partir de P-ANULAR, P-MON-CKP e P-JUS-CKGL. O XGBoost ajusta os resíduos da regressão. A faixa empírica de erro relativo tem cobertura nominal de 90%. A substituição exige uma estimativa finita, entradas dentro do domínio observado e incerteza de até 15%. O diagnóstico de divergência conta cinco pontos consecutivos fora do intervalo e reinicia a sequência em lacunas maiores que 60 segundos.

## Superfície HTTP

| Método | Rota | Finalidade |
| --- | --- | --- |
| GET | `/api/health`, `/api/wells` | Saúde, fonte e poços elegíveis |
| GET | `/api/metrics`, `/api/episodes` | Métricas e metadados por poço |
| GET | `/api/episodes/{inst}` | Séries, limites, cenário, diagnóstico e origem da pressão |
| GET | `/api/ai/status` | Estado do provedor ou demonstração |
| POST | `/api/ai/chat`, `/api/ai/report`, `/api/ai/reliability` | Texto sobre o contexto fornecido |
| GET | `/`, `/assets/*` | SPA compilada servida pelo FastAPI |

O frontend de desenvolvimento usa o proxy do Vite na porta 5173. Em produção local a SPA usa a mesma origem da API. O navegador mantém a seleção, o relógio e os eventos de falha em memória. O backend mantém a amostra e o cache de modelos na memória do processo. O perfil não representa uma sessão autenticada.

A integração generativa lê `DEEPRESS_AI_API_KEY`, `DEEPRESS_AI_BASE_URL` e `DEEPRESS_AI_MODEL` no backend. O modo demonstrativo responde localmente quando não há provedor configurado. As rotas de texto recebem o resumo do contexto e aplicam um limite por IP no processo.
