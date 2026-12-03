# Integração do gêmeo digital

O gêmeo renderiza uma geometria conceitual sem escala e usa as leituras do episódio Petrobras 3W no índice corrente do replay. O dashboard e o monitoramento exibem a mesma experiência 3D disponível na rota `#/twin`.

## Uso

1. Selecione o poço e o episódio no cabeçalho e escolha um instante no controle do replay.
2. Use **Perspectiva** para alternar entre visão geral, vista elevada, plataforma, submarino, árvore de natal, corte do poço, instrumentação e diagnóstico de falhas.
3. Arraste para orbitar ou use as opções de zoom e **Restaurar câmera**. Com o canvas focado, as setas movem a câmera e `Ctrl` com as setas gira a vista.
4. Selecione um sensor na cena ou na lista. O painel exibe a leitura, estado, timestamp e últimas amostras. No P-TPT, também exibe a estimativa experimental, sua faixa empírica e o estado da substituição. Use **Isolar sensor** para focalizá-lo e **Camadas** para controlar os grupos da cena.
5. Selecione um equipamento na cena ou no menu **Equipamentos** para consultar sua função no esquema.

| Marcador | Posição representada | Fonte |
| --- | --- | --- |
| P-TPT | Árvore de natal molhada | `leitura_bar` e `status` |
| P-TPT-V | Marcador digital junto ao P-TPT | `estimado_bar`, `inf_bar`, `sup_bar` e `origem` |
| P-ANULAR | Espaço entre a coluna e o revestimento | `sinais["P-ANULAR"]` |
| P-MON-CKP | A montante do choke de produção | `sinais["P-MON-CKP"]` |
| P-JUS-CKGL | A jusante do choke de gas lift | `sinais["P-JUS-CKGL"]` |

A legenda e os estados textuais distinguem disponibilidade, divergência, falta de sinal, falha simulada e estimativa virtual. O marcador virtual contextualiza o resultado do modelo. A origem da pressão apresentada indica se o backend aceitou a substituição.

## Sincronização com a simulação

```mermaid
flowchart LR
    U["Instante e cenário escolhidos"] --> F["API de episódios · modo e índice"]
    F --> R["Replay e eventos · App.jsx"]
    R --> T["Twin · marcador físico e painel do sensor"]
    R --> G["Gráfico · curva, faixa e marcadores temporais"]
    R --> A["Instrumentação, alertas e análise de confiabilidade"]
```

Para conferir a integração, pause o replay em uma amostra e simule **Desconexão**. Veja a ausência da leitura do P-TPT, o realce do instrumento e o evento no gráfico. Compare o valor apresentado, a faixa empírica e os sinais alternativos. Se o backend recusar a substituição, a pressão apresentada permanece indisponível. Em **Restabelecer P-TPT**, avance no replay para conferir o retorno da leitura histórica. Esses controles operam no episódio armazenado em memória e na API demonstrativa de replay.

## Renderização e fallback

`ReplayPanels.jsx` carrega `Twin.jsx` de forma assíncrona. `twinScene.js` constrói as malhas procedurais, os materiais compartilhados, elementos instanciados e pontos selecionáveis do modelo original da DEEPRESS. O carregamento usa o código local da aplicação, sem arquivos de malha ou textura externos. `twinTelemetry.js` traduz o contrato de episódios para estados e leituras dos marcadores.

O renderizador agenda quadros em alterações de câmera, telemetria ou dimensões. O `ResizeObserver` ajusta o canvas e a densidade de pixels é limitada. As transições de câmera respeitam a preferência de movimento reduzido. A desmontagem cancela quadros e observadores, remove eventos e libera geometrias, materiais e contexto WebGL. Uma interrupção do WebGL mantém a seleção e os dados pela lista de instrumentos enquanto a cena fica indisponível. A geometria representa posições funcionais esquemáticas e aplica-se apenas à visualização do protótipo. Consulte o [relatório de testes](RELATORIO_TESTES.md) para o estado da validação por navegador e dispositivo.
