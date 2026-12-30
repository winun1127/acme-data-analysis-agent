import { query } from "../db";
import type { FactorKey, Family, MetricKey } from "./catalog";

type Row = Record<string, string | number | null>;
export type Observation = {
  lot: string; product: string; family: Family; madeOn: string; pilot: boolean; status: string;
  algorithm: string; serviceAlgorithm: string; round: number; lastRound: number; testedOn: string;
  values: Partial<Record<MetricKey, number>>;
  /** 농도별 값. SD는 저농도, CV는 나머지 농도에 쓴다. */
  levels: Record<number, { sd: number; cv: number; mean: number }>;
  factors: Record<FactorKey, string | number | null>;
};
export type Limit = { lower: number | null; upper: number | null };

let cache: { observations: Observation[]; latest: string; earliest: string; limits: Record<string, Limit>; changes: { id: string; on: string; kind: string; target: string; summary: string }[] } | undefined;

export function dataset() {
  if (cache) return cache;
  const lots = new Map(query<Row>("SELECT * FROM lot JOIN process USING (lot_no) JOIN product USING (product_id)").map((r) => [r.lot_no as string, r]));
  const rounds = new Map(query<{ lot_no: string; r: number }>("SELECT lot_no, max(round) r FROM accuracy_test GROUP BY 1").map((r) => [r.lot_no, r.r]));
  const observations = new Map<string, Observation>();
  for (const a of query<Row>("SELECT * FROM accuracy_test ORDER BY lot_no, round, algorithm")) {
    const lot = lots.get(a.lot_no as string)!;
    const factors = {} as Observation["factors"];
    for (const k of ["enzyme_lot", "ink_lot", "film_lot", "dryer", "line", "shift", "status", "print_thickness_um", "coat_weight_mg", "coat_viscosity_cp", "dry_temp_c", "dry_minutes", "laminate_pressure_kpa", "cut_width_mm", "room_humidity_pct"] as const) factors[k] = lot[k];
    factors.product = lot.name;
    factors.algorithm = a.algorithm;
    factors.month = (lot.made_on as string).slice(0, 7);
    observations.set(`${a.lot_no}|${a.round}|${a.algorithm}`, {
      lot: a.lot_no as string, product: lot.product_id as string, family: lot.family as Family, madeOn: lot.made_on as string, pilot: lot.is_pilot === 1, status: lot.status as string,
      algorithm: a.algorithm as string, serviceAlgorithm: lot.service_algorithm as string, round: a.round as number, lastRound: rounds.get(a.lot_no as string)!, testedOn: a.tested_on as string,
      values: { accuracy_within_15: a.within_15 as number, accuracy_bias: a.bias_pct as number }, levels: {}, factors,
    });
  }
  for (const p of query<Row>("SELECT * FROM precision_test")) {
    const o = observations.get(`${p.lot_no}|${p.round}|${p.algorithm}`)!;
    o.levels[p.level_mgdl as number] = { sd: p.sd as number, cv: p.cv as number, mean: p.mean as number };
  }
  for (const o of observations.values()) {
    const at = Object.entries(o.levels);
    const avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
    o.values.precision_sd = avg(at.filter(([l]) => +l < 100).map(([, v]) => v.sd));
    o.values.precision_cv = avg(at.filter(([l]) => +l >= 100).map(([, v]) => v.cv));
  }
  const list = [...observations.values()].sort((a, b) => a.madeOn.localeCompare(b.madeOn) || a.lot.localeCompare(b.lot));
  const limits: Record<string, Limit> = {};
  for (const l of query<{ family: string; metric: string } & Limit>("SELECT * FROM spec_limit")) limits[`${l.family}|${l.metric}`] = { lower: l.lower, upper: l.upper };
  const changes = query<{ change_id: string; changed_on: string; kind: string; target: string; summary: string }>("SELECT * FROM change_log ORDER BY changed_on").map((c) => ({ id: c.change_id, on: c.changed_on, kind: c.kind, target: c.target, summary: c.summary }));
  return (cache = { observations: list, latest: list.at(-1)!.madeOn, earliest: list[0].madeOn, limits, changes });
}
