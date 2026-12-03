"""Respostas rastreáveis a perguntas sobre os dados do replay DEEPRESS."""
import re
import unicodedata

SENSORS = {
    "P-ANULAR": ("pressão no espaço anular", ("p anular", "espaco anular", "pressao anular", "anular")),
    "P-MON-CKP": ("pressão a montante do choke de produção", ("p mon ckp", "montante do choke", "choke de producao")),
    "P-JUS-CKGL": ("pressão a jusante do choke de gas lift", ("p jus ckgl", "jusante do choke", "gas lift")),
    "P-TPT": ("pressão-alvo da árvore submarina", ("p tpt", "ptpt", "arvore submarina")),
}
MODES = {"desconexao": "desconexão", "travado": "leitura travada", "deriva": "deriva"}
FOLLOW_UPS = {
    "current": ["Qual é o intervalo da estimativa?", "Por que a estimativa pode ser recusada?"],
    "signals": ["Quais sinais estão indisponíveis?", "Qual é a pressão apresentada do P-TPT?"],
    "interval": ["Como interpretar a cobertura observada?"],
    "refusal": ["Quais sinais estão indisponíveis?", "Qual é o intervalo da estimativa?"],
    "simulation": ["Qual é o estado do P-TPT neste instante?", "Quando o alerta foi detectado?"],
    "quality": ["O que significa MAE?", "Qual é o intervalo da estimativa?"],
    "greeting": ["Qual é a pressão apresentada do P-TPT?", "Por que a estimativa pode ser recusada?", "Quais sinais estão indisponíveis?"],
    "unsupported": ["Quais sinais de entrada o modelo usa?", "Qual é a pressão apresentada do P-TPT?"],
}


def normalize(text):
    characters = unicodedata.normalize("NFKD", text.casefold())
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in characters if not unicodedata.combining(c))))


def has(query, *phrases):
    return any(f" {phrase} " in f" {query} " for phrase in phrases)


def mentions(query):
    return [sensor for sensor, (_, aliases) in SENSORS.items() if has(query, *aliases)]


def classify(question):
    query = normalize(question)
    signals = mentions(query)
    if query in {"oi", "ola", "bom dia", "boa tarde", "boa noite", "ajuda", "o que voce sabe responder"}:
        return "greeting"
    if has(query, "setpoint", "manobra", "como operar", "e seguro", "posso continuar",
           "devo desligar", "devo abrir", "devo fechar", "o que devo fazer") and not has(query, "simular"):
        return "operational"
    if has(query, "temperatura", "vazao", "volume produzido", "abertura do choke", "vibracao", "corrosao") and (
        len(query.split()) <= 5 or signals or has(query, "do poco", "do oleo", "dos sensores", "no painel",
                                                  "instante", "agora", "replay", "leitura", "deepress", "disponivel")
    ):
        return "unsupported"
    if has(query, "ao vivo", "tempo real", "previsao futura", "amanha", "daqui a", "prever o futuro") and (
        signals or has(query, "pressao", "sensores", "poco", "telemetria", "replay")
    ):
        return "live_data"
    if has(query, "recusa", "recusou", "recusado", "recusada", "fora da faixa de treino",
           "por que nao aparece", "por que nao tem estimativa", "por que nao ha estimativa"):
        return "refusal"
    if has(query, "sinais ausentes", "sinais faltam", "sinais estao indisponiveis", "entradas indisponiveis",
           "sinais disponiveis", "quais sensores", "sinais de entrada", "entradas do modelo", "quais sao os sinais"):
        return "signals"
    if has(query, "episodio") and has(query, "intervalo de tempo", "intervalo de datas", "inicio", "fim", "periodo", "comeca", "termina"):
        return "episode"
    if has(query, "intervalo", "limite superior", "limite inferior", "limites da estimativa",
           "faixa da estimativa", "faixa neste instante", "faixa em bar") or (
        has(query, "faixa", "incerteza") and has(query, "bar", "instante", "agora")
    ):
        return "interval"
    if has(query, "mae", "mape", "r2", "r 2", "r quadrado", "erro absoluto medio", "erro percentual",
           "coeficiente de determinacao", "cobertura", "confiabilidade", "confiavel", "faixa", "incerteza"):
        if not re.search(r"\bmãe\b", question, re.IGNORECASE) or has(query, "erro", "metrica"):
            return "quality"
    if has(query, "quando o alerta", "alerta", "atraso", "simulacao", "simular", "falha", "desconexao",
           "desconectar", "travado", "travada", "deriva", "restabelecer", "restaurar", "perde sinal", "sem sinal"):
        return "simulation"
    if has(query, "variacao", "tendencia", "subiu", "caiu", "mudou", "amostra anterior"):
        return "trend"
    if has(query, "diferenca", "diferente", "comparacao", "compare", "comparar", "vs", "erro neste instante") and (
        signals or has(query, "pressao", "estimativa", "leitura", "fisica", "virtual", "erro neste instante")
    ):
        return "comparison"
    if has(query, "resumo do poco", "resumo do instante", "resuma o instante", "resuma o estado", "diagnostico do instante"):
        return "summary"
    if has(query, "o que e p tpt", "funcao do p tpt", "p tpt significa", "sensor alvo",
           "o que e sensor virtual", "como funciona o sensor virtual"):
        return "target"
    if signals and any(sensor != "P-TPT" for sensor in signals):
        return "signals"
    if has(query, "qual modelo", "qual e o modelo", "como funciona o modelo") or has(
        query, "modelo", "xgboost", "regressao", "como foi treinado", "calibracao"
    ) and not has(
        query, "pressao", "valor", "estimativa do modelo", "estimativa agora"
    ):
        return "model"
    if signals or has(query, "estado do sensor", "estado atual", "leitura atual", "estimativa",
                      "pressao virtual", "sensor selecionado", "canal selecionado", "status") or (
        has(query, "pressao") and (len(query.split()) <= 4 or has(
            query, "instante", "atual", "agora", "apresentada", "replay", "poco", "fisica", "leitura", "tela", "sensor"
        ))
    ):
        return "current"
    if has(query, "episodio", "periodo selecionado", "quantas amostras", "quantos registros"):
        return "episode"
    if has(query, "fonte", "origem dos dados", "dataset", "petrobras", "dados historicos", "base de dados"):
        return "data"
    if has(query, "llm", "ia generativa", "inteligencia artificial", "assistente", "chat"):
        return "assistant"
    if has(query, "gemeo digital", "modelo 3d", "cena 3d"):
        return "digital_twin"
    if has(query, "navegacao", "navegar", "menu", "funcionalidades"):
        return "navigation"
    return None


def follow_up(question, history):
    query = normalize(question)
    if not has(query, "isso", "esse valor", "essa faixa", "esse sensor", "e agora", "e se",
               "explique melhor", "mais detalhes", "por que", "e qual", "o que significa"):
        return None
    for message in reversed(history):
        if message.get("role") == "user" and isinstance(message.get("content"), str):
            prior = message["content"]
            topic = classify(prior)
            if topic and topic not in {"greeting", "operational", "unsupported", "live_data"}:
                return prior, topic
    return None


def bar(value):
    if value is None:
        return "indisponível"
    number = f"{value:.4f}".rstrip("0").rstrip(".")
    if "." not in number:
        number += ".0"
    return f"{number} bar"


def pct(value, digits=2):
    return "indisponível" if value is None else f"{value:.{digits}f}%"


def simulation_active(context):
    return bool((context.get("simulation") or {}).get("active_at_selected_point"))


def reading_label(context):
    return "Leitura simulada" if simulation_active(context) else "Leitura física histórica"


def quality_answer(context, query):
    metrics = context["metrics"]
    answers = []
    if has(query, "mae", "erro absoluto medio"):
        value = metrics["mae_bar"]
        if has(query, "o que e", "o que significa", "como interpretar"):
            intro = f"MAE é o erro absoluto médio. No teste de {context['well']}, foi {value:.4f} bar."
        else:
            intro = f"O MAE no teste de {context['well']} foi {value:.4f} bar, o erro absoluto médio das estimativas."
        answers.append(f"{intro} Um erro menor significa menor erro médio; não há um limite universal de aprovação.")
    if has(query, "mape", "erro percentual"):
        answers.append(f"MAPE (erro percentual absoluto médio): {pct(metrics['mape_pct'], 4)} no teste e "
                       f"{pct(context['episode']['mape_pct'])} no episódio selecionado.")
    if has(query, "r2", "r 2", "r quadrado", "coeficiente de determinacao"):
        value = metrics["r2"]
        if value is None:
            answers.append("O R² está indisponível neste teste.")
        elif value < 0:
            answers.append(f"R² no teste: {value:.4f}. O ajuste foi pior que o de um preditor constante no valor médio observado.")
        else:
            answers.append(f"R² no teste: {value:.4f}. Mais próximo de 1 indica melhor ajuste neste recorte.")
    if not answers or has(query, "cobertura", "incerteza", "faixa", "confiabilidade", "confiavel"):
        coverage = metrics["cobertura_pct"]
        delta = coverage - 90
        relation = ("igual ao alvo nominal de 90%" if abs(delta) < 0.005 else
                    f"{abs(delta):.2f} pontos percentuais {'acima' if delta > 0 else 'abaixo'} do alvo nominal de 90%")
        answers.append(f"A faixa empírica cobriu {pct(coverage)} dos pontos avaliados no teste, {relation}. "
                       f"A faixa calibrada foi ±{pct(metrics['faixa_pct'], 3)} e "
                       f"{pct(metrics['estimativas_pct'])} das amostras tiveram estimativa calculável.")
        answers.append("Esses indicadores descrevem o teste histórico. A cobertura futura e a aprovação operacional exigem validação específica.")
    return "\n\n".join(answers)


def refusal_answer(context):
    sample = context["current_sample"]
    reasons = []
    if sample.get("missing_inputs"):
        reasons.append("entradas ausentes: " + ", ".join(sample["missing_inputs"]))
    elif sample.get("estimated_bar") is None:
        reasons.append("estimativa não calculável neste ponto")
    if sample.get("outside_training_range"):
        reasons.append("entradas fora dos extremos observados no treino")
    if sample.get("high_uncertainty"):
        reasons.append(f"faixa calibrada de ±{pct(sample.get('interval_pct'), 3)} acima do critério experimental de 15%")

    origin = sample["origin"]
    if origin == "indisponivel":
        outcome = "A substituição foi recusada. A pressão apresentada está indisponível."
        if sample.get("estimated_bar") is not None:
            outcome += f" A estimativa de {bar(sample['estimated_bar'])} permanece apenas para diagnóstico."
    elif origin == "virtual":
        outcome = f"A substituição foi aceita neste instante. O painel apresenta {bar(sample['displayed_pressure_bar'])} do sensor virtual experimental."
    else:
        outcome = f"{reading_label(context)} em uso. O painel não precisou substituir o P-TPT neste instante."
    if reasons:
        detail = "\n\nCondição do modelo: " + ". ".join(reason[0].upper() + reason[1:] for reason in reasons) + "."
    elif origin == "indisponivel":
        detail = "\n\nO contexto não detalha qual critério impediu a substituição."
    else:
        detail = "\n\nA substituição depende de uma estimativa calculável, entradas no domínio observado e faixa empírica de até 15%."
    return outcome + detail


def signals_answer(context, requested):
    sample = context["current_sample"]
    inputs = sample.get("input_signals_bar", {})
    tags = requested or context["features"]
    lines = [
        f"• {tag}: {bar(inputs.get(tag))}. Mede {SENSORS[tag][0]}."
        for tag in tags if tag in inputs and tag in SENSORS
    ]
    if "P-TPT" in requested:
        lines.append(f"• P-TPT: {bar(sample.get('physical_reading_bar'))} ({reading_label(context).lower()}).")
    missing = [tag for tag in sample.get("missing_inputs", []) if tag in tags]
    if missing:
        lines.append("Entradas ausentes no instante: " + ", ".join(missing) + ".")
    return "\n".join(lines) or "Não há valores desse canal no contexto do episódio."


def current_answer(context):
    sample = context["current_sample"]
    state = {"ok": "sem divergência detectada", "sem_sinal": "sem sinal", "divergencia": "divergência detectada"}
    origin = {"fisico": reading_label(context).lower(), "virtual": "estimativa virtual experimental", "indisponivel": "substituição recusada"}
    lines = [
        f"P-TPT apresentado: {bar(sample.get('displayed_pressure_bar'))} ({origin.get(sample['origin'], 'origem não informada')}).",
        f"• {reading_label(context)}: {bar(sample.get('physical_reading_bar'))}.",
        f"• Estimativa calculada: {bar(sample.get('estimated_bar'))}.",
        f"• Estado do canal no replay: {state.get(sample.get('status'), 'não identificado')}.",
    ]
    return "\n".join(lines)


def interval_answer(context):
    sample = context["current_sample"]
    low, high = sample.get("interval_lower_bar"), sample.get("interval_upper_bar")
    if low is None or high is None:
        return "O intervalo empírico em bar está indisponível no instante selecionado."
    use = " A estimativa pode ser consultada para diagnóstico; a substituição foi recusada." if sample["origin"] == "indisponivel" else ""
    return (f"O intervalo empírico do P-TPT neste instante vai de {bar(low)} a {bar(high)}, "
            f"com estimativa de {bar(sample.get('estimated_bar'))}.{use} "
            "A faixa foi calibrada no histórico e não representa um limite de segurança.")


def comparison_answer(context, signals):
    sample = context["current_sample"]
    inputs = {**sample.get("input_signals_bar", {}), "P-TPT": sample.get("physical_reading_bar")}
    if len(signals) > 2:
        return "Quais dois canais você quer comparar neste instante?"
    if len(signals) == 2:
        first, second = signals
        left, right = inputs.get(first), inputs.get(second)
        if left is None or right is None:
            return f"Falta leitura de pelo menos um dos canais: {first} {bar(left)}, {second} {bar(right)}."
        return f"{first}: {bar(left)}. {second}: {bar(right)}. Diferença absoluta: {bar(abs(left - right))}."
    if signals and signals[0] != "P-TPT":
        return f"Com qual canal você quer comparar {signals[0]}?"
    physical, estimate = sample.get("physical_reading_bar"), sample.get("estimated_bar")
    if physical is None or estimate is None:
        return (f"{reading_label(context)}: {bar(physical)}. Estimativa calculada: {bar(estimate)}. "
                "A diferença exige os dois valores no mesmo instante.")
    return (f"{reading_label(context)}: {bar(physical)}. Estimativa calculada: {bar(estimate)}. "
            f"Diferença absoluta: {bar(abs(physical - estimate))}.")


def trend_answer(context, tag):
    sample = context["current_sample"]
    previous = sample.get("previous_sample") or {}
    if tag == "P-TPT":
        current = sample.get("physical_reading_bar")
        before = previous.get("physical_reading_bar")
    else:
        current = sample.get("input_signals_bar", {}).get(tag)
        before = previous.get("input_signals_bar", {}).get(tag)
    if current is None or before is None:
        return f"A variação do {tag} exige duas leituras consecutivas disponíveis. Ela está indisponível para este instante."
    delta = round(current - before, 4)
    motion = "subiu" if delta > 0 else "caiu" if delta < 0 else "manteve-se no mesmo valor"
    change = f" {bar(abs(delta))}" if delta else ""
    provenance = f" {reading_label(context)}." if tag == "P-TPT" else ""
    return f"O {tag} {motion}{change}, de {bar(before)} para {bar(current)}, em relação à amostra anterior.{provenance}"


def simulation_answer(context, query):
    simulation = context.get("simulation")
    if has(query, "como simular", "como ativar", "como desconectar", "onde simular", "como restaurar", "como restabelecer"):
        return ("Na Visão geral ou em Monitoramento, escolha o episódio e o instante. Selecione desconexão, leitura travada ou deriva e clique em "
                "Simular falha. Use Restabelecer P-TPT para recuperar a leitura histórica a partir do instante selecionado.")
    if has(query, "o que e", "o que significa", "como funciona"):
        if has(query, "travada", "travado", "congelada"):
            return "Na leitura travada, o replay repete a amostra P-TPT anterior à falha a partir do instante escolhido. A estimativa continua usando os três sinais de entrada."
        if has(query, "deriva"):
            return "Na deriva, o replay aplica um desvio crescente à leitura histórica do P-TPT, chegando a +30% no fim do trecho. A estimativa do modelo continua independente desse desvio."
    sample = context["current_sample"]
    if has(query, "perde sinal", "sem sinal") and not has(query, "alerta", "quando o alerta"):
        explanation = ("Quando o P-TPT perde sinal, o painel usa a estimativa virtual apenas se as entradas e a faixa empírica satisfizerem os critérios experimentais.")
        if sample["status"] == "sem_sinal":
            return explanation + "\n\n" + refusal_answer(context)
        if not simulation_active(context):
            return explanation + " O P-TPT tem sinal no instante selecionado."
    if not simulation:
        return ("Não há falha simulada ativa neste instante. Na desconexão, o replay omite a leitura física; o painel só exibe "
                "a estimativa virtual quando os critérios experimentais de substituição são satisfeitos.")
    mode = MODES.get(simulation["mode"], simulation["mode"])
    if not simulation_active(context):
        return f"A simulação de {mode} começa em {simulation['starts_at']}, após o instante selecionado."
    observed = simulation.get("first_alert_at")
    if observed and observed <= context["current_sample"]["timestamp"]:
        delay = simulation.get("alert_delay_min")
        timing = f" após {delay:g} min de simulação" if delay is not None else ""
        alert = f"O primeiro alerta até este instante foi em {observed}{timing}."
    else:
        alert = "Nenhum alerta foi observado até o instante selecionado."
    content = f"Falha simulada ativa: {mode}, desde {simulation['starts_at']}. {alert}"
    if has(query, "estimativa", "modelo", "sinais de entrada"):
        content += " A simulação altera a leitura P-TPT. Os três sinais de entrada e os valores calculados pelo modelo são preservados."
    return content


def grounded_answer(context, question, history):
    query = normalize(question)
    topic = classify(question)
    if topic == "operational":
        return topic, ("O chat explica dados históricos e critérios experimentais. Para decisões de operação ou segurança, "
                       "consulte o procedimento aprovado e a equipe responsável.")
    prior = follow_up(question, history)
    if topic is None and prior:
        topic = prior[1]
        query = f"{normalize(prior[0])} {query}"
        prefix = "Complementando sua pergunta anterior: "
    else:
        prefix = ""
    if topic is None:
        return None

    signals = mentions(query)
    selected = context.get("selected_sensor") or "P-TPT"
    if selected not in SENSORS:
        selected = "P-TPT"
    if topic == "current" and not signals and selected in context["features"] and not has(
        query, "estimativa", "virtual", "apresentada"
    ):
        topic, signals = "signals", [selected]
    if topic == "quality":
        content = quality_answer(context, query)
    elif topic == "signals":
        if not signals and has(query, "sinais estao indisponiveis", "sinais ausentes", "sinais faltam", "entradas indisponiveis"):
            missing = context["current_sample"].get("missing_inputs", [])
            content = ("Entradas do modelo ausentes neste instante: " + ", ".join(missing) + "."
                       if missing else "As três entradas do modelo estão disponíveis neste instante.")
        else:
            content = signals_answer(context, signals)
    elif topic == "current":
        content = current_answer(context)
    elif topic == "summary":
        content = current_answer(context) + "\n\n" + refusal_answer(context)
    elif topic == "interval":
        content = interval_answer(context)
    elif topic == "refusal":
        content = refusal_answer(context)
    elif topic == "comparison":
        content = comparison_answer(context, signals)
    elif topic == "trend":
        content = trend_answer(context, signals[0] if signals else selected)
    elif topic == "simulation":
        content = simulation_answer(context, query)
    elif topic == "model":
        content = (f"O modelo por poço usa {context['model']}. A regressão estima o P-TPT e o XGBoost ajusta os resíduos. "
                   f"As entradas são {', '.join(context['features'])}. A divisão é cronológica: 60% treino, 10% calibração, 30% teste.")
    elif topic == "data":
        metrics = context["metrics"]
        content = (f"Fonte do replay de {context['well']}: {context['source']}. O teste cronológico começa em "
                   f"{metrics['teste_inicio']}, com {metrics['treino']} amostras de treino, "
                   f"{metrics['calibracao']} de calibração e {metrics['teste']} de teste.")
    elif topic == "episode":
        episode = context["episode"]
        content = (f"Episódio {episode['id']}: {episode['samples']} registros, de {episode['start']} a {episode['end']}. "
                   f"O MAPE observado no recorte foi {pct(episode['mape_pct'])}.")
    else:
        content = {
            "target": (f"O P-TPT é o canal de pressão-alvo da árvore submarina. O modelo tenta reconstruí-lo com "
                       f"{', '.join(context['features'])}, sujeito aos critérios de recusa."),
            "assistant": ("O assistente responde localmente sobre os valores do replay, métricas e causas de recusa. "
                          "Um provedor generativo configurado amplia o suporte a perguntas abertas."),
            "unsupported": ("O episódio fornece somente quatro canais de pressão em bar. Temperatura, vazão, abertura do choke, "
                            "vibração e corrosão não estão disponíveis no contexto do replay."),
            "live_data": ("O DEEPRESS trabalha com o instante selecionado de um episódio histórico Petrobras 3W. "
                          "Telemetria ao vivo e previsões futuras não estão disponíveis."),
            "digital_twin": ("O gêmeo digital é uma representação conceitual. Selecione um sensor no 3D para realçar o mesmo canal "
                             "no gráfico e ver a leitura, estado e histórico disponíveis no replay."),
            "navigation": ("Use o cabeçalho para escolher o poço e o seletor de episódio para escolher o período. "
                           "Visão geral e Monitoramento reúnem os controles de simulação; Instrumentação permite selecionar canais."),
            "greeting": "Posso explicar a pressão no instante selecionado, os sinais do modelo, os alertas e os motivos de recusa. O que você quer verificar?",
        }[topic]
    return topic, prefix + content
