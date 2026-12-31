import { FACTORS, FAMILIES, METRICS, type Factor, type FactorKey, type Family, type Metric, type MetricKey } from "./catalog";
import { dataset, type Observation } from "./dataset";
import { InputError } from "./types";

/**
 * 도구 입력을 너그럽게 읽는다. 작은 모델은 이름을 조금씩 다르게 쓰므로
 * "Home", "acme Home 1", "ALG2" 같은 표기를 받아 주고, 모르는 값이면 가능한 값을 알려 준다.
 */
export type RawArgs = {
  metric?: string; family?: string; product?: string; period?: string; algorithm?: string; round?: string; include_pilot?: boolean | string;
  filters?: Record<string, unknown> | string; factor?: string; bucket?: string; only_failed?: boolean | string; status?: string; sort?: string; limit?: number | string; lot_no?: string;
};

const flat = (s: unknown) => String(s ?? "").toLowerCase().replace(/^acme\s*/, "").replace(/[\s_\-()%±]/g, "");
export const isTrue = (v: unknown) => v === true || /^(true|1|yes)$/i.test(String(v ?? ""));

function match<K extends string>(input: string, options: Record<K, string>, what: string): K {
  const want = flat(input);
  const keys = Object.keys(options) as K[];
  const found = keys.find((k) => flat(k) === want || flat(options[k]) === want) ?? keys.find((k) => want.length > 2 && (flat(k).includes(want) || flat(options[k]).includes(want)));
  if (!found) throw new InputError(`${what} "${input}" 항목을 찾을 수 없습니다. 가능한 값: ${keys.map((k) => `${k}(${options[k]})`).join(", ")}`);
  return found;
}

const labels = <K extends string>(o: Record<K, { label: string }>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v as { label: string }).label])) as Record<K, string>;
export const parseMetric = (v?: string): Metric => METRICS[match<MetricKey>(v || "precision_cv", labels(METRICS), "지표")];
export function parseFactor(v: string | undefined, kind?: "number"): Factor {
  const options = Object.fromEntries(Object.entries(labels(FACTORS)).filter(([k]) => !kind || FACTORS[k as FactorKey].kind === kind)) as Record<FactorKey, string>;
  if (!v) throw new InputError(`factor를 정해 주세요. 가능한 값: ${Object.entries(options).map(([k, l]) => `${k}(${l})`).join(", ")}`);
  return FACTORS[match(v, options, "요인")];
}

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && iso(Date.parse(s)) === s;

/** "6M", "30D", "1Y", "all", "2026-03", "2026-01~2026-06", "2026-01-05~2026-02-10". 최근 기간은 데이터의 마지막 날을 기준으로 잡는다. */
export function parsePeriod(v: string | undefined, fallback = "6M") {
  const { latest, earliest } = dataset();
  const text = (v || fallback).trim().replace(/\s/g, "").replace(/[–—]/g, "~");
  if (/^(all|전체)$/i.test(text)) return { from: earliest, to: latest };
  const last = /^(?:last|최근)?(\d{1,3})(m|d|w|y|개월|달|일|주|년)$/i.exec(text);
  if (last) {
    const n = Number(last[1]);
    const unit = last[2].toLowerCase();
    if (n < 1) throw new InputError("기간은 1 이상이어야 합니다.");
    if (["d", "일"].includes(unit)) return { from: iso(Date.parse(latest) - (n - 1) * DAY), to: latest };
    if (["w", "주"].includes(unit)) return { from: iso(Date.parse(latest) - (n * 7 - 1) * DAY), to: latest };
    const months = ["y", "년"].includes(unit) ? n * 12 : n;
    const d = new Date(latest);
    return { from: iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months + 1, 1)), to: latest };
  }
  const [a, b] = text.includes("~") ? text.split("~") : [text, text];
  const start = !a ? earliest : /^\d{4}$/.test(a) ? `${a}-01-01` : /^\d{4}-\d{2}$/.test(a) ? `${a}-01` : a;
  const monthEnd = (m: string) => iso(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0));
  const end = !b ? latest : /^\d{4}$/.test(b) ? `${b}-12-31` : /^\d{4}-\d{2}$/.test(b) ? monthEnd(b) : b;
  if (!validDate(start) || !validDate(end)) throw new InputError(`기간 "${v}" 표기를 읽을 수 없습니다. 예: "6M", "90D", "2026-01~2026-06", "2026-09-01~2026-12-18", "all"`);
  if (start > end) throw new InputError("기간의 시작이 끝보다 늦습니다.");
  return { from: start, to: end };
}

export type Scope = { metric: Metric; period: { from: string; to: string }; rows: Observation[]; chips: { label: string; value: string }[]; notes: string[] };

/** 공통 인자를 읽고 조건에 맞는 관측치를 고른다. 한 행이 lot 하나 × 알고리즘 하나다. */
export function select(raw: RawArgs, options: { allAlgorithms?: boolean; fallbackPeriod?: string } = {}): Scope {
  const metric = parseMetric(raw.metric);
  const period = parsePeriod(raw.period, options.fallbackPeriod);
  const { observations, latest } = dataset();
  const notes: string[] = [];
  const chips = [{ label: "지표", value: `${metric.label} (${metric.unit})` }, { label: "생산일", value: `${period.from} ~ ${period.to}` }];
  let rows = observations.filter((o) => o.madeOn >= period.from && o.madeOn <= period.to);
  if (period.to > latest) notes.push(`데이터는 ${latest}까지 있습니다.`);

  const products = Object.fromEntries(observations.map((o) => [o.product, String(o.factors.product)]));
  let family = raw.family;
  let product = raw.product;
  // family 자리에 제품이, product 자리에 제품군이 들어오는 경우를 바로잡는다.
  if (family && !Object.keys(FAMILIES).some((f) => flat(f) === flat(family) || flat(FAMILIES[f as Family]).startsWith(flat(family))) && !product) [family, product] = [undefined, family];
  if (product && Object.keys(FAMILIES).some((f) => flat(f) === flat(product))) [family, product] = [product, undefined];
  if (product && !/^(all|전체)$/i.test(product)) { const k = match(product, products, "제품"); rows = rows.filter((o) => o.product === k); chips.push({ label: "제품", value: products[k] }); }
  else if (family && !/^(all|전체)$/i.test(family)) { const k = match<Family>(family, FAMILIES, "제품군"); rows = rows.filter((o) => o.family === k); chips.push({ label: "제품군", value: FAMILIES[k] }); }
  else chips.push({ label: "제품군", value: "전체" });

  const algorithm = (raw.algorithm || (options.allAlgorithms ? "all" : "service")).trim();
  if (/^(service|default|기본|적용)$/i.test(algorithm)) { rows = rows.filter((o) => o.algorithm === o.serviceAlgorithm); chips.push({ label: "알고리즘", value: "제품별 적용 알고리즘" }); }
  else if (/^(all|전체)$/i.test(algorithm)) chips.push({ label: "알고리즘", value: "전체" });
  else { const k = match(algorithm, { "ALG-1": "ALG-1", "ALG-2": "ALG-2", "ALG-3": "ALG-3" }, "알고리즘"); rows = rows.filter((o) => o.algorithm === k); chips.push({ label: "알고리즘", value: k }); }

  const first = /^(first|1|1차)$/i.test(String(raw.round ?? ""));
  rows = rows.filter((o) => (first ? o.round === 1 : o.round === o.lastRound));
  chips.push({ label: "시험 회차", value: first ? "1차" : "최종" });

  if (!isTrue(raw.include_pilot)) {
    const pilots = new Set(rows.filter((o) => o.pilot).map((o) => o.lot)).size;
    rows = rows.filter((o) => !o.pilot);
    if (pilots) notes.push(`시생산 lot ${pilots}개는 뺐습니다.`);
  } else chips.push({ label: "시생산", value: "포함" });

  let filters = raw.filters;
  if (typeof filters === "string" && filters.trim()) { try { filters = JSON.parse(filters) as Record<string, unknown>; } catch { throw new InputError('filters는 {"dryer":"D2"} 같은 객체여야 합니다.'); } }
  if (filters && typeof filters === "object")
    for (const [k, v] of Object.entries(filters)) {
      if (v === null || v === undefined || v === "") continue;
      const factor = parseFactor(k);
      if (factor.kind === "number") {
        const range = /^\s*(-?[\d.]+)?\s*~\s*(-?[\d.]+)?\s*$/.exec(String(v));
        if (!range) throw new InputError(`${factor.key}는 "58~61"처럼 범위로 적어 주세요.`);
        const [lo, hi] = [range[1] ? Number(range[1]) : -Infinity, range[2] ? Number(range[2]) : Infinity];
        rows = rows.filter((o) => typeof o.factors[factor.key] === "number" && (o.factors[factor.key] as number) >= lo && (o.factors[factor.key] as number) <= hi);
      } else {
        const wanted = (Array.isArray(v) ? v : String(v).split(",")).map(flat);
        const known = [...new Set(observations.map((o) => String(o.factors[factor.key])))];
        const unknown = wanted.filter((w) => !known.some((x) => flat(x) === w));
        if (unknown.length) throw new InputError(`${factor.label} "${unknown.join(", ")}" 값은 데이터에 없습니다. 가능한 값: ${known.sort().slice(-14).join(", ")}`);
        rows = rows.filter((o) => wanted.includes(flat(o.factors[factor.key])));
      }
      chips.push({ label: factor.label, value: String(Array.isArray(v) ? v.join(", ") : v) });
    }
  if (!rows.length) throw new InputError(`조건에 맞는 lot이 없습니다. (${chips.map((c) => `${c.label}: ${c.value}`).join(", ")})`);
  return { metric, period, rows, chips, notes };
}
