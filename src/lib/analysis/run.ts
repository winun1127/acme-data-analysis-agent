import { FACTORS, FAMILIES, METRICS, NUMERIC, SCREENED, TOOL_LABELS, type AnalysisTool, type Factor, type Family, type Metric } from "./catalog";
import { dataset, type Observation } from "./dataset";
import { isTrue, parseFactor, select, type RawArgs, type Scope } from "./params";
import * as s from "./stats";
import { josa } from "../josa";
import { InputError, type Limits, type Panel, type Report, type Stat, type Table } from "./types";

const MIN_GROUP = 5;
const MAX_GROUPS = 14;
const ALPHA = 0.05;
const f = (v: number | null | undefined, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? "-" : v.toFixed(d));
const num = (v: number, d = 3) => (Number.isFinite(v) ? Number(v.toFixed(d)) : null);
const pText = (p: number) => (!Number.isFinite(p) ? "-" : p < 0.001 ? "< 0.001" : p.toFixed(3));
const signed = (v: number, d: number) => `${v >= 0 ? "+" : ""}${v.toFixed(d)}`;
const value = (o: Observation, m: Metric) => o.values[m.key]!;
const limitsOf = (family: Family, m: Metric): Limits => dataset().limits[`${family}|${m.key}`] ?? { lower: null, upper: null };
const passes = (v: number, l: Limits) => (l.lower === null || v >= l.lower) && (l.upper === null || v <= l.upper);
const limitText = (l: Limits, m: Metric) => (l.lower !== null && l.upper !== null ? `${l.lower} ~ ${l.upper}${m.unit}` : l.lower !== null ? `${l.lower}${m.unit} 이상` : l.upper !== null ? `${l.upper}${m.unit} 이하` : "없음");
const worse = (diff: number, m: Metric) => (m.better === "low" ? diff > 0 : m.better === "high" ? diff < 0 : false);

/** 제품군과 알고리즘이 다르면 섞지 않고 패널을 나눈다. */
function split(rows: Observation[], byAlgorithm = true) {
  const map = new Map<string, Observation[]>();
  for (const o of rows) {
    const key = byAlgorithm ? `${o.family} · ${o.algorithm}` : o.family;
    map.set(key, [...(map.get(key) ?? []), o]);
  }
  const order = Object.keys(FAMILIES);
  return [...map].sort(([a], [b]) => order.indexOf(a.split(" ")[0]) - order.indexOf(b.split(" ")[0]) || a.localeCompare(b)).map(([label, r]) => ({ label, rows: r, family: r[0].family }));
}

function dataTable(rows: Observation[], m: Metric, extra?: Factor): Table {
  return {
    title: "Lot 데이터",
    columns: ["lot", "제품", "생산일", "알고리즘", ...(extra ? [extra.label] : []), `${m.label} (${m.unit})`],
    rows: rows.map((o) => [o.lot, String(o.factors.product), o.madeOn, o.algorithm, ...(extra ? [o.factors[extra.key]] : []), num(value(o, m))]),
  };
}
const overview = (y: number[], l: Limits, m: Metric): Stat[] => {
  const pass = y.filter((v) => passes(v, l)).length;
  return [
    { label: "Lot 수", value: String(y.length) },
    { label: "평균", value: `${f(s.mean(y), m.digits)}${m.unit}`, hint: `표준편차 ${f(s.sd(y), m.digits)}` },
    { label: "기준 충족", value: `${f((pass / y.length) * 100, 1)}%`, hint: `기준 ${limitText(l, m)}`, tone: pass === y.length ? "good" : pass / y.length < 0.95 ? "bad" : undefined },
  ];
};

// ── 1. 추이 ────────────────────────────────────────────────────
function trend(raw: RawArgs, scope: Scope): Panel[] {
  const m = scope.metric;
  const bucket = /^(week|주)/i.test(raw.bucket ?? "") ? "week" : /^(quarter|분기)/i.test(raw.bucket ?? "") ? "quarter" : "month";
  const keyOf = (d: string) => {
    if (bucket === "month") return d.slice(0, 7);
    if (bucket === "quarter") return `${d.slice(0, 4)}-Q${Math.ceil(Number(d.slice(5, 7)) / 3)}`;
    const t = new Date(d);
    t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
    return t.toISOString().slice(0, 10);
  };
  return split(scope.rows).map(({ label, rows, family }) => {
    const buckets = new Map<string, number[]>();
    for (const o of rows) buckets.set(keyOf(o.madeOn), [...(buckets.get(keyOf(o.madeOn)) ?? []), value(o, m)]);
    const means = [...buckets.values()].map(s.mean);
    const center = s.mean(means);
    const spread = s.sd(means);
    const points = [...buckets].map(([x, v]) => ({ x, mean: num(s.mean(v))!, sd: v.length > 1 ? num(s.sd(v)) : null, n: v.length, flag: means.length >= 4 && Math.abs(s.mean(v) - center) > 2 * spread }));
    const limits = limitsOf(family, m);
    const stats = overview(rows.map((o) => value(o, m)), limits, m);
    let verdict = "구간이 4개보다 적어 추세를 판단하지 않았습니다.";
    if (points.length >= 4) {
      const mk = s.mannKendall(means);
      const change = means.at(-1)! - means.at(-2)!;
      const direction = mk.tau > 0 ? "올라가는" : "내려가는";
      const bad = worse(mk.tau, m);
      verdict = mk.p < ALPHA ? `${direction} 추세가 뚜렷합니다 (Mann-Kendall τ ${f(mk.tau)}, p ${pText(mk.p)}).${m.better === "zero" ? "" : bad ? " 나빠지는 방향입니다." : " 좋아지는 방향입니다."}` : `통계적으로 뚜렷한 추세는 없습니다 (Mann-Kendall τ ${f(mk.tau)}, p ${pText(mk.p)}).`;
      stats.push({ label: "추세", value: mk.p < ALPHA ? (mk.tau > 0 ? "상승" : "하락") : "뚜렷하지 않음", hint: `τ ${f(mk.tau)}, p ${pText(mk.p)}`, tone: mk.p < ALPHA && m.better !== "zero" ? (bad ? "bad" : "good") : undefined });
      stats.push({ label: "직전 대비", value: `${signed(change, m.digits)}${m.unit === "%" ? "%p" : m.unit}`, hint: `${points.at(-2)!.x} → ${points.at(-1)!.x}`, tone: m.better === "zero" ? undefined : worse(change, m) ? "bad" : "good" });
    }
    const changes = dataset().changes.filter((c) => c.on >= scope.period.from && c.on <= scope.period.to).map((c) => ({ x: keyOf(c.on), label: `${c.target} ${c.kind} 변경 (${c.on})` })).filter((c) => buckets.has(c.x));
    return {
      id: label, label, verdict, stats,
      charts: [{ title: `${m.label} ${bucket === "month" ? "월" : bucket === "week" ? "주" : "분기"}별 평균`, chart: { kind: "trend", yLabel: m.label, unit: m.unit, digits: m.digits, points, limits, changes } }],
      tables: [{ title: "구간별 요약", columns: ["구간", "lot 수", "평균", "표준편차", "특이"], rows: points.map((p) => [p.x, p.n, num(p.mean, m.digits), p.sd === null ? null : num(p.sd, m.digits), p.flag ? "평균 ±2SD 밖" : ""]) }],
      data: dataTable(rows, m),
    };
  });
}

/** 숫자 요인은 사분위로 나누고, 글자 요인은 값 그대로 묶는다. */
function group(rows: Observation[], factor: Factor) {
  const known = rows.filter((o) => o.factors[factor.key] !== null);
  const map = new Map<string, Observation[]>();
  if (factor.kind === "number") {
    const x = known.map((o) => o.factors[factor.key] as number);
    const cuts = [0, 0.25, 0.5, 0.75, 1].map((q) => s.quantile(x, q));
    for (let i = 0; i < 4; i++) {
      const inside = known.filter((o) => { const v = o.factors[factor.key] as number; return (i === 0 ? v >= cuts[0] : v > cuts[i]) && v <= cuts[i + 1]; });
      if (inside.length) map.set(`${f(cuts[i], factor.digits)} ~ ${f(cuts[i + 1], factor.digits)}`, inside);
    }
  } else {
    for (const o of known) { const k = String(o.factors[factor.key]); map.set(k, [...(map.get(k) ?? []), o]); }
  }
  const all = factor.kind === "number" ? [...map] : [...map].sort(([a], [b]) => a.localeCompare(b));
  return { kept: all.filter(([, r]) => r.length >= MIN_GROUP), small: all.filter(([, r]) => r.length < MIN_GROUP), missing: rows.length - known.length };
}

// ── 2. 그룹 비교 ───────────────────────────────────────────────
function compare(raw: RawArgs, scope: Scope): Panel[] {
  const m = scope.metric;
  const factor = parseFactor(raw.factor);
  const panels = split(scope.rows, factor.key !== "algorithm").map(({ label, rows, family }): Panel => {
    const limits = limitsOf(family, m);
    const { kept, small, missing } = group(rows, factor);
    if (small.length) scope.notes.push(`${label}: lot이 ${MIN_GROUP}개보다 적은 그룹은 비교에서 뺐습니다 (${small.map(([k, r]) => `${k} ${r.length}개`).join(", ")}).`);
    if (missing) scope.notes.push(`${label}: ${factor.label} 값이 없는 lot ${missing}개를 뺐습니다.`);
    if (kept.length < 2) return { id: label, label, verdict: `lot이 ${MIN_GROUP}개 이상인 그룹이 2개보다 적어 비교할 수 없습니다. 기간을 넓혀 보세요.`, stats: overview(rows.map((o) => value(o, m)), limits, m), charts: [], tables: [], data: dataTable(rows, m, factor) };
    let shown = kept;
    if (kept.length > MAX_GROUPS) { shown = kept.slice(-MAX_GROUPS); scope.notes.push(`${label}: 그룹이 많아 뒤쪽 ${MAX_GROUPS}개만 비교했습니다.`); }
    const values = shown.map(([, r]) => r.map((o) => value(o, m)));
    const a = s.anova(values), k = s.kruskal(values), l = s.levene(values);
    const pairs = s.tukey(values).filter((p) => p.p < ALPHA).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
    const different = a.p < ALPHA && k.p < ALPHA;
    const mixed = a.p < ALPHA !== k.p < ALPHA;
    const means = values.map(s.mean);
    const worst = m.better === "zero" ? means.reduce((b, v, i) => (Math.abs(v) > Math.abs(means[b]) ? i : b), 0) : means.indexOf(m.better === "low" ? Math.max(...means) : Math.min(...means));
    const span = (r: Observation[]) => [r[0].madeOn, r.at(-1)!.madeOn];
    if (different && factor.kind === "group" && !["month", "algorithm", "product"].includes(factor.key)) {
      const [from, to] = span(shown[worst][1]);
      const same = shown.filter((_, i) => i !== worst).flatMap(([, r]) => r).filter((o) => o.madeOn >= from && o.madeOn <= to);
      if (same.length >= MIN_GROUP) {
        const other = s.mean(same.map((o) => value(o, m)));
        scope.notes.push(`${label}: ${josa(shown[worst][0], "을/를")} 쓴 기간(${from} ~ ${to})에 다른 그룹 lot ${same.length}개의 평균은 ${f(other, m.digits)}${m.unit}입니다. 같은 기간끼리 비교해도 차이가 ${signed(means[worst] - other, m.digits)}입니다.`);
      } else scope.notes.push(`${label}: 그룹마다 생산 시기가 달라 시기 차이와 ${factor.label} 차이가 섞여 있을 수 있습니다.`);
    }
    return {
      id: label, label,
      verdict: different ? `${factor.label}에 따라 차이가 있습니다 (ANOVA p ${pText(a.p)}, 설명력 η² ${f(a.etaSq)}). ${m.better === "zero" ? "편향이 가장 큰" : "가장 나쁜"} 그룹은 ${shown[worst][0]}입니다 (평균 ${f(means[worst], m.digits)}${m.unit}).` : mixed ? `두 검정의 결과가 엇갈려 차이를 단정할 수 없습니다 (ANOVA p ${pText(a.p)}, Kruskal-Wallis p ${pText(k.p)}).` : `${factor.label}에 따른 차이는 확인되지 않았습니다 (ANOVA p ${pText(a.p)}).`,
      stats: [
        { label: "차이", value: different ? "있음" : mixed ? "불확실" : "확인 안 됨", hint: `ANOVA p ${pText(a.p)}, Kruskal p ${pText(k.p)}` },
        { label: "설명력 η²", value: f(a.etaSq), hint: a.etaSq >= 0.14 ? "큰 효과" : a.etaSq >= 0.06 ? "중간 효과" : "작은 효과" },
        { label: "산포 차이", value: l.p < ALPHA ? "있음" : "확인 안 됨", hint: `Levene p ${pText(l.p)}` },
        { label: "Lot 수", value: String(values.flat().length), hint: `그룹 ${shown.length}개` },
      ],
      charts: [{ title: `${factor.label}별 ${m.label} 분포`, chart: { kind: "groups", yLabel: m.label, unit: m.unit, digits: m.digits, limits, groups: shown.map(([name, r], i) => ({ name, n: r.length, mean: num(means[i])!, min: Math.min(...values[i]), q1: num(s.quantile(values[i], 0.25))!, median: num(s.median(values[i]))!, q3: num(s.quantile(values[i], 0.75))!, max: Math.max(...values[i]), dots: r.map((o) => ({ lot: o.lot, y: num(value(o, m))! })) })) } }],
      tables: [
        { title: "그룹별 요약", columns: [factor.label, "lot 수", "평균", "표준편차", "기준 충족률(%)", "생산 기간"], rows: shown.map(([name, r], i) => [name, r.length, num(means[i], m.digits), num(s.sd(values[i]), m.digits), num((values[i].filter((v) => passes(v, limits)).length / r.length) * 100, 1), span(r).join(" ~ ")]) },
        ...(pairs.length ? [{ title: "차이가 뚜렷한 쌍 (Tukey)", columns: ["그룹 A", "그룹 B", "평균 차이 (B-A)", "p"], rows: pairs.slice(0, 12).map((p) => [shown[p.a][0], shown[p.b][0], signed(p.diff, m.digits), pText(p.p)]) }] : []),
      ],
      data: dataTable(rows, m, factor),
    };
  });
  return panels;
}

// ── 3. 원인 후보 탐색 ──────────────────────────────────────────
function screen(_: RawArgs, scope: Scope): Panel[] {
  const m = scope.metric;
  return split(scope.rows).map(({ label, rows, family }) => {
    const results = SCREENED.flatMap((factor) => {
      const { kept } = group(rows, factor);
      if (kept.length < 2) return [];
      const a = s.anova(kept.map(([, r]) => r.map((o) => value(o, m))));
      const means = kept.map(([, r]) => s.mean(r.map((o) => value(o, m))));
      const worst = m.better === "zero" ? means.reduce((b, v, i) => (Math.abs(v) > Math.abs(means[b]) ? i : b), 0) : means.indexOf(m.better === "low" ? Math.max(...means) : Math.min(...means));
      return [{ factor, omega: a.omegaSq, p: a.p, worst: kept[worst][0], gap: Math.max(...means) - Math.min(...means), groups: kept.length }];
    });
    const base = overview(rows.map((o) => value(o, m)), limitsOf(family, m), m);
    if (!results.length) return { id: label, label, verdict: "비교할 수 있는 요인이 없습니다. 기간을 넓혀 보세요.", stats: base, charts: [], tables: [] };
    const q = s.benjaminiHochberg(results.map((r) => r.p));
    const ranked = results.map((r, i) => ({ ...r, q: q[i] })).sort((a, b) => b.omega - a.omega);
    const hits = ranked.filter((r) => r.q < ALPHA);
    return {
      id: label, label,
      verdict: hits.length ? `요인 ${ranked.length}개 중 ${hits.map((h) => `${h.factor.label}(ω² ${f(h.omega)})`).join(", ")} 순으로 영향이 뚜렷합니다. 가장 나쁜 쪽은 ${hits[0].factor.label} ${hits[0].worst}입니다.` : `요인 ${ranked.length}개 중 뚜렷한 것은 없습니다.`,
      stats: [...base, { label: "뚜렷한 요인", value: `${hits.length}개`, hint: `검사한 요인 ${ranked.length}개, BH 보정 q < 0.05` }],
      charts: [{ title: "요인별 설명력 (ω²)", chart: { kind: "rank", xLabel: "설명력 ω²", items: ranked.map((r) => ({ key: r.factor.key, name: r.factor.label, value: num(r.omega)!, significant: r.q < ALPHA })) } }],
      tables: [{ title: "요인별 결과", columns: ["요인", "키", "설명력 ω²", "보정 q", "가장 나쁜 그룹", "그룹 평균 차이"], rows: ranked.map((r) => [r.factor.label, r.factor.key, num(r.omega), pText(r.q), r.worst, num(r.gap, m.digits)]) }],
      data: dataTable(rows, m),
    };
  });
}

// ── 4. 공정값 상관 ─────────────────────────────────────────────
function correlate(raw: RawArgs, scope: Scope): Panel[] {
  const m = scope.metric;
  const factor = parseFactor(raw.factor, "number");
  return split(scope.rows).map(({ label, rows, family }) => {
    const known = rows.filter((o) => typeof o.factors[factor.key] === "number");
    const all = known.map((o) => o.factors[factor.key] as number);
    const [q1, q3] = [s.quantile(all, 0.25), s.quantile(all, 0.75)];
    // 상자 바깥으로 5배 넘게 떨어진 값은 입력 실수로 보고 계산에서 뺀다.
    const used = known.filter((o) => { const v = o.factors[factor.key] as number; return v >= q1 - 5 * (q3 - q1) && v <= q3 + 5 * (q3 - q1); });
    const dropped = known.filter((o) => !used.includes(o));
    if (dropped.length) scope.notes.push(`${label}: ${factor.label} 입력 실수로 보이는 lot을 뺐습니다 (${dropped.map((o) => `${o.lot} ${o.factors[factor.key]}${factor.unit}`).join(", ")}).`);
    if (rows.length > known.length) scope.notes.push(`${label}: ${factor.label} 값이 없는 lot ${rows.length - known.length}개를 뺐습니다.`);
    const limits = limitsOf(family, m);
    if (used.length < 8) return { id: label, label, verdict: "lot이 8개보다 적어 상관을 계산하지 않았습니다.", stats: overview(rows.map((o) => value(o, m)), limits, m), charts: [], tables: [] };
    const x = used.map((o) => o.factors[factor.key] as number);
    const y = used.map((o) => value(o, m));
    const p = s.pearson(x, y), r = s.spearman(x, y);
    const strength = Math.abs(p.r) >= 0.7 ? "강한" : Math.abs(p.r) >= 0.4 ? "중간 정도의" : "약한";
    const real = p.p < ALPHA && r.p < ALPHA;
    return {
      id: label, label,
      verdict: real ? `${strength} ${p.r > 0 ? "양의" : "음의"} 상관이 있습니다 (r ${f(p.r)}, p ${pText(p.p)}). ${josa(factor.label, "이/가")} 1${factor.unit} 늘 때 ${josa(m.label, "은/는")} ${signed(p.slope, 3)}${m.unit === "%" ? "%p" : m.unit} 달라집니다.` : `뚜렷한 상관은 없습니다 (r ${f(p.r)}, p ${pText(p.p)}).`,
      stats: [
        { label: "Pearson r", value: f(p.r), hint: `p ${pText(p.p)}` }, { label: "Spearman ρ", value: f(r.rho), hint: `p ${pText(r.p)}` },
        { label: "기울기", value: signed(p.slope, 3), hint: `${factor.unit}당` }, { label: "설명력 r²", value: f(p.r ** 2), hint: `lot ${used.length}개` },
      ],
      charts: [{ title: `${josa(factor.label, "와/과")} ${m.label}`, chart: { kind: "scatter", xLabel: factor.label, xUnit: factor.unit!, yLabel: m.label, unit: m.unit, digits: m.digits, limits, fit: real ? { slope: p.slope, intercept: p.intercept } : null, dots: used.map((o) => ({ lot: o.lot, x: o.factors[factor.key] as number, y: num(value(o, m))! })) } }],
      tables: [{ title: `${factor.label} 구간별 평균`, columns: ["구간", "lot 수", "평균"], rows: group(used, factor).kept.map(([k, g]) => [k, g.length, num(s.mean(g.map((o) => value(o, m))), m.digits)]) }],
      data: dataTable(rows, m, factor),
    };
  });
}

// ── 5. 관리도 ──────────────────────────────────────────────────
const RULES: Record<number, string> = { 1: "관리한계(3σ) 밖", 2: "9점 연속 한쪽", 3: "6점 연속 증가·감소", 4: "14점 연속 지그재그" };
function control(_: RawArgs, scope: Scope): Panel[] {
  const m = scope.metric;
  return split(scope.rows).map(({ label, rows, family }) => {
    const limits = limitsOf(family, m);
    const y = rows.map((o) => value(o, m));
    if (y.length < 10) return { id: label, label, verdict: "lot이 10개보다 적어 관리도를 그리지 않았습니다.", stats: overview(y, limits, m), charts: [], tables: [] };
    const c = s.individualsChart(y);
    const hits = s.nelson(y, c.center, c.sigma);
    const cap = s.capability(y, c.sigma, limits.lower, limits.upper);
    const signals = rows.map((_, i) => ([1, 2, 3, 4] as const).filter((r) => hits[r].includes(i)));
    const flagged = signals.filter((r) => r.length).length;
    const fails = rows.filter((o) => !passes(value(o, m), limits));
    if (y.length < 25) scope.notes.push(`${label}: lot이 ${y.length}개로 적어 관리한계가 정확하지 않을 수 있습니다.`);
    return {
      id: label, label,
      verdict: `${flagged ? `이상 신호가 있는 lot이 ${flagged}개입니다 (${([1, 2, 3, 4] as const).filter((r) => hits[r].length).map((r) => `${RULES[r]} ${hits[r].length}개`).join(", ")}).` : "이상 신호가 없습니다. 공정이 안정적입니다."} Ppk는 ${f(cap.ppk)}로 ${cap.ppk >= 1.33 ? "충분합니다" : cap.ppk >= 1 ? "여유가 크지 않습니다" : "부족합니다"}.`,
      stats: [
        { label: "중심선", value: `${f(c.center, m.digits)}${m.unit}`, hint: `관리한계 ${f(c.lcl, m.digits)} ~ ${f(c.ucl, m.digits)}` },
        { label: "이상 신호", value: `${flagged}개`, hint: `lot ${y.length}개 중`, tone: flagged ? "bad" : "good" },
        { label: "Cpk (단기)", value: f(cap.cpk), hint: cap.cp ? `Cp ${f(cap.cp)}` : "한쪽 기준" },
        { label: "Ppk (장기)", value: f(cap.ppk), hint: `기준 이탈 lot ${fails.length}개`, tone: cap.ppk >= 1.33 ? "good" : cap.ppk < 1 ? "bad" : undefined },
      ],
      charts: [{ title: `${m.label} 관리도 (I)`, chart: { kind: "control", yLabel: m.label, unit: m.unit, digits: m.digits, limits, center: c.center, ucl: c.ucl, lcl: c.lcl, dots: rows.map((o, i) => ({ lot: o.lot, x: o.madeOn, y: num(value(o, m))!, rules: signals[i] })) } }],
      tables: flagged ? [{ title: "이상 신호 lot", columns: ["lot", "생산일", "값", "신호"], rows: rows.flatMap((o, i) => (signals[i].length ? [[o.lot, o.madeOn, num(value(o, m), m.digits), signals[i].map((r) => RULES[r]).join(", ")]] : [])).slice(-40) }] : [],
      data: dataTable(rows, m),
    };
  });
}

// ── 6. Lot 목록 ────────────────────────────────────────────────
function list(raw: RawArgs, scope: Scope): Panel[] {
  const m = scope.metric;
  const limit = Math.min(100, Math.max(1, Number(raw.limit) || 20));
  let rows = scope.rows;
  const status = String(raw.status ?? "").trim();
  if (status && !["보류", "출하"].includes(status)) throw new InputError(`status "${status}"은 쓸 수 없습니다. 가능한 값: 보류, 출하`);
  if (status) rows = rows.filter((o) => o.status === status);
  if (isTrue(raw.only_failed)) rows = rows.filter((o) => (["precision_cv", "precision_sd", "accuracy_within_15", "accuracy_bias"] as const).some((k) => !passes(o.values[k]!, limitsOf(o.family, METRICS[k]))));
  const badness = (o: Observation) => (m.better === "zero" ? Math.abs(value(o, m)) : m.better === "low" ? value(o, m) : -value(o, m));
  const sort = String(raw.sort ?? "worst").toLowerCase();
  const sorted = [...rows].sort((a, b) => (sort.startsWith("new") || sort === "recent" ? b.madeOn.localeCompare(a.madeOn) : sort.startsWith("best") ? badness(a) - badness(b) : badness(b) - badness(a)));
  const shown = sorted.slice(0, limit);
  const count = new Set(rows.map((o) => o.lot)).size;
  return [{
    id: "lots", label: "Lot 목록",
    verdict: count ? `${[status && `출하 판정이 ${status}`, isTrue(raw.only_failed) && "평균이 판정 기준을 벗어남"].filter(Boolean).join(", ") || "조건에 맞음"}: lot ${count}개.${sorted.length > shown.length ? ` 그중 ${shown.length}개를 보여 줍니다.` : ""}` : "조건에 맞는 lot이 없습니다.",
    stats: [{ label: "해당 lot", value: `${count}개`, hint: `전체 ${new Set(scope.rows.map((o) => o.lot)).size}개 중` }],
    charts: [],
    tables: [{ title: "Lot 목록", columns: ["lot", "제품", "생산일", "판정", "CV(%)", "저농도 SD", "±15%(%)", "편향(%)", "효소 lot", "건조기", "라인"], rows: shown.map((o) => [o.lot, String(o.factors.product), o.madeOn, o.status, num(o.values.precision_cv!, 2), num(o.values.precision_sd!, 2), num(o.values.accuracy_within_15!, 1), num(o.values.accuracy_bias!, 2), o.factors.enzyme_lot, o.factors.dryer, o.factors.line]) }],
  }];
}

// ── 7. Lot 상세 ────────────────────────────────────────────────
function detail(raw: RawArgs): Report {
  const { observations, changes } = dataset();
  const wanted = String(raw.lot_no ?? "").trim().toUpperCase();
  const mine = observations.filter((o) => o.lot === wanted);
  if (!mine.length) {
    const near = [...new Set(observations.map((o) => o.lot))].filter((l) => wanted && l.startsWith(wanted.slice(0, 7))).slice(0, 8);
    throw new InputError(`lot 번호 "${raw.lot_no ?? ""}"로는 찾을 수 없습니다.${near.length ? ` 비슷한 lot: ${near.join(", ")}` : " 예: H1-2610-003"}`);
  }
  const o = mine.find((x) => x.algorithm === x.serviceAlgorithm && x.round === x.lastRound)!;
  const day = Date.parse(o.madeOn);
  const peers = observations.filter((x) => x.family === o.family && x.algorithm === o.algorithm && x.round === x.lastRound && !x.pilot && x.lot !== o.lot && Math.abs(Date.parse(x.madeOn) - day) <= 183 * 86_400_000);
  const profile = NUMERIC.flatMap((factor) => {
    const v = o.factors[factor.key];
    const ref = peers.map((x) => x.factors[factor.key]).filter((x): x is number => typeof x === "number");
    if (typeof v !== "number" || ref.length < 10) return [];
    const mid = s.median(ref);
    const robust = (s.quantile(ref, 0.75) - s.quantile(ref, 0.25)) / 1.349;
    return [{ name: factor.label, z: num((v - mid) / robust, 2)!, value: `${v}${factor.unit}`, typical: `${f(mid, factor.digits)}${factor.unit}` }];
  });
  const odd = profile.filter((p) => Math.abs(p.z) > 3);
  const metricStats: Stat[] = Object.values(METRICS).map((m) => {
    const ok = passes(value(o, m), limitsOf(o.family, m));
    return { label: m.label, value: `${f(value(o, m), m.digits)}${m.unit}`, hint: `기준 ${limitText(limitsOf(o.family, m), m)}, 또래 중앙값 ${f(s.median(peers.map((x) => value(x, m))), m.digits)}`, tone: ok ? "good" : "bad" };
  });
  const near = changes.filter((c) => Math.abs(Date.parse(c.on) - day) <= 45 * 86_400_000);
  return {
    tool: "lot_detail", title: `Lot ${o.lot} 상세`,
    scope: [{ label: "제품", value: String(o.factors.product) }, { label: "생산일", value: o.madeOn }, { label: "판정", value: o.status }, { label: "알고리즘", value: o.algorithm }],
    panels: [{
      id: o.lot, label: o.lot,
      verdict: `${metricStats.every((x) => x.tone === "good") ? "모든 지표가 기준을 충족합니다." : `${josa(metricStats.filter((x) => x.tone === "bad").map((x) => x.label).join(", "), "이/가")} 기준을 벗어났습니다.`} ${odd.length ? `공정값 중 ${odd.map((p) => `${p.name}(${p.value}, 보통 ${p.typical})`).join(", ")}로 평소와 많이 다릅니다.` : "공정값은 평소 범위 안에 있습니다."}`,
      stats: metricStats,
      charts: profile.length ? [{ title: "공정값이 평소에서 벗어난 정도", chart: { kind: "profile", items: profile } }] : [],
      tables: [
        { title: "시험 결과", columns: ["회차", "시험일", "알고리즘", "CV(%)", "저농도 SD", "±15%(%)", "편향(%)"], rows: mine.map((x) => [`${x.round}차`, x.testedOn, x.algorithm, num(x.values.precision_cv!, 2), num(x.values.precision_sd!, 2), num(x.values.accuracy_within_15!, 1), num(x.values.accuracy_bias!, 2)]) },
        { title: "투입 이력", columns: ["항목", "값"], rows: (["enzyme_lot", "ink_lot", "film_lot", "dryer", "line", "shift"] as const).map((k) => [FACTORS[k].label, o.factors[k]]) },
        { title: "농도별 정밀도", columns: ["농도(mg/dL)", "평균", "SD", "CV(%)"], rows: Object.entries(o.levels).map(([l, v]) => [Number(l), v.mean, v.sd, v.cv]) },
        ...(near.length ? [{ title: "전후 45일의 변경 이력", columns: ["날짜", "구분", "내용"], rows: near.map((c) => [c.on, c.kind, c.summary]) }] : []),
      ],
    }],
    notes: [`또래는 같은 제품군·알고리즘에서 전후 6개월 안에 만든 양산 lot ${peers.length}개입니다.`, ...(o.pilot ? ["시생산 lot이라 양산 판정에는 쓰지 않습니다."] : []), ...(o.lastRound > 1 ? ["재시험을 거친 lot입니다. 지표는 최종 회차 값입니다."] : [])],
  };
}

const RUNNERS = { metric_trend: trend, compare_groups: compare, screen_causes: screen, correlate_factor: correlate, control_chart: control, list_lots: list } as const;

export function analyze(tool: AnalysisTool, raw: RawArgs): Report {
  if (tool === "lot_detail") return detail(raw);
  const byAlgorithm = tool === "compare_groups" && raw.factor !== undefined && parseFactor(raw.factor).key === "algorithm";
  const scope = select(raw, { allAlgorithms: byAlgorithm, fallbackPeriod: tool === "metric_trend" ? "12M" : "6M" });
  if (byAlgorithm) {
    // 같은 lot을 여러 알고리즘으로 시험한 경우만 남겨 짝지어 비교한다.
    const count = new Map<string, number>();
    for (const o of scope.rows) count.set(o.lot, (count.get(o.lot) ?? 0) + 1);
    scope.rows = scope.rows.filter((o) => count.get(o.lot)! > 1);
    if (!scope.rows.length) throw new InputError("이 조건에는 두 알고리즘으로 함께 시험한 lot이 없습니다. ALG-3 병행 평가는 2026-03-02부터 HOME과 MINI에서만 했습니다.");
    scope.notes.push("두 알고리즘으로 함께 시험한 lot만 비교했습니다.");
  }
  const panels = RUNNERS[tool](raw, scope);
  const subject = tool === "compare_groups" || tool === "correlate_factor" ? `${parseFactor(raw.factor).label}별 ` : "";
  const where = scope.chips.find((c) => c.label === "제품" || c.label === "제품군")!.value;
  return { tool, title: `${where === "전체" ? "전 제품" : where} ${subject}${scope.metric.label} ${TOOL_LABELS[tool]}`, scope: scope.chips, panels, notes: [...new Set(scope.notes)] };
}

/** 모델에게는 원자료를 빼고 판단에 필요한 숫자만 준다. */
export function summarize(report: Report) {
  return {
    title: report.title,
    scope: Object.fromEntries(report.scope.map((c) => [c.label, c.value])),
    panels: report.panels.map((p) => ({
      panel: p.label, verdict: p.verdict,
      stats: Object.fromEntries(p.stats.map((x) => [x.label, x.hint ? `${x.value} (${x.hint})` : x.value])),
      tables: p.tables.map((t) => ({ title: t.title, columns: t.columns, rows: t.rows.slice(0, 24), ...(t.rows.length > 24 ? { omitted: `뒤의 ${t.rows.length - 24}행은 보이지 않는다. 보이는 행만으로 전체를 단정하지 않는다.` } : {}) })),
    })),
    notes: report.notes,
  };
}
