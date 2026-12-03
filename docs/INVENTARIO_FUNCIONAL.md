# Inventário funcional da DEEPRESS

O inventário compara o estado inicial do workspace com a experiência entregue. A conclusão de cada teste é registrada no [relatório de testes](RELATORIO_TESTES.md).

| Capacidade | Estado inicial observado | Caminho na versão atual |
| --- | --- | --- |
| Painel do poço | Visão geral com métricas, 3D e replay | `#/overview`, indicadores do instante, instrumentos, alertas, tendências e evidência |
| Consulta dos poços | Lista de poços e seletor na operação | `#/wells` e seletor global |
| Episódios e histórico | Lista cronológica e replay interativo | `#/episodes`, seletor compartilhado, controles de tempo e histórico do sensor |
| Monitoramento P-TPT | Pressão apresentada, comparação, faixa, gráfico e estado | `#/monitoring`, com gráfico, 3D, controles de falha e confiabilidade |
| Gêmeo da instrumentação | Three.js procedural com quatro hotspots e controles de câmera | `#/twin`, perspectivas, seleção, camadas, isolamento e contexto, também presente na operação |
| Pressões alternativas | Três sinais como entradas redundantes para estimar P-TPT | `#/instrumentation`, inspeção e gráfico de leitura em bar |
| Sensor virtual | Regressão Linear + XGBoost por poço | `#/intelligence`, valor calculado, origem, faixa e critérios |
| Recusa e diagnóstico | Recusa de substituição e alertas de ausência/divergência | Origem, estado do sensor e recusa em painéis, gráfico e 3D |
| Simulação | Desconexão, leitura travada, deriva, retorno e reinício | Visão geral e monitoramento, conduzidos pelo replay Petrobras 3W |
| Relatórios e assistente | Relatório com contagem, início e restabelecimento das falhas simuladas; chat e análise via templates ou provedor | `#/reports`, sensor virtual e chat contextual |
| Transparência de dados | Origem, preparação, limites do protótipo | `#/data` |
| Parâmetros | Configuração científica somente leitura | `#/parameters` |
| Tema e navegação | Claro/escuro, sidebar recolhível e perfil ilustrativo | Mantidos nos controles do ambiente e perfil demonstrativo |

## Capacidade observada e escopo futuro

- A demonstração disponibiliza pressão histórica, estimativa e condições simuladas. O protótipo não oferece produção ao vivo, temperatura, vazão ou posição de choke no replay.
- A cena representa a posição funcional conceitual dos pontos de pressão, sem levantamento de campo ou escala de engenharia confirmada.
- As rotas não exigem credenciais de usuário. O workspace não contém cadastro, sessão, controle de acesso por ativo, rede SCADA ou escrita em instrumentação.
- A calibração e a validação são cronológicas sobre o histórico disponível. A aplicação demonstra o pipeline existente e não fornece uma validação de segurança operacional.
