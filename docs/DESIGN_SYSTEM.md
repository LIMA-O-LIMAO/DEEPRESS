# Design System DEEPRESS

O ambiente usa superfícies claras e trilho de navegação em azul petróleo. O tema escuro usa os mesmos papéis semânticos em superfícies próprias. As cores e os tokens estão em [operations.css](../frontend/src/operations.css). Gráfico e gêmeo mantêm estilos locais com acesso aos tokens do ambiente.

| Papel | Valor claro | Aplicação |
| --- | --- | --- |
| Azul petróleo | `#0B282F` | Sidebar e valores de alto contraste |
| Verde petróleo | `#087D80` | Ações principais e foco |
| Turquesa | `#66C9BF` | Destaque na navegação e no tema escuro |
| Fundo institucional | `#F2F4EF` | Área de trabalho |
| Branco | `#FFFFFF` | Painéis e seletores |
| Laranja | `#D77D40` | Simulação ou atenção, acompanhado de texto |
| Vermelho | `#D64545` | Marca de divergência, acompanhada de texto |
| Azul digital | `#2863A3` | Indicador do modelo virtual no tema claro |

A interface declara Inter com fontes nativas de contingência. A telemetria declara IBM Plex Mono, Cascadia Mono e Consolas. Os nomes servem à seleção local de fontes. A folha de estilo usa texto de severidade com cores mais escuras no tema claro para legibilidade.

## Componentes

- Cabeçalho com contexto global, seleção do poço, saúde da API, alertas do replay e perfil ilustrativo. O horário de recebimento do episódio aparece junto ao instante histórico.
- Indicadores em quatro colunas no desktop e duas em telas menores. Os cartões vinculam-se à rota de detalhe.
- Painéis de operações com títulos curtos, dados densos e bordas discretas. Em telas menores, gráfico, 3D e detalhes empilham.
- Status com texto e marcador. Pressão ausente aparece como traço ou indicação de indisponibilidade. Uma falha aplicada aparece como simulação mesmo antes de o diagnóstico detectar divergência.
- Seletores, botões e links têm nomes acessíveis e foco visível. Preferência por movimento reduzido desativa a animação do skeleton.
- WebGL indisponível conserva uma lista textual de sensores, valores, histórico e estados. O gráfico aceita navegação por teclado e mantém rótulos explícitos.
