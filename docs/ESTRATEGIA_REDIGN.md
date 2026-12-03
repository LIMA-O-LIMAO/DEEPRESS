# Estratégia de redesign

## Objetivo

Dar ao avaliador um caminho direto entre o estado do poço, o ponto de medição e a evidência do modelo. O fluxo parte da visão operacional, passa pela inspeção no gráfico ou no 3D e chega à simulação ou ao relatório técnico.

| Etapa | Entrega | Evidência esperada |
| --- | --- | --- |
| Diagnóstico | Linha de base, inventário e matriz SIMAM | Contratos, métricas e casos de replay registrados |
| Fundação | Navegação recolhível e contexto único do ativo | Poço selecionável em todas as rotas, sete endereços legados acessíveis |
| Monitoramento | Indicadores, curvas, alertas e valores dos quatro canais | Unidades em bar, lacunas e limites empíricos preservados |
| Gêmeo digital | Perspectivas, camadas, seleção e histórico | Mesma tag entre instrumentação, gráfico e 3D |
| IA e simulação | Inspeção de modelo, recusa e cenários 3W | Desconexão, leitura travada, deriva, retorno e reinício |
| Verificação | Testes dirigidos, comparação da API e build | Resultados e restrições no relatório de testes |

## Decisão de arquitetura

React, Recharts e Three.js já atendem à navegação, ao gráfico temporal e à seleção espacial. A interface centraliza a seleção e o relógio de replay no App, carrega renderizadores quando necessários e reutiliza o contrato FastAPI. Manter a stack evita uma migração e conserva as instruções de desenvolvimento. O desenvolvimento de um modelo CAD exigiria geometria e identificação de cada ativo. A cena procedural permite demonstrar as relações de instrumentação com geometria explicitamente conceitual.

As falhas exercitam o modelo com o mesmo histórico do 3W processado pelo backend. A natureza dos sinais, os limites empíricos e as regras de substituição continuam governados pelos contratos existentes. Consulte [Inventário funcional](INVENTARIO_FUNCIONAL.md), [Matriz SIMAM](COMPARATIVO_SIMAM_DEEPRESS.md) e [Arquitetura final](ARQUITETURA_FINAL.md).
