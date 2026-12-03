"""Replay de dados reais 3W, com falhas exclusivamente simuladas."""
from pathlib import Path
import os
from functools import lru_cache
from threading import RLock
from collections import defaultdict, deque
from time import monotonic
from typing import Literal
import numpy as np
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from train import load_data, split_well, fit_well, FEATURES, TARGET
from ai_assistant import (
    AIProviderError, analyze_reliability, answer_question, generate_report,
    status as ai_status,
)

DIST = Path(__file__).resolve().parent.parent / 'frontend' / 'dist'
df, SOURCE = load_data()
WELLS = {}
for w, d in df.groupby('well'):
    try:
        split_well(d)
    except ValueError:
        continue
    WELLS[w] = d
DEFAULT = 'WELL-00024' if 'WELL-00024' in WELLS else next(iter(WELLS), None)
LOCK = RLock()

@lru_cache(maxsize=2)
def trained(well):
    if well not in WELLS:
        raise HTTPException(404, 'Poço sem histórico elegível')
    try:
        result = fit_well(WELLS[well])
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    episodes = {}
    for inst, d in result['test'].groupby('instance'):
        d = d.sort_values('timestamp').reset_index(drop=True)
        ok = d.dropna(subset=[TARGET, 'est'])
        if len(d) < 2 or ok.empty:
            continue
        mape = float((abs(ok.est-ok[TARGET])/ok[TARGET]).mean()*100)
        var = float(ok[TARGET].std(ddof=0)/ok[TARGET].mean()*100)
        episodes[inst] = (d, mape, var)
    result['episodes'] = episodes
    return result

def get_well(well):
    # Um treinamento por vez, sem misturar históricos de poços.
    with LOCK:
        return trained(well or DEFAULT)

app = FastAPI(title='DEEPRESS — Sensor Virtual de Pressão')

class AIContextRequest(BaseModel):
    well: str = Field(min_length=1, max_length=64)
    episode_id: str = Field(min_length=1, max_length=128)
    failure_mode: Literal['desconexao', 'travado', 'deriva'] | None = None
    failure_index: int | None = Field(default=None, ge=0)
    current_index: int | None = Field(default=None, ge=0)

class SimulationEventRequest(BaseModel):
    tipo: Literal['falha', 'retorno']
    indice: int = Field(ge=0)
    modo: Literal['desconexao', 'travado', 'deriva'] | None = None

class ReportRequest(AIContextRequest):
    simulation_events: list[SimulationEventRequest] = Field(default_factory=list, max_length=500)

class ChatMessage(BaseModel):
    role: Literal['user', 'assistant']
    content: str = Field(min_length=1, max_length=1000)

class ChatRequest(AIContextRequest):
    question: str = Field(min_length=1, max_length=1000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=8)

AI_RATE_LIMIT = 12
AI_RATE_WINDOW = 60
AI_REQUESTS = defaultdict(deque)

def enforce_ai_rate_limit(request):
    client = request.client.host if request.client else 'unknown'
    now = monotonic()
    recent = AI_REQUESTS[client]
    while recent and now - recent[0] >= AI_RATE_WINDOW:
        recent.popleft()
    if len(recent) >= AI_RATE_LIMIT:
        raise HTTPException(429, 'Limite de solicitações de IA atingido. Aguarde um minuto.')
    recent.append(now)

def build_simulation_history(data, events):
    history = []
    active_failure = None
    previous_index = -1
    for event in events:
        if event.indice >= len(data):
            raise HTTPException(422, 'Índice de evento fora do episódio')
        if event.indice < previous_index:
            raise HTTPException(422, 'Eventos de simulação fora de ordem')

        timestamp = str(data.timestamp.iloc[event.indice])
        if event.tipo == 'falha':
            if active_failure is not None or event.modo is None:
                raise HTTPException(422, 'O histórico de falhas simuladas é inválido')
            active_failure = {
                'number': len(history) + 1,
                'mode': event.modo,
                'started_at': timestamp,
                'restored_at': None,
            }
            history.append(active_failure)
        else:
            if active_failure is None or event.modo is not None:
                raise HTTPException(422, 'O histórico de restabelecimentos é inválido')
            active_failure['restored_at'] = timestamp
            active_failure = None
        previous_index = event.indice
    return history

def build_ai_context(request):
    result = get_well(request.well)
    if request.episode_id not in result['episodes']:
        raise HTTPException(404, 'Episódio não encontrado para o poço selecionado')
    if (request.failure_mode is None) != (request.failure_index is None):
        raise HTTPException(422, 'Informe juntos o tipo e o índice da falha simulada')

    data, episode_mape, variation = result['episodes'][request.episode_id]
    metrics = result['metrics']
    if request.current_index is not None and request.current_index >= len(data):
        raise HTTPException(422, 'Índice atual fora do episódio')

    replay_mode = request.failure_mode or 'nenhum'
    replay = episode(
        request.episode_id,
        well=request.well,
        modo=replay_mode,
        em=.4,
        indice=request.failure_index,
    )
    current_index = request.current_index or 0
    simulation = None
    if request.failure_mode is not None:
        alert = replay['primeiro_alerta_em']
        simulation = {
            'mode': request.failure_mode,
            'starts_at': replay['t'][request.failure_index],
            'active_at_selected_point': current_index >= request.failure_index,
            'first_alert_at': replay['t'][alert] if alert is not None else None,
            'alert_delay_min': replay['atraso_alerta_min'],
            'divergence_points': replay['status'].count('divergencia'),
            'no_signal_points': replay['status'].count('sem_sinal'),
        }

    return {
        'well': request.well,
        'source': SOURCE,
        'model': metrics['modelo'],
        'target': TARGET,
        'features': FEATURES,
        'metrics': {
            key: metrics[key] for key in (
                'treino', 'calibracao', 'teste', 'avaliados', 'mae_bar',
                'mape_pct', 'r2', 'cobertura_pct', 'faixa_pct',
                'estimativas_pct', 'treino_ate', 'teste_inicio',
            )
        },
        'episode': {
            'id': request.episode_id,
            'samples': len(data),
            'start': replay['t'][0],
            'end': replay['t'][-1],
            'mape_pct': episode_mape,
            'variation_pct': variation,
            'missing_input_pct': round(float(data[FEATURES].isna().any(axis=1).mean() * 100), 2),
        },
        'simulation': simulation,
        'simulation_history': build_simulation_history(
            data, getattr(request, 'simulation_events', []),
        ),
        'current_sample': {
            'timestamp': replay['t'][current_index],
            'status': replay['status'][current_index],
            'origin': replay['origem'][current_index],
            'physical_reading_bar': replay['leitura_bar'][current_index],
            'displayed_pressure_bar': replay['pressao_apresentada_bar'][current_index],
            'estimated_bar': replay['estimado_bar'][current_index],
            'interval_pct': replay['faixa_pct'],
            'outside_training_range': replay['fora_faixa'][current_index],
            'high_uncertainty': replay['incerteza_alta'],
            'input_signals_bar': {
                signal: replay['sinais'][signal][current_index]
                for signal in FEATURES
            },
            'missing_inputs': [
                signal for signal, values in replay['sinais'].items()
                if values[current_index] is None
            ],
        },
        'scope': 'Replay histórico; falhas exclusivamente simuladas; sem telemetria ao vivo.',
    }

@app.get('/api/ai/status')
def get_ai_status():
    return {**ai_status(), "chat_configured": bool(os.getenv("GEMINI_API_KEY", "").strip())}

@app.post('/api/ai/report')
def ai_report(body: ReportRequest, request: Request):
    enforce_ai_rate_limit(request)
    context = build_ai_context(body)
    try:
        return generate_report(context)
    except AIProviderError as exc:
        raise HTTPException(502, str(exc)) from exc

@app.post('/api/ai/reliability')
def ai_reliability(body: ReportRequest, request: Request):
    enforce_ai_rate_limit(request)
    context = build_ai_context(body)
    try:
        return analyze_reliability(context)
    except AIProviderError as exc:
        raise HTTPException(502, str(exc)) from exc

@app.post('/api/ai/chat')
def ai_chat(body: ChatRequest, request: Request):
    enforce_ai_rate_limit(request)
    context = build_ai_context(body)
    history = [message.model_dump() for message in body.history]
    try:
        return answer_question(context, body.question, history)
    except AIProviderError as exc:
        raise HTTPException(502, str(exc)) from exc

def clean(a):
    return [round(float(v), 4) if np.isfinite(v) else None for v in np.asarray(a, float)]

@app.get('/api/health')
def health():
    return {'ok':bool(WELLS),'pocos_elegiveis':len(WELLS),'fonte':SOURCE}

@app.get('/api/wells')
def wells():
    return {'default':DEFAULT, 'fonte':SOURCE, 'pocos':sorted(WELLS)}

@app.get('/api/metrics')
def metrics(well: str | None = None):
    return {**get_well(well)['metrics'], 'fonte':SOURCE}

@app.get('/api/episodes')
def episodes(well: str | None = None):
    result=get_well(well); q=result['q']
    rows=[dict(id=k,poco=str(d.well.iloc[0]),pontos=len(d),inicio=str(d.timestamp.iloc[0]),
        mape_pct=round(m,4),faixa_pct=round(q*100,3),variacao_pct=round(v,3))
        for k,(d,m,v) in result['episodes'].items()]
    return sorted(rows,key=lambda r:(r['inicio'],r['id']))

@app.get('/api/episodes/{inst}')
def episode(inst: str, well: str | None = None,
            modo: str = Query('nenhum', pattern='^(nenhum|desconexao|travado|deriva)$'),
            em: float = Query(.4, ge=.05, le=.95),
            indice: int | None = None):
    result=get_well(well or inst.split('_')[0]); q=result['q']
    if inst not in result['episodes']:
        raise HTTPException(404,'Episódio não encontrado')
    d,mape,_=result['episodes'][inst]; n=len(d)
    real=d[TARGET].to_numpy(float); est=d.est.to_numpy(float)
    lo,hi=est*(1-q),est*(1+q)
    if indice is not None and not 0 <= indice < n:
        raise HTTPException(422,'Índice da falha fora do episódio')
    k=indice if indice is not None else min(n-1,max(1,int(n*em)))
    reading=real.copy()
    if modo=='desconexao': reading[k:]=np.nan
    elif modo=='travado': reading[k:]=reading[max(0,k-1)]
    elif modo=='deriva': reading[k:]=real[k:]*(1+.30*np.linspace(0,1,n-k))
    outside=np.isfinite(reading)&np.isfinite(est)&((reading<lo)|(reading>hi))
    run=0; status=[]
    for i in range(n):
        # Não atravessar grandes lacunas como se as amostras fossem consecutivas.
        if i and (d.timestamp.iloc[i]-d.timestamp.iloc[i-1]).total_seconds()>60: run=0
        run=run+1 if outside[i] else 0
        status.append('sem_sinal' if not np.isfinite(reading[i]) else 'divergencia' if run>=5 else 'ok')
    falha=k if modo!='nenhum' else None
    alert=next((i for i in range(k if falha is not None else 0,n) if status[i]!='ok'),None)
    fora=d.fora_faixa.to_numpy(bool)
    # Modelo experimental: fora do domínio, ou entrada indisponível, não assumir substituição confiável.
    virtual_ok=np.isfinite(est)&~fora&(q<=.15)
    output=np.where(np.isfinite(reading),reading,np.where(virtual_ok,est,np.nan))
    origins=np.where(np.isfinite(reading),'fisico',np.where(virtual_ok,'virtual','indisponivel'))
    return dict(id=inst,poco=str(d.well.iloc[0]),modo=modo,falha_simulada_em=falha,
        primeiro_alerta_em=alert,atraso_alerta_pontos=alert-k if alert is not None and falha is not None else None,
        atraso_alerta_min=(d.timestamp.iloc[alert]-d.timestamp.iloc[k]).total_seconds()/60 if alert is not None and falha is not None else None,
        faixa_pct=round(q*100,3),incerteza_alta=bool(q>.15),t=[str(x) for x in d.timestamp],
        real_bar=clean(real),leitura_bar=clean(reading),estimado_bar=clean(est),inf_bar=clean(lo),sup_bar=clean(hi),
        pressao_apresentada_bar=clean(output),origem=origins.tolist(),fora_faixa=fora.tolist(),status=status,
        sinais={s:clean(d[s]) for s in FEATURES},sinais_ausentes_pct={s:round(float(d[s].isna().mean())*100,2) for s in FEATURES},mape_pct=round(mape,4))

# Chatbot Unificado: somente novas rotas, preservando as APIs da DEMO.
from chatbot_unificado import register_chat
register_chat(app, get_well, episodes, build_ai_context, enforce_ai_rate_limit, ReportRequest, WELLS)

if DIST.is_dir():
    app.mount('/assets',StaticFiles(directory=DIST/'assets'),name='assets')
    @app.get('/')
    def index(): return FileResponse(DIST/'index.html')
