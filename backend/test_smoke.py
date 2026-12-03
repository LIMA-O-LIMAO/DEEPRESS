"""Smoke test: python backend/test_smoke.py (usa o primeiro poço elegível)."""
from main import wells, metrics, episodes, episode
w = wells()['default']
assert w, 'Sem poço elegível'
m = metrics(w)
assert m['treino'] > 0 and m['avaliados'] > 0
items = episodes(w)
assert items, 'Sem episódios'
e = episode(items[0]['id'], well=w, modo='desconexao', em=.4)
k = e['falha_simulada_em']
assert all(v is None for v in e['leitura_bar'][k:])
assert all(v != 'fisico' for v in e['origem'][k:])
assert len(e['estimado_bar']) == len(e['t'])
print('OK:', w, '| MAE:',m['mae_bar'],'bar | falha:',k)
# Falha manual no instante escolhido, preservando as leituras anteriores.
normal = episode(items[0]['id'], well=w, modo='nenhum', em=.4)
k = min(12, len(normal['t']) - 1)
manual = episode(items[0]['id'], well=w, modo='desconexao', indice=k)
assert manual['falha_simulada_em'] == k
assert manual['leitura_bar'][:k] == normal['leitura_bar'][:k]
assert all(v is None for v in manual['leitura_bar'][k:])
assert manual['estimado_bar'] == normal['estimado_bar']
assert manual['sinais'] == normal['sinais']
assert normal['falha_simulada_em'] is None
print('OK: acionamento manual e dados do modelo preservados')
