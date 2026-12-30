import { FAMILIES, METRICS, type Family, type MetricKey } from "./analysis/catalog";
import { dataset, type Observation } from "./analysis/dataset";
import { analyze } from "./analysis/run";
import * as s from "./analysis/stats";
import type { Chart } from "./analysis/types";

export type Signal = { id: string; level: "bad" | "watch"; title: string; detail: string; question: string };
const LINES = [["HOME", "ALG-2", "Home"], ["PRO", "ALG-1", "Pro 1"], ["PRO", "ALG-2", "Pro 2"], ["MINI", "ALG-2", "Mini"]] as const;
const official = (o: Observation) => !o.pilot && o.round === o.lastRound && o.algorithm === o.serviceAlgorithm;

export function dashboard() {
  const { observations, latest, changes } = dataset();
  const rows = observations.filter(official);
  const back = (months: number) => { const d = new Date(latest); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months + 1, 1)).toISOString().slice(0, 10); };
  const year = back(12), quarter = back(3), before = back(6);

  const lines = LINES.map(([family, algorithm, label]) => {
    const mine = rows.filter((o) => o.family === family && o.algorithm === algorithm);
    const metrics = Object.fromEntries((Object.keys(METRICS) as MetricKey[]).map((key) => {
      const chart = analyze("metric_trend", { family, algorithm, metric: key, period: "12M" }).panels[0].charts[0].chart as Extract<Chart, { kind: "trend" }>;
      const now = s.mean(mine.filter((o) => o.madeOn >= quarter).map((o) => o.values[key]!));
      const then = s.mean(mine.filter((o) => o.madeOn >= before && o.madeOn < quarter).map((o) => o.values[key]!));
      return [key, { chart: { ...chart, changes: [] }, now, then }];
    })) as unknown as Record<MetricKey, { chart: Chart; now: number; then: number }>;
    return { id: `${family}-${algorithm}`, label, metrics };
  });

  // 최근 3개월을 그 전 9개월과 비교해 눈에 띄게 달라진 지표를 찾는다.
  const signals: Signal[] = [];
  for (const [family, algorithm, label] of LINES)
    for (const m of Object.values(METRICS)) {
      if (m.better === "zero") continue;
      const mine = rows.filter((o) => o.family === family && o.algorithm === algorithm && o.madeOn >= year);
      const recent = mine.filter((o) => o.madeOn >= quarter).map((o) => o.values[m.key]!);
      const past = mine.filter((o) => o.madeOn < quarter).map((o) => o.values[m.key]!);
      const diff = s.mean(recent) - s.mean(past);
      const test = s.anova([past, recent]);
      if (test.p >= 0.01) continue;
      const bad = m.better === "low" ? diff > 0 : diff < 0;
      const unit = m.unit === "%" ? "%p" : ` ${m.unit}`;
      signals.push({ id: `${label}-${m.key}`, level: bad ? "bad" : "watch", title: `${label} ${m.label} ${bad ? "악화" : "개선"}`, detail: `최근 3개월 평균 ${s.mean(recent).toFixed(m.digits)}${m.unit}, 그 전 9개월보다 ${diff > 0 ? "+" : ""}${diff.toFixed(m.digits)}${unit}`, question: `최근 3개월 ${label} 제품의 ${m.label} 지표가 ${bad ? "나빠진" : "좋아진"} 이유를 찾아줘` });
    }
  signals.sort((a, b) => (a.level === b.level ? 0 : a.level === "bad" ? -1 : 1));

  const recentLots = [...new Map(observations.filter((o) => o.madeOn >= quarter && !o.pilot).map((o) => [o.lot, o])).values()];
  return {
    latest, lines, signals,
    summary: {
      lots: recentLots.length, held: recentLots.filter((o) => o.status === "보류").length,
      retest: recentLots.filter((o) => o.lastRound > 1).length,
      byFamily: (Object.keys(FAMILIES) as Family[]).map((f) => ({ family: FAMILIES[f], lots: recentLots.filter((o) => o.family === f).length })),
    },
    held: [...new Map(rows.filter((o) => o.status === "보류").map((o) => [o.lot, o])).values()].slice(-6).reverse().map((o) => ({ lot: o.lot, product: String(o.factors.product), madeOn: o.madeOn, cv: o.values.precision_cv!, enzyme: String(o.factors.enzyme_lot) })),
    changes: [...changes].reverse(),
    metrics: Object.values(METRICS),
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
