# Referência SIMAM e adaptação DEEPRESS

Consulta em 3 de dezembro de 2026. A página pública do RigView Nexus descreve monitoramento, tendências, cenário simulado e exploração de equipamentos com telemetria contextual. O estudo público mostra a composição entre contexto do ativo, métricas, estado e revisão de cenários. São descrições do fornecedor. [RigView Nexus](https://oil-gas-twin.simamdigital.com/) · [Estudo de gêmeos industriais](https://www.simamdigital.com/case-study-nda-industrial-digital-twin-prototypes.html)

A leitura automatizada de [dashboard](https://oil-gas-twin.simamdigital.com/dashboard) ficou indisponível. O host de acesso ao navegador não respondeu e a ferramenta de computador recusou acesso à janela do Chrome. O link público da imagem do estudo também não abriu nesse ambiente. A observação direta de sidebar, cabeçalho, densidade de grid, modais, filtros, eventos de clique, câmeras, transições, zoom dos gráficos e responsividade da SIMAM permanece pendente.

| Componente SIMAM | Equivalente DEEPRESS | Funcionalidade existente | Alteração implementada | Critério de validação |
| --- | --- | --- | --- | --- |
| Visão operacional com ativo, métricas e eventos, documentada | Visão geral de pressão | Poço, métricas, sensores e replay em páginas existentes | Indicadores vinculados a rotas e contexto compartilhado no cabeçalho | Trocar poço muda episódio, valores, gráfico e 3D em conjunto |
| Exploração espacial e inspeção por equipamento, descritas | Gêmeo do poço com seleção | Three.js, órbita, cena procedural e quatro pontos de pressão | Modos, camadas, isolamento, sete conjuntos e inspeção do histórico | Seleção no 3D identifica a mesma tag em instrumentação e gráfico |
| Tendências e análise, descritas | Séries P-TPT e três pressões alternativas | Recharts e limite empírico | Eixo temporal, zoom, CSV, legenda e seleção de amostras | CSV e tooltip mostram as unidades e os valores originais |
| Revisão de cenários, descrita | Falha demonstrativa do P-TPT | Desconexão, leitura travada, deriva, retorno e reinício | Simulação acessível na navegação e refletida nos painéis | Desconexão oculta a série física, mantém estimativa elegível e respeita recusa |
| Contexto espacial com estado, descrito | Diagnóstico, histórico e estados de sensores | Estado e séries da API | Painel 3D, alertas e visualização por condição | Status textual distingue leitura física, falha simulada e saída virtual |
| Mapa de calor, telemetria em tempo real e integrações industriais, anunciados | Pressões históricas associadas aos instrumentos | Amostra local Petrobras 3W e quatro canais de pressão | Destaque categórico por condição e perspectiva de pressão | Conferir a origem 3W e ausência de medidas para temperatura, vazão e abertura |

A organização interna, a identidade em azul petróleo, os gráficos e a geometria procedural são escolhas próprias da DEEPRESS. O benchmark orienta a proximidade entre ativo, telemetria, histórico e cenário. A amostra 3W fornece os valores do produto.
