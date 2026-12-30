/**
 * 통계 함수 모음. 외부 라이브러리 없이 계산하고, 결과는 SciPy·statsmodels의 값과
 * 대조한다 (tests/stats.test.ts, 기준값은 scripts/make-stat-fixtures.py가 만든다).
 */

// ── 기초 ───────────────────────────────────────────────────────
export const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
export const mean = (x: number[]) => (x.length ? sum(x) / x.length : NaN);
export function variance(x: number[]) {
  if (x.length < 2) return NaN;
  const m = mean(x);
  return x.reduce((a, v) => a + (v - m) ** 2, 0) / (x.length - 1);
}
export const sd = (x: number[]) => Math.sqrt(variance(x));
export function quantile(x: number[], q: number) {
  if (!x.length) return NaN;
  const s = [...x].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (pos - lo);
}
export const median = (x: number[]) => quantile(x, 0.5);

export function ranks(x: number[]) {
  const order = x.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(x.length);
  const ties: number[] = [];
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j < order.length && order[j][0] === order[i][0]) j++;
    for (let k = i; k < j; k++) out[order[k][1]] = (i + j + 1) / 2;
    ties.push(j - i);
    i = j;
  }
  return { ranks: out, ties };
}

// ── 분포 ───────────────────────────────────────────────────────
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
export function logGamma(z: number): number {
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let a = LANCZOS[0];
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i);
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** 정규화된 불완전 베타 함수 I_x(a, b) */
function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x >= (a + 1) / (a + b + 2)) return 1 - incompleteBeta(1 - x, b, a);
  const TINY = 1e-300;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  d = 1 / (Math.abs(d) < TINY ? TINY : d);
  let h = d;
  for (let m = 1; m < 500; m++) {
    for (const num of [(m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)), (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 + num * d;
      d = 1 / (Math.abs(d) < TINY ? TINY : d);
      c = 1 + num / c;
      if (Math.abs(c) < TINY) c = TINY;
      h *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-15) break;
  }
  return (front * h) / a;
}

/** 상측 불완전 감마 함수 Q(a, x) */
function upperGamma(a: number, x: number) {
  if (x <= 0) return 1;
  const front = Math.exp(-x + a * Math.log(x) - logGamma(a));
  if (x < a + 1) {
    let term = 1 / a;
    let total = term;
    for (let n = 1; n < 1000; n++) {
      term *= x / (a + n);
      total += term;
      if (term < total * 1e-16) break;
    }
    return 1 - front * total;
  }
  let b = x + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = 1 / (an * d + b || 1e-300);
    c = b + an / c || 1e-300;
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-15) break;
  }
  return front * h;
}

export const fSurvival = (f: number, d1: number, d2: number) => (f <= 0 ? 1 : incompleteBeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2));
export const chi2Survival = (x: number, df: number) => upperGamma(df / 2, x / 2);
export const tTwoSided = (t: number, df: number) => incompleteBeta(df / (df + t * t), df / 2, 0.5);
export const normalCdf = (z: number) => (z >= 0 ? 1 - 0.5 * upperGamma(0.5, (z * z) / 2) : 0.5 * upperGamma(0.5, (z * z) / 2));

export function tQuantile(p: number, df: number) {
  let lo = 0;
  let hi = 1000;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (1 - tTwoSided(mid, df) / 2 < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 스튜던트화 범위 분포의 상측 확률. 두 겹의 심프슨 적분으로 계산한다. */
export function tukeySurvival(q: number, k: number, df: number) {
  if (q <= 0) return 1;
  const simpson = (f: (x: number) => number, a: number, b: number, n: number) => {
    const h = (b - a) / n;
    let s = f(a) + f(b);
    for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
    return (s * h) / 3;
  };
  const N = 4000;
  const table = Array.from({ length: N + 1 }, (_, i) => normalCdf(-10 + (20 * i) / N));
  const cdf = (z: number) => {
    if (z <= -10) return 0;
    if (z >= 10) return 1;
    const p = ((z + 10) / 20) * N;
    const i = Math.floor(p);
    return table[i] + ((table[i + 1] ?? 1) - table[i]) * (p - i);
  };
  const range = (w: number) =>
    k * simpson((z) => (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * Math.max(0, cdf(z) - cdf(z - w)) ** (k - 1), -8, 8, 160);
  if (df > 2000) return Math.max(0, 1 - range(q));
  const logC = (df / 2) * Math.log(df) - logGamma(df / 2) - (df / 2 - 1) * Math.log(2);
  const spread = 8 / Math.sqrt(2 * df);
  const p = simpson(
    (s) => (s <= 0 ? 0 : Math.exp(logC + (df - 1) * Math.log(s) - (df * s * s) / 2) * range(q * s)),
    Math.max(0, 1 - spread), 1 + spread * 1.3, 120,
  );
  return Math.min(1, Math.max(0, 1 - p));
}

// ── 그룹 비교 ──────────────────────────────────────────────────
export function anova(groups: number[][]) {
  const all = groups.flat();
  const grand = mean(all);
  const between = sum(groups.map((g) => g.length * (mean(g) - grand) ** 2));
  const within = sum(groups.map((g) => (g.length - 1) * (g.length > 1 ? variance(g) : 0)));
  const df1 = groups.length - 1;
  const df2 = all.length - groups.length;
  const msw = within / df2;
  const f = between / df1 / msw;
  return {
    f, df1, df2, msw,
    p: fSurvival(f, df1, df2),
    etaSq: between / (between + within),
    omegaSq: Math.max(0, (between - df1 * msw) / (between + within + msw)),
  };
}

export function kruskal(groups: number[][]) {
  const all = groups.flat();
  const n = all.length;
  const { ranks: r, ties } = ranks(all);
  let at = 0;
  let h = 0;
  for (const g of groups) {
    h += sum(r.slice(at, at + g.length)) ** 2 / g.length;
    at += g.length;
  }
  h = (12 / (n * (n + 1))) * h - 3 * (n + 1);
  h /= 1 - sum(ties.map((t) => t ** 3 - t)) / (n ** 3 - n);
  return { h, p: chi2Survival(h, groups.length - 1) };
}

/** Brown-Forsythe 방식 (중앙값 기준) Levene 검정 */
export function levene(groups: number[][]) {
  const { f, p } = anova(groups.map((g) => { const m = median(g); return g.map((v) => Math.abs(v - m)); }));
  return { w: f, p };
}

/** Tukey-Kramer 사후 비교 */
export function tukey(groups: number[][]) {
  const { msw, df2 } = anova(groups);
  const pairs: { a: number; b: number; diff: number; p: number }[] = [];
  for (let a = 0; a < groups.length; a++)
    for (let b = a + 1; b < groups.length; b++) {
      const diff = mean(groups[b]) - mean(groups[a]);
      const q = Math.abs(diff) / Math.sqrt((msw / 2) * (1 / groups[a].length + 1 / groups[b].length));
      pairs.push({ a, b, diff, p: tukeySurvival(q, groups.length, df2) });
    }
  return pairs;
}

/** Benjamini-Hochberg 보정 */
export function benjaminiHochberg(p: number[]) {
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]);
  const out = new Array<number>(p.length);
  let min = 1;
  order.forEach(([v, i], k) => { min = Math.min(min, (v * p.length) / (p.length - k)); out[i] = min; });
  return out;
}

// ── 상관·추세 ──────────────────────────────────────────────────
export function pearson(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y), n = x.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  const r = sxy / Math.sqrt(sxx * syy);
  const slope = sxy / sxx;
  const t = r * Math.sqrt((n - 2) / Math.max(1e-300, 1 - r * r));
  return { r, p: tTwoSided(t, n - 2), slope, intercept: my - slope * mx, n };
}
export const spearman = (x: number[], y: number[]) => { const { r, p } = pearson(ranks(x).ranks, ranks(y).ranks); return { rho: r, p }; };

/** Mann-Kendall 추세 검정. 동점이 없고 n ≤ 33이면 정확 확률을 쓴다. */
export function mannKendall(y: number[]) {
  const n = y.length;
  let s = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) s += Math.sign(y[j] - y[i]);
  const { ties } = ranks(y);
  const pairs = (n * (n - 1)) / 2;
  const tied = sum(ties.map((t) => (t * (t - 1)) / 2));
  const tau = s / Math.sqrt(pairs * (pairs - tied));
  let p: number;
  if (tied === 0 && n <= 33) {
    // 뒤바뀐 쌍의 수가 c 이하인 순열의 비율
    const c = Math.min((pairs - s) / 2, (pairs + s) / 2);
    let dist = [1];
    for (let k = 2; k <= n; k++) {
      const next = new Array<number>(dist.length + k - 1).fill(0);
      dist.forEach((v, i) => { for (let j = 0; j < k; j++) next[i + j] += v / k; });
      dist = next;
    }
    p = Math.min(1, 2 * sum(dist.slice(0, c + 1)));
  } else {
    const v0 = n * (n - 1) * (2 * n + 5);
    const vt = sum(ties.map((t) => t * (t - 1) * (2 * t + 5)));
    p = 2 * (1 - normalCdf(Math.abs(s) / Math.sqrt((v0 - vt) / 18)));
  }
  return { tau, p, n };
}

// ── 관리도 ─────────────────────────────────────────────────────
export function individualsChart(y: number[]) {
  const center = mean(y);
  const moving = y.slice(1).map((v, i) => Math.abs(v - y[i]));
  const mrBar = mean(moving);
  const sigma = mrBar / 1.128;
  return { center, moving, mrBar, sigma, ucl: center + 3 * sigma, lcl: center - 3 * sigma, mrUcl: 3.267 * mrBar };
}

/** Nelson 규칙 1~4. 규칙마다 걸린 점의 위치를 돌려준다. */
export function nelson(y: number[], center: number, sigma: number) {
  const side = y.map((v) => Math.sign(v - center));
  const step = y.map((v, i) => (i ? Math.sign(v - y[i - 1]) : 0));
  const hit = { 1: new Set<number>(), 2: new Set<number>(), 3: new Set<number>(), 4: new Set<number>() };
  const mark = (rule: 2 | 3 | 4, end: number, len: number) => { for (let i = end - len + 1; i <= end; i++) hit[rule].add(i); };
  y.forEach((v, i) => {
    if (Math.abs(v - center) > 3 * sigma) hit[1].add(i);
    if (i >= 8 && side[i] !== 0 && side.slice(i - 8, i + 1).every((s) => s === side[i])) mark(2, i, 9);
    if (i >= 5 && step[i] !== 0 && step.slice(i - 4, i + 1).every((s) => s === step[i])) mark(3, i, 6);
    if (i >= 13) {
      const w = step.slice(i - 12, i + 1);
      if (w.every((s, k) => s !== 0 && (k === 0 || s === -w[k - 1]))) mark(4, i, 14);
    }
  });
  return { 1: [...hit[1]], 2: [...hit[2]], 3: [...hit[3]], 4: [...hit[4]] };
}

export function capability(y: number[], sigmaWithin: number, lower: number | null, upper: number | null) {
  const m = mean(y);
  const index = (s: number) => ({
    c: lower !== null && upper !== null ? (upper - lower) / (6 * s) : null,
    k: Math.min(upper !== null ? (upper - m) / (3 * s) : Infinity, lower !== null ? (m - lower) / (3 * s) : Infinity),
  });
  const within = index(sigmaWithin);
  const overall = index(sd(y));
  return { cp: within.c, cpk: within.k, pp: overall.c, ppk: overall.k };
}
