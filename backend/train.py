"""Modelo individual DEEPRESS: regressão linear + XGBoost dos resíduos.
Todas as pressões da fonte em Pa; internamente, o treinamento usa bar.
"""
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import r2_score
from xgboost import XGBRegressor

DATA = Path(__file__).resolve().parent.parent / 'data'
TARGET = 'P-TPT'
FEATURES = ['P-ANULAR', 'P-MON-CKP', 'P-JUS-CKGL']
COLS = [TARGET, *FEATURES]
BAR = 100000.0


def load_data():
    """Amostra original do projeto, ou CSV real de contingência se faltar PyArrow."""
    try:
        df = pd.read_parquet(DATA / 'sample.parquet', columns=['timestamp', 'well', 'instance', 'folder', *COLS])
        source = '3W Petrobras · sample.parquet (amostra do projeto)'
    except (ImportError, FileNotFoundError):
        df = pd.read_csv(DATA / 'sample_demo.csv')
        source = '3W Petrobras · sample_demo.csv (WELL-00001, contingência)'
    df['timestamp'] = pd.to_datetime(df['timestamp'], errors='coerce')
    df = df.dropna(subset=['timestamp', 'well', 'instance']).copy()
    for c in COLS:
        v = pd.to_numeric(df[c], errors='coerce') / BAR
        # Filtro exploratório, não representa limites de segurança do poço.
        df[c] = v.where(np.isfinite(v) & (v > 0) & (v <= 1000))
    # Excluir duplicações idênticas e timestamps com medições conflitantes.
    df = df.sort_values(['well', 'timestamp', 'instance'])
    df = df.drop_duplicates(['well', 'timestamp', *COLS])
    df = df.loc[~df.duplicated(['well', 'timestamp'], keep=False)]
    return df.reset_index(drop=True), source


def split_well(d):
    d = d.sort_values('timestamp').reset_index(drop=True)
    # 60% ajuste, 10% calibração da faixa, 30% teste final.
    a, b = int(len(d)*.60), int(len(d)*.70)
    tr = d.iloc[:a].dropna(subset=COLS)
    ca = d.iloc[a:b].dropna(subset=COLS)
    te = d.iloc[b:].copy()
    if len(tr) < 100 or len(ca) < 30 or len(te.dropna(subset=COLS)) < 30 or tr[TARGET].nunique() < 2:
        raise ValueError('Histórico insuficiente para treino, calibração e teste independentes.')
    return tr, ca, te


def fit_well(d):
    tr, ca, te = split_well(d)
    X, y = tr[FEATURES], tr[TARGET]
    linear = LinearRegression().fit(X, y)
    xgb = XGBRegressor(objective='reg:squarederror', n_estimators=500,
        learning_rate=.03, max_depth=4, min_child_weight=10, subsample=.8,
        colsample_bytree=1., reg_alpha=.1, reg_lambda=1., tree_method='hist',
        random_state=42, n_jobs=2)
    xgb.fit(X, y - linear.predict(X))
    def predict(x):
        return linear.predict(x) + xgb.predict(x)
    # Faixa empírica relativa com quantil de calibração separado do teste.
    cp = predict(ca[FEATURES]); cy = ca[TARGET].to_numpy()
    score = np.abs(cp-cy) / np.maximum(np.abs(cp), 1e-6)
    k = min(len(score), int(np.ceil((len(score)+1)*.90)))
    q = float(np.sort(score)[k-1])
    valid = te[FEATURES].notna().all(axis=1)
    te['est'] = np.nan
    te.loc[valid, 'est'] = predict(te.loc[valid, FEATURES])
    te['fora_faixa'] = valid & ((te[FEATURES] < X.min()) | (te[FEATURES] > X.max())).any(axis=1)
    # Não entregar pressão negativa ou não finita.
    te['est'] = te['est'].where(np.isfinite(te['est']) & (te['est'] > 0))
    ok = te.dropna(subset=['est', TARGET]); real = ok[TARGET].to_numpy(); pred = ok['est'].to_numpy()
    if not len(ok):
        raise ValueError('Nenhuma estimativa válida no teste.')
    e = pred-real; ae = np.abs(e)
    metrics = dict(poco=str(d['well'].iloc[0]), modelo='Regressão Linear + XGBoost',
        treino=len(tr), calibracao=len(ca), teste=len(te), avaliados=len(ok),
        mae_bar=float(ae.mean()), rmse_bar=float(np.sqrt(np.mean(e**2))),
        mape_pct=float((ae/real).mean()*100), r2=float(r2_score(real,pred)) if np.ptp(real)>0 else None,
        p95_bar=float(np.quantile(ae,.95)), erro_max_bar=float(ae.max()), vies_bar=float(e.mean()),
        acertos_1bar_pct=float((ae<=1).mean()*100), faixa_pct=q*100,
        cobertura_pct=float((ae<=q*np.abs(pred)).mean()*100),
        estimativas_pct=float(te['est'].notna().mean()*100),
        treino_ate=str(tr['timestamp'].max()), teste_inicio=str(te['timestamp'].min()))
    return {'linear':linear,'xgb':xgb,'q':q,'test':te,'metrics':metrics}

if __name__ == '__main__':
    import argparse, json
    p=argparse.ArgumentParser(); p.add_argument('--well',default='WELL-00024'); args=p.parse_args()
    df, source=load_data(); d=df[df.well==args.well]
    if d.empty: raise SystemExit(f'Poço não encontrado: {args.well}. Fonte: {source}')
    result=fit_well(d)
    print(json.dumps({'fonte':source, **result['metrics']}, ensure_ascii=False, indent=2))
