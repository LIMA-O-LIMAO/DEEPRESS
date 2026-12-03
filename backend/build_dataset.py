"""Prepara os dados reais do repositório Petrobras/3W para a DEEPRESS.
Ex.: python backend/build_dataset.py /caminho/3W/dataset --well WELL-00024 --step 10
Sem --well, inclui todos os poços reais disponíveis. Não inventa medições.
"""
import argparse
from pathlib import Path
import pandas as pd

FEATURES = ['P-TPT', 'P-ANULAR', 'P-MON-CKP', 'P-JUS-CKGL']
p = argparse.ArgumentParser(description=__doc__)
p.add_argument('dataset', type=Path)
p.add_argument('--well', help='Ex.: WELL-00024')
p.add_argument('--step', type=int, default=10, help='Amostra a cada N linhas (10 por padrão; 1 Hz na base)')
p.add_argument('--out', type=Path, default=Path(__file__).resolve().parent.parent/'data'/'sample.parquet')
a = p.parse_args()
if a.step < 1: p.error('--step precisa ser positivo')
files = sorted(a.dataset.rglob('WELL-*.parquet'))
if a.well: files = [f for f in files if f.stem.split('_')[0] == a.well]
if not files: raise SystemExit('Nenhum arquivo real encontrado. Confira o caminho e git lfs pull.')
parts=[]
for i,f in enumerate(files,1):
    d=pd.read_parquet(f, columns=FEATURES).iloc[::a.step].reset_index()
    if 'timestamp' not in d.columns: d=d.rename(columns={d.columns[0]:'timestamp'})
    d['instance']=f.stem; d['well']=f.stem.split('_')[0]; d['folder']=f.parent.name
    parts.append(d)
    if i%100==0: print(i,'/',len(files),flush=True)
df=pd.concat(parts,ignore_index=True)
a.out.parent.mkdir(parents=True,exist_ok=True)
df.to_parquet(a.out,index=False)
print(f'{len(df):,} registros | {df.well.nunique()} poços | {df.instance.nunique()} instâncias | {a.out}')
