"""Relatórios do DEEPRESS: detecção do pedido, pacote de dados e PDF.
Salvar como backend/relatorio.py  (requer: pip install reportlab)"""
import re
from datetime import datetime
from io import BytesIO
from statistics import median
from xml.sax.saxutils import escape

from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

# ----------------------------------------------------------------------------
# 1) Detectar se a mensagem pede um relatório, e de quê
# ----------------------------------------------------------------------------
GATILHO = re.compile(r'relat[óo]rio|compar|ranking|panorama', re.I)
GERAL = re.compile(r'\bgeral\b|todos os po|ranking|panorama', re.I)
_P = r'(?:well-?|po[çc]os?\s*)'
_N = r'0*\d{1,5}'
PREFIXADO = re.compile(
    rf'{_P}{_N}(?:\s*(?:,|e|com|x|vs|versus)\s*(?:o\s+|a\s+)?(?:{_P})?{_N})*', re.I)


def _nome(n):
    return f'WELL-{int(n):05d}'


def extrair_pocos(msg, validos):
    nums = []
    for m in PREFIXADO.finditer(msg):
        nums += re.findall(r'\d+', m.group(0))
    if not nums and re.search(r'compar|versus|\bvs\b', msg, re.I):
        nums = re.findall(r'\b\d{1,5}\b', msg)
    ids, invalidos = [], []
    for n in nums:
        w = _nome(n)
        destino = ids if w in validos else invalidos
        if w not in destino:
            destino.append(w)
    return ids, invalidos


def detectar(msg, validos, atual):
    """None = conversa normal. Senão {'tipo': poco|comparacao|geral|erro, 'pocos': [...]}"""
    if not GATILHO.search(msg):
        return None
    ids, invalidos = extrair_pocos(msg, validos)
    if invalidos:
        return dict(tipo='erro', invalidos=invalidos)
    if re.search(r'compar', msg, re.I) and len(ids) == 1 and ids[0] != atual:
        ids = [atual, ids[0]]
    if len(ids) >= 2:
        return dict(tipo='comparacao', pocos=ids[:4])
    if GERAL.search(msg):
        return dict(tipo='geral', pocos=[])
    return dict(tipo='poco', pocos=[ids[0] if ids else atual])


# ----------------------------------------------------------------------------
# 2) Pacotes de dados (os números vêm daqui; o Gemini só redige o texto)
# ----------------------------------------------------------------------------
def _r(x, n=2):
    return None if x is None else round(float(x), n)


BENCHMARK_ORIGEM = 'Benchmark histórico arquivado (data/metrics.json): 27 poços, 18 sinais de entrada, amostragem de 30 s. Experimento distinto do modelo atual de três pressões; ranking e cenários não são métricas do painel atual.'

def _linha(w, mj):
    a, b = mj['per_well_A'].get(w), mj['per_well_B'].get(w)
    cov, q = mj['cov_B'].get(w), mj['q_well'].get(w)
    return dict(
        poco=w,
        mape_poco_novo_pct=_r(a), mape_com_historico_pct=_r(b),
        cobertura_faixa_pct=_r(cov * 100, 1) if cov is not None else None,
        faixa_pct=_r(q * 100, 2) if q is not None else None,
        incerteza_alta=(q > .15) if q is not None else None)


def _ranking(mj):
    ordem = sorted(mj['per_well_B'], key=lambda w: mj['per_well_B'][w])
    return {w: i + 1 for i, w in enumerate(ordem)}, len(ordem)


def _ref(mj):
    return dict(
        mediana_mape_poco_novo_pct=_r(median(mj['per_well_A'].values())),
        mediana_mape_com_historico_pct=_r(median(mj['per_well_B'].values())),
        cobertura_alvo_pct=mj['summary']['falha_com_historico'].get('cobertura_alvo_pct'))


def pacote_geral(mj):
    linhas = sorted((_linha(w, mj) for w in mj['per_well_B']),
                    key=lambda l: l['mape_com_historico_pct'])
    d = mj['summary']['dados']
    return dict(
        tipo='geral', origem_benchmark=BENCHMARK_ORIGEM, titulo='Comparativo geral dos poços', arquivo='relatorio-geral',
        base_de_dados={k: d.get(k) for k in ('linhas_amostradas', 'pocos', 'instancias', 'passo_s')},
        resumo_poco_novo=mj['summary']['poco_novo'],
        resumo_com_historico=mj['summary']['falha_com_historico'],
        total_pocos=len(linhas),
        pocos_com_incerteza_alta=sum(1 for l in linhas if l['incerteza_alta']),
        melhores_5=linhas[:5], piores_5=linhas[-5:], tabela=linhas)


def pacote_comparacao(pocos, mj):
    ordem, n = _ranking(mj)
    linhas = []
    for w in pocos:
        l = _linha(w, mj)
        l['posicao_ranking'] = ordem.get(w)
        linhas.append(l)
    return dict(
        tipo='comparacao', origem_benchmark=BENCHMARK_ORIGEM, titulo='Comparação entre poços: ' + ' x '.join(pocos),
        arquivo='comparacao-' + '-'.join(w.replace('WELL-', '') for w in pocos),
        total_pocos_no_ranking=n, referencia_global=_ref(mj), pocos=linhas)


def pacote_poco(w, mj, q, metricas, episodios, estado, atual):
    ordem, n = _ranking(mj)
    d = dict(
        tipo='poco', origem_benchmark=BENCHMARK_ORIGEM, titulo=f'Relatório do poço {w}', arquivo=f'relatorio-{w}', poco=w,
        posicao_ranking=ordem.get(w), total_pocos_no_ranking=n,
        referencia_global=_ref(mj), indicadores=_linha(w, mj),
        faixa_incerteza_pct=_r(q * 100, 2), incerteza_alta=bool(q > .15),
        metricas_modelo=metricas, total_episodios=len(episodios), episodios=episodios[:30])
    if estado and w == atual:
        d['sessao_atual'] = estado
    return d


# ----------------------------------------------------------------------------
# 3) PDF
# ----------------------------------------------------------------------------
NAVY, TEAL, GRAY = colors.HexColor('#183c55'), colors.HexColor('#176d76'), colors.HexColor('#7f9ba9')
_SUBST = str.maketrans({'≥': '>=', '≤': '<=', '≈': '~', '→': '->', '−': '-', '\u202f': ' ', '\u00a0': ' '})
ROTULOS = {
    'mape_poco_novo_pct': 'MAPE poço novo (%)',
    'mape_com_historico_pct': 'MAPE com histórico (%)',
    'cobertura_faixa_pct': 'Cobertura da faixa (%)',
    'faixa_pct': 'Faixa de incerteza (%)',
    'incerteza_alta': 'Incerteza alta',
    'posicao_ranking': 'Posição no ranking (1 = menor erro)',
}


def _limpa(s):
    return str(s).translate(_SUBST).encode('cp1252', 'replace').decode('cp1252')


def _fmt(v):
    if v is None:
        return '-'
    if isinstance(v, bool):
        return 'sim' if v else 'não'
    if isinstance(v, float):
        return f'{v:.4f}'.rstrip('0').rstrip('.')
    return str(v)


def _plano(d, prefixo=''):
    for k, v in d.items():
        nome = f'{prefixo}{k}'.replace('_', ' ')
        if isinstance(v, dict):
            yield from _plano(v, nome + ' / ')
        elif not isinstance(v, (list, tuple)):
            yield nome, _fmt(v)


def _estilos():
    base = dict(fontName='Helvetica', textColor=colors.HexColor('#142638'))
    return dict(
        marca=ParagraphStyle('marca', fontName='Helvetica-Bold', fontSize=9, textColor=TEAL, leading=11),
        titulo=ParagraphStyle('titulo', fontName='Helvetica-Bold', fontSize=18, textColor=NAVY, leading=22, spaceAfter=2),
        sub=ParagraphStyle('sub', fontSize=8.5, leading=11, textColor=colors.HexColor('#536779'), **{k: v for k, v in base.items() if k != 'textColor'}),
        h2=ParagraphStyle('h2', fontName='Helvetica-Bold', fontSize=11, textColor=NAVY, leading=14, spaceBefore=10, spaceAfter=3),
        body=ParagraphStyle('body', fontSize=9.5, leading=13.5, **base),
        cel=ParagraphStyle('cel', fontSize=8, leading=10, **base),
        aviso=ParagraphStyle('aviso', fontSize=7.5, leading=10, textColor=colors.HexColor('#536779'), fontName='Helvetica-Oblique'),
    )


def _p(txt, estilo):
    return Paragraph(escape(_limpa(txt)), estilo)


def _estilo_tabela(cab=True):
    est = [('FONTSIZE', (0, 0), (-1, -1), 8), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
           ('GRID', (0, 0), (-1, -1), .4, colors.HexColor('#dce5ec')),
           ('ROWBACKGROUNDS', (0, 1 if cab else 0), (-1, -1), [colors.white, colors.HexColor('#f4f8fa')]),
           ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)]
    if cab:
        est += [('BACKGROUND', (0, 0), (-1, 0), NAVY), ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold')]
    return TableStyle(est)


def _kv(pares, st, larguras=(7.5 * cm, 9.5 * cm)):
    linhas = [[_p(k, st['cel']), _p(v, st['cel'])] for k, v in pares]
    t = Table(linhas, colWidths=[v * 16.5 / 17 for v in larguras])
    t.setStyle(_estilo_tabela(cab=False))
    return t


def _grade(cabecalho, linhas, larguras):
    est = ParagraphStyle('grade', fontName='Helvetica', fontSize=7.5, leading=9.5, wordWrap='CJK')
    head = ParagraphStyle('grade-head', parent=est, fontName='Helvetica-Bold', textColor=colors.white)
    dados = [[_p(c, head) for c in cabecalho]] + [[_p(c, est) for c in l] for l in linhas]
    t = Table(dados, colWidths=[v * 16.5 / 17 for v in larguras], repeatRows=1)
    t.setStyle(_estilo_tabela())
    return t


def _texto(story, texto, st):
    for bruto in (texto or '').split('\n'):
        l = bruto.strip()
        if not l:
            story.append(Spacer(1, 4))
            continue
        titulo = len(l) < 60 and l == l.upper() and any(c.isalpha() for c in l)
        story.append(_p(l, st['h2'] if titulo else st['body']))


def _grafico(linhas):
    d = Drawing(480, 210)
    c = VerticalBarChart()
    c.x, c.y, c.width, c.height = 45, 35, 410, 135
    c.data = [[l['mape_poco_novo_pct'] or 0 for l in linhas],
              [l['mape_com_historico_pct'] or 0 for l in linhas]]
    c.categoryAxis.categoryNames = [l['poco'] for l in linhas]
    c.bars[0].fillColor, c.bars[1].fillColor = GRAY, TEAL
    c.valueAxis.valueMin = 0
    c.categoryAxis.labels.fontSize = c.valueAxis.labels.fontSize = 8
    d.add(c)
    d.add(Rect(45, 190, 8, 8, fillColor=GRAY, strokeColor=None))
    d.add(String(57, 191, 'MAPE poço novo (%)', fontSize=8))
    d.add(Rect(170, 190, 8, 8, fillColor=TEAL, strokeColor=None))
    d.add(String(182, 191, 'MAPE com histórico (%)', fontSize=8))
    return d


def _secoes_poco(rel, st, story):
    ind = rel.get('indicadores', {})
    pares = [(ROTULOS.get(k, k), _fmt(v)) for k, v in ind.items() if k != 'poco']
    pares.insert(0, ('Posição no ranking (1 = menor erro)',
                     f"{_fmt(rel.get('posicao_ranking'))} de {_fmt(rel.get('total_pocos_no_ranking'))}"))
    ref = rel.get('referencia_global', {})
    pares += [('Mediana global MAPE poço novo (%)', _fmt(ref.get('mediana_mape_poco_novo_pct'))),
              ('Mediana global MAPE com histórico (%)', _fmt(ref.get('mediana_mape_com_historico_pct')))]
    story += [_p('Indicadores do poço', st['h2']), _kv(pares, st)]

    met = list(_plano(rel.get('metricas_modelo') or {}))
    if met:
        story += [_p('Métricas do modelo (teste)', st['h2']), _kv(met, st)]

    eps = rel.get('episodios') or []
    if eps:
        story += [_p(f"Episódios de teste ({len(eps)} de {rel.get('total_episodios', len(eps))})", st['h2']),
                  _grade(['Episódio', 'Pontos', 'Início', 'MAPE (%)', 'Faixa (%)', 'Variação (%)'],
                         [[e.get('id'), e.get('pontos'), e.get('inicio'), _fmt(e.get('mape_pct')),
                           _fmt(e.get('faixa_pct')), _fmt(e.get('variacao_pct'))] for e in eps],
                         [5 * cm, 1.8 * cm, 4.2 * cm, 2 * cm, 2 * cm, 2 * cm])]

    ses = dict(rel.get('sessao_atual') or {})
    if ses:
        eventos = ses.pop('eventos_ate_agora', []) or []
        sinais = ses.pop('sinais_com_dado', {}) or {}
        story += [_p('Sessão atual na tela (simulação)', st['h2']), _kv(list(_plano(ses)), st)]
        if eventos:
            story += [Spacer(1, 6), _grade(['Evento', 'Modo', 'Instante'],
                                           [[e.get('tipo'), e.get('modo') or '-', e.get('instante')] for e in eventos],
                                           [4 * cm, 5 * cm, 8 * cm])]
        sem = [k for k, v in sinais.items() if not v]
        if sem:
            story += [Spacer(1, 4), _p('Sinais sem dado neste instante: ' + ', '.join(sem), st['cel'])]


def _secoes_comparacao(rel, st, story):
    pocos = rel.get('pocos', [])
    cab = ['Indicador'] + [p['poco'] for p in pocos]
    chaves = ['posicao_ranking', 'mape_poco_novo_pct', 'mape_com_historico_pct',
              'cobertura_faixa_pct', 'faixa_pct', 'incerteza_alta']
    larg = [5.6 * cm] + [(17 - 5.6) / max(len(pocos), 1) * cm] * len(pocos)
    story += [_p('Indicadores lado a lado', st['h2']),
              _grade(cab, [[ROTULOS[k]] + [_fmt(p.get(k)) for p in pocos] for k in chaves], larg)]
    if pocos and all(p.get(k) is not None for p in pocos for k in ('mape_poco_novo_pct','mape_com_historico_pct')):
        story += [Spacer(1, 8), _grafico(pocos)]
    ref = rel.get('referencia_global', {})
    story += [_p('Referência global (mediana dos poços)', st['h2']),
              _kv([('MAPE poço novo (%)', _fmt(ref.get('mediana_mape_poco_novo_pct'))),
                   ('MAPE com histórico (%)', _fmt(ref.get('mediana_mape_com_historico_pct'))),
                   ('Cobertura alvo (%)', _fmt(ref.get('cobertura_alvo_pct')))], st)]


def _secoes_geral(rel, st, story):
    b = rel.get('base_de_dados', {})
    story += [_p('Base de dados', st['h2']),
              _kv([(k, _fmt(v)) for k, v in b.items()] +
                  [('Poços com incerteza alta (> 15%)', f"{_fmt(rel.get('pocos_com_incerteza_alta'))} de {_fmt(rel.get('total_pocos'))}")], st),
              _p('Todos os poços (ordenados pelo menor erro com histórico)', st['h2']),
              _grade(['Poço', 'MAPE novo (%)', 'MAPE c/ hist. (%)', 'Cobertura (%)', 'Faixa (%)', 'Incerteza alta'],
                     [[l['poco'], _fmt(l['mape_poco_novo_pct']), _fmt(l['mape_com_historico_pct']),
                       _fmt(l['cobertura_faixa_pct']), _fmt(l['faixa_pct']), _fmt(l['incerteza_alta'])]
                      for l in rel.get('tabela', [])],
                     [3.2 * cm, 2.8 * cm, 3 * cm, 2.8 * cm, 2.6 * cm, 2.6 * cm])]


def gerar_pdf(rel):
    st = _estilos()
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                            topMargin=1.8 * cm, bottomMargin=1.8 * cm,
                            title=_limpa(rel.get('titulo', 'Relatório DEEPRESS')), author='DEEPRESS')
    story = [_p('DEEPRESS · SENSOR VIRTUAL DE PRESSÃO', st['marca']),
             _p(rel.get('titulo', 'Relatório'), st['titulo']),
             _p('Gerado em ' + datetime.now().strftime('%d/%m/%Y %H:%M') +
                ' · replay de dados reais 3W, com falhas exclusivamente simuladas', st['sub']),
             Spacer(1, 8)]
    if rel.get('origem_benchmark'):
        story += [_p(rel['origem_benchmark'], st['aviso']), Spacer(1, 6)]
    _texto(story, rel.get('texto'), st)
    story.append(Spacer(1, 6))
    {'poco': _secoes_poco, 'comparacao': _secoes_comparacao, 'geral': _secoes_geral}.get(
        rel.get('tipo'), lambda *a: None)(rel, st, story)
    story += [Spacer(1, 12),
              _p('Modelo experimental. A estimativa não substitui instrumentação de segurança. ' +
                 ('Texto demonstrativo elaborado diretamente dos dados das tabelas.' if rel.get('modo_texto') == 'demonstracao' else 'O texto deste relatório foi redigido por IA a partir dos dados das tabelas.'), st['aviso'])]

    def rodape(canvas, d):
        canvas.setFont('Helvetica', 8)
        canvas.setFillColor(GRAY)
        canvas.drawRightString(A4[0] - 2 * cm, 1.1 * cm, f'DEEPRESS · página {d.page}')

    doc.build(story, onFirstPage=rodape, onLaterPages=rodape)
    return buf.getvalue()