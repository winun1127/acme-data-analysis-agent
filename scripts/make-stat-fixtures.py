"""SciPy와 statsmodels로 통계 기준값을 만든다. 실행: python scripts/make-stat-fixtures.py"""
import json
import numpy as np
from scipy import stats
from statsmodels.stats.multicomp import pairwise_tukeyhsd
from statsmodels.stats.multitest import multipletests

rng = np.random.default_rng(7)
cases = []
for sizes, shift in [((12, 15, 9), 0.0), ((30, 25), 0.6), ((8, 40, 22, 17), 0.35), ((5, 6, 7, 5, 9), 0.5)]:
    groups = [np.round(rng.normal(3 + i * shift, 0.5 + 0.1 * i, n), 2).tolist() for i, n in enumerate(sizes)]
    flat = np.concatenate(groups)
    label = np.concatenate([[i] * len(g) for i, g in enumerate(groups)])
    f, k, l = stats.f_oneway(*groups), stats.kruskal(*groups), stats.levene(*groups)
    cases.append(dict(groups=groups, f=f.statistic, fp=f.pvalue, h=k.statistic, hp=k.pvalue, w=l.statistic, wp=l.pvalue,
                      tukey=pairwise_tukeyhsd(flat, label).pvalues.tolist()))
corr = []
for n, b in [(10, 0.2), (60, 0.5), (200, 0.1)]:
    x = np.round(rng.normal(45, 7, n), 1); y = np.round(3 + b * (x - 45) / 7 + rng.normal(0, 0.6, n), 2)
    p, s, l = stats.pearsonr(x, y), stats.spearmanr(x, y), stats.linregress(x, y)
    corr.append(dict(x=x.tolist(), y=y.tolist(), r=p.statistic, p=p.pvalue, rho=s.statistic, rhop=s.pvalue, slope=l.slope, intercept=l.intercept))
trend = []
for y in [rng.normal(0, 1, 12) + np.arange(12) * 0.2, rng.normal(0, 1, 6), np.round(rng.normal(0, 1, 24) + np.arange(24) * 0.05, 1), rng.normal(0, 1, 50)]:
    k = stats.kendalltau(np.arange(len(y)), y)
    trend.append(dict(y=y.tolist(), tau=k.statistic, p=k.pvalue))
p = [0.001, 0.2, 0.03, 0.04, 0.6, 0.012]
json.dump(dict(groups=cases, corr=corr, trend=trend, bh=dict(p=p, q=multipletests(p, method="fdr_bh")[1].tolist()),
               t975=[[df, stats.t.ppf(0.975, df)] for df in (3, 10, 50)]), open("tests/fixtures/stats.json", "w"))
