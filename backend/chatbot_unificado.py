"""Chat do Unificado integrado ao contexto de replay da DEMO (2)."""
import json
import os
import re
from pathlib import Path
from typing import Literal
from fastapi import HTTPException, Request, Response
from pydantic import BaseModel, Field
from chat import ask_gemini, REPORT_SYSTEM
from chat_grounding import grounded_answer
from ai_assistant import answer_question, _chat_response
import relatorio as rel


def register_chat(app, get_well, episodes, build_ai_context, rate_limit, report_request, wells):
    path = Path(__file__).resolve().parent.parent / 'data' / 'metrics.json'
    benchmark = json.loads(path.read_text(encoding='utf-8')) if path.exists() else None

    class History(BaseModel):
        role: Literal['user', 'assistant']
        content: str = Field(min_length=1, max_length=1000)

    class ChatRequest(report_request):
        question: str = Field(min_length=1, max_length=1000)
        history: list[History] = Field(default_factory=list, max_length=8)
        selected_sensor: str = Field(default='P-TPT', max_length=32)

    class PdfRequest(BaseModel):
        relatorio: dict

    @app.get('/api/chat/status')
    def chat_status():
        return {'configured': bool(os.getenv('GEMINI_API_KEY', '').strip())}

    @app.post('/api/chat')
    def chat(body: ChatRequest, request: Request):
        rate_limit(request)
        message = body.question.strip()
        if not message:
            raise HTTPException(422, 'Mensagem vazia.')
        valid = set(wells) | (set(benchmark['per_well_B']) if benchmark else set())
        req = rel.detectar(message, valid, body.well)
        key = bool(os.getenv('GEMINI_API_KEY', '').strip())
        if req and req['tipo'] == 'erro':
            return {'content': 'Poço(s) não encontrado(s): ' + ', '.join(req['invalidos']), 'mode': 'demonstracao', 'relatorio': None}
        context = build_ai_context(body)
        context['selected_sensor'] = body.selected_sensor if body.selected_sensor in ['P-TPT', *context['features']] else 'P-TPT'
        # Preserve the DEMO's factual/local replies, using Gemini for other questions when configured.
        history = [x.model_dump() for x in body.history]
        if not req:
            if grounded_answer(context, message, history) is not None or not key:
                return answer_question(context, message, history)
            try:
                text = ask_gemini(json.dumps(context, ensure_ascii=False, default=str),
                                  [{'role': x['role'], 'text': x['content']} for x in history], message)
                return _chat_response(context, text, 'provider', model=os.getenv('GEMINI_MODEL', 'gemini-2.5-flash'))
            except Exception as exc:
                raise HTTPException(502, 'Falha ao consultar o Gemini. Confira a configuração, conexão e cota.') from exc
        if not benchmark:
            raise HTTPException(503, 'Benchmark histórico indisponível.')
        if req['tipo'] == 'geral':
            package = rel.pacote_geral(benchmark)
        elif req['tipo'] == 'comparacao':
            package = rel.pacote_comparacao(req['pocos'], benchmark)
        else:
            well = req['pocos'][0]
            if well not in wells:
                raise HTTPException(422, 'Poço sem histórico elegível carregado. Consulte o comparativo geral.')
            result = get_well(well)
            sample = context['current_sample']
            state = {k: v for k,v in sample.items() if k != 'input_signals_bar'}
            state['sinais_com_dado'] = {k: v is not None for k,v in sample['input_signals_bar'].items()}
            state['eventos_ate_agora'] = [dict(tipo=event['tipo'], modo=event['modo'], instante=str(result['episodes'][body.episode_id][0].timestamp.iloc[event['indice']])) for event in (e.model_dump() for e in body.simulation_events) if event['indice'] <= (body.current_index or 0)] if well == body.well else []
            package = rel.pacote_poco(well, benchmark, result['q'], result['metrics'], episodes(well), state, body.well)
        if key:
            try:
                text = ask_gemini(json.dumps(package, ensure_ascii=False, default=str), [], message, REPORT_SYSTEM)
            except Exception as exc:
                raise HTTPException(502, 'Falha ao consultar o Gemini. Confira a configuração, conexão e cota.') from exc
        else:
            # No invented AI text: structured metrics remain available in PDF without a key.
            text = f"RESUMO\n{package['titulo']}. Relatório demonstrativo gerado diretamente dos dados disponíveis.\n\nRESSALVAS\n{rel.BENCHMARK_ORIGEM}\nConsulte as tabelas no PDF. Não substitui instrumentação de segurança."
        package.update(texto=text, modo_texto='generativa' if key else 'demonstracao')
        return {'content': text, 'resposta': text, 'mode': package['modo_texto'], 'model': os.getenv('GEMINI_MODEL', 'gemini-2.5-flash') if key else None, 'relatorio': package}

    @app.post('/api/relatorio/pdf')
    def pdf(body: PdfRequest, request: Request):
        rate_limit(request)
        package = body.relatorio
        if package.get('tipo') not in ('poco', 'comparacao', 'geral'):
            raise HTTPException(422, 'Tipo de relatório inválido.')
        if len(json.dumps(package, ensure_ascii=False)) > 300000:
            raise HTTPException(413, 'Relatório muito grande.')
        try:
            content = rel.gerar_pdf(package)
        except Exception as exc:
            raise HTTPException(422, 'Não foi possível gerar o PDF deste relatório.') from exc
        name = re.sub(r'[^\w.-]', '_', str(package.get('arquivo', 'relatorio')))[:100] + '.pdf'
        return Response(content, media_type='application/pdf', headers={'Content-Disposition': f'attachment; filename="{name}"'})
