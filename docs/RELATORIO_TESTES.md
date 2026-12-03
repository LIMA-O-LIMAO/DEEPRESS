# Relatório de testes

Verificação em 3 de dezembro de 2026 no workspace Windows, com Node 22.15.1, Vite 5.4.21 e FastAPI local na porta 8000.

| Verificação | Resultado observado |
| --- | --- |
| Linha de base da API | Saúde 200, amostra Parquet Petrobras 3W, 13 poços elegíveis, WELL-00024 inicial e oito episódios no recorte padrão |
| Linha de base de produção | Build Vite passou em pasta temporária, com a pasta dist original preservada durante a auditoria |
| Testes do frontend | 14 aprovados em Node, entre gráfico, estado de replay, cena 3D, alertas novos e sinal sonoro |
| Suíte Python e smoke test | 13 testes de IA aprovados e dois cenários do smoke test aprovados. Execução com Python 3.13, após localizar o interpretador da instância local |
| Integração com dados 3W | A renderização estática de dashboard, gráfico, instrumentos e 3D passou com um episódio da API local. Os controles locais do replay foram verificados nos painéis visuais |
| Equivalência da resposta | Desconexão, leitura travada e deriva conservaram as séries de estimativa, limites empíricos e sinais alternativos. O caso de recusa conservou saída ausente |
| IA e contrato HTTP | Status e respostas de chat, análise e relatório verificados em modo demonstração. Índice de falha inválido retornou 422 e poço desconhecido, 404 |
| Build final de produção | 645 módulos processados. FastAPI retornou 200 e o conteúdo correspondente ao disco para a página e os recursos finais |
| Diferenças Git | Verificação de whitespace passou. O build reteve os assets anteriores em dist |
| Navegador e smartphone | Controles presentes no gêmeo/gráfico em sete páginas com replay; Visão geral sem cartões KPI redundantes. Verificado em desktop 1440 px e mobile 390 px, sem overflow horizontal. A validação anterior de alertas, chat e simulação permanece |

## Regressão com dados Petrobras 3W

O teste independente do WELL-00024 registrou 50.453 amostras de treino, 9.269 de calibração e 27.811 de teste, com 27.791 avaliadas. O MAE observado foi 0,122578 bar, a cobertura empírica 88,55% e a taxa de estimativas calculáveis 99,93%.

No episódio `WELL-00024_20160906211412`, a amostra 12 manteve a estimativa de 253,6207 bar e os limites 253,3729–253,8686 bar em todos os modos. A desconexão retirou a leitura física e usou a saída virtual. A leitura travada e a deriva preservaram sua própria sequência de alertas. No episódio `WELL-00024_20160911063934`, a desconexão iniciada em 0 encontrou recusa na amostra 394, com estimativa e pressão apresentada ausentes e origem `indisponivel`. Não houve ajuste de hiperparâmetros ou novo treinamento científico para comparar modelos.

## Reproduzir

Com o backend em execução, rode na raiz do workspace:

```powershell
node --test frontend/tests/*.test.js
node frontend/tests/render-live.mjs
python -B -m unittest discover -s backend -p test_ai_assistant.py -v
python -B backend/test_smoke.py
git diff --check
```

O teste de renderização usa Node 22.15+ e as dependências instaladas pelo Vite. Para reproduzir o build, execute na pasta frontend:

```powershell
npm run build -- --emptyOutDir false
```

## Limites da verificação

O navegador integrado confirmou a renderização WebGL e os fluxos de interface descritos acima. Ainda não foram medidos FPS em GPU física nem concluída uma auditoria assistiva completa. O build carrega o gêmeo em módulo sob demanda e alerta que seu módulo JavaScript tem cerca de 581 kB minificado, 147 kB em gzip. O JavaScript inicial ficou em aproximadamente 200 kB minificados, excluindo módulos carregados sob demanda.

O projeto apresenta um perfil ilustrativo de demonstração e não possui autenticação de usuário. A verificação de IA local cobriu o modo sem provedor configurado. Temperatura, vazão e abertura do choke não fazem parte do contrato de telemetria do episódio. Todas as simulações usam a amostra Petrobras 3W incluída no workspace.
