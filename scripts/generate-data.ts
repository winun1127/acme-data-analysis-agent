/**
 * 가상 기업 acme의 바이오센서 생산·품질 데이터를 만든다.
 * 모든 값은 고정된 시드의 난수에서 나온다. 실제 회사의 데이터를 읽거나 변형하지 않는다.
 *
 * 데이터 안에는 "정답"을 일부러 심어 둔다 (data/ground-truth.json).
 * 에이전트가 정답을 찾아내는지 확인하는 평가(evals)가 이 파일을 기준으로 삼는다.
 */
import { DatabaseSync } from "node:sqlite";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "data", "acme.sqlite");

// ── 난수 (mulberry32 + Box-Muller) ─────────────────────────────
let state = 20261218;
function rand() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const normal = (mean = 0, sd = 1) =>
  mean + sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const pick = <T,>(items: readonly T[]) => items[Math.floor(rand() * items.length)];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, d: number) => Number(v.toFixed(d));

// ── 날짜 ───────────────────────────────────────────────────────
const DAY = 86_400_000;
const day = (s: string) => Date.parse(`${s}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const START = day("2025-01-06");
const END = day("2026-12-18");

// ── 기준 정보 ──────────────────────────────────────────────────
const PRODUCTS = [
  { id: "HOME-1", family: "HOME", name: "acme Home 1", use: "가정용 자가측정", launched: "2022-03-02", algorithm: "ALG-2", share: 0.3 },
  { id: "HOME-2", family: "HOME", name: "acme Home 2", use: "가정용 자가측정", launched: "2024-09-02", algorithm: "ALG-2", share: 0.18 },
  { id: "PRO-1", family: "PRO", name: "acme Pro 1", use: "병원용 현장검사", launched: "2021-06-01", algorithm: "ALG-1", share: 0.2 },
  { id: "PRO-2", family: "PRO", name: "acme Pro 2", use: "병원용 현장검사", launched: "2025-02-03", algorithm: "ALG-2", share: 0.12 },
  { id: "MINI-1", family: "MINI", name: "acme Mini 1", use: "휴대용", launched: "2023-10-04", algorithm: "ALG-2", share: 0.2 },
] as const;
const LEVELS = [60, 120, 250, 400] as const;
const BASE = {
  HOME: { sd: 2.6, cv: 3.05, sdMax: 4.0, cvMax: 4.5 },
  PRO: { sd: 2.15, cv: 2.55, sdMax: 3.5, cvMax: 4.0 },
  MINI: { sd: 2.9, cv: 3.35, sdMax: 4.5, cvMax: 5.0 },
} as const;
const ACCURACY_MIN = 95;

type Material = { id: string; kind: string; supplier: string; received: string; from: number; to: number };
const materials: Material[] = [];
for (const [kind, prefix, months, suppliers] of [
  ["enzyme", "ENZ", 2, ["공급사 P"]],
  ["ink", "INK", 3, ["공급사 Q", "공급사 R"]],
  ["film", "FLM", 3, ["공급사 S"]],
] as const) {
  // 원재료 lot은 겹쳐서 쓰인다. 같은 기간 안에서 원재료끼리 비교할 수 있게 하려는 설계다.
  for (let m = -2; m < 24; m += months) {
    const from = Date.UTC(2025, m, 5);
    const to = Date.UTC(2025, m + months + 1, 20);
    if (to < START || from > END) continue;
    const d = new Date(from);
    const id = `${prefix}-${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    materials.push({ id, kind, supplier: suppliers[materials.length % suppliers.length], received: iso(from - 12 * DAY), from, to });
  }
}
const BAD_ENZYME = "ENZ-2609";
const DRYER_REPLACED = day("2026-06-15");
const DRYER_DRIFT_FROM = day("2026-01-12");

rmSync(OUT, { force: true });
const db = new DatabaseSync(OUT);
db.exec(`
CREATE TABLE product (product_id TEXT PRIMARY KEY, family TEXT NOT NULL, name TEXT NOT NULL, intended_use TEXT NOT NULL, launched_on TEXT NOT NULL, service_algorithm TEXT NOT NULL);
CREATE TABLE material_lot (material_lot TEXT PRIMARY KEY, kind TEXT NOT NULL, supplier TEXT NOT NULL, received_on TEXT NOT NULL);
CREATE TABLE lot (lot_no TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES product, made_on TEXT NOT NULL, line TEXT NOT NULL, is_pilot INTEGER NOT NULL, quantity INTEGER NOT NULL, status TEXT NOT NULL);
CREATE TABLE process (lot_no TEXT PRIMARY KEY REFERENCES lot, enzyme_lot TEXT, ink_lot TEXT, film_lot TEXT, print_thickness_um REAL, coat_weight_mg REAL, coat_viscosity_cp REAL, dryer TEXT, dry_temp_c REAL, dry_minutes REAL, laminate_pressure_kpa REAL, cut_width_mm REAL, room_humidity_pct REAL, shift TEXT);
CREATE TABLE precision_test (lot_no TEXT NOT NULL REFERENCES lot, round INTEGER NOT NULL, algorithm TEXT NOT NULL, level_mgdl INTEGER NOT NULL, tested_on TEXT NOT NULL, n INTEGER NOT NULL, mean REAL NOT NULL, sd REAL NOT NULL, cv REAL NOT NULL, PRIMARY KEY (lot_no, round, algorithm, level_mgdl));
CREATE TABLE accuracy_test (lot_no TEXT NOT NULL REFERENCES lot, round INTEGER NOT NULL, algorithm TEXT NOT NULL, tested_on TEXT NOT NULL, n INTEGER NOT NULL, within_15 REAL NOT NULL, bias_pct REAL NOT NULL, PRIMARY KEY (lot_no, round, algorithm));
CREATE TABLE spec_limit (family TEXT NOT NULL, metric TEXT NOT NULL, lower REAL, upper REAL, PRIMARY KEY (family, metric));
CREATE TABLE change_log (change_id TEXT PRIMARY KEY, changed_on TEXT NOT NULL, kind TEXT NOT NULL, target TEXT NOT NULL, summary TEXT NOT NULL);
CREATE INDEX lot_made ON lot(made_on);
`);
const insert = (table: string, row: Record<string, string | number | null>) => {
  const keys = Object.keys(row);
  db.prepare(`INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...Object.values(row));
};

db.exec("BEGIN");
for (const p of PRODUCTS)
  insert("product", { product_id: p.id, family: p.family, name: p.name, intended_use: p.use, launched_on: p.launched, service_algorithm: p.algorithm });
for (const m of materials) insert("material_lot", { material_lot: m.id, kind: m.kind, supplier: m.supplier, received_on: m.received });
for (const [family, b] of Object.entries(BASE)) {
  insert("spec_limit", { family, metric: "precision_sd", lower: null, upper: b.sdMax });
  insert("spec_limit", { family, metric: "precision_cv", lower: null, upper: b.cvMax });
  insert("spec_limit", { family, metric: "accuracy_within_15", lower: ACCURACY_MIN, upper: null });
  insert("spec_limit", { family, metric: "accuracy_bias", lower: -5, upper: 5 });
}
for (const [i, [on, kind, target, summary]] of [
  ["2025-04-14", "설비", "라인 L3", "라인 L3 증설 후 양산 투입"],
  ["2025-09-01", "원재료", "잉크", "잉크 공급사 이원화 (공급사 Q, R 병행)"],
  ["2026-03-02", "알고리즘", "ALG-3", "차기 측정 알고리즘 ALG-3 병행 평가 시작 (HOME, MINI)"],
  ["2026-06-15", "설비", "건조기 D2", "건조기 D2 히터와 온도 센서 교체"],
  ["2026-09-05", "원재료", BAD_ENZYME, "효소 신규 lot ENZ-2609 투입 시작"],
  ["2026-10-12", "환경", "절단실", "절단실 공조 필터 교체"],
].entries())
  insert("change_log", { change_id: `CHG-${String(i + 1).padStart(3, "0")}`, changed_on: on, kind, target, summary });

const serial = new Map<string, number>();
let count = 0;
for (let t = START; t <= END; t += DAY) {
  const weekday = new Date(t).getUTCDay();
  if (weekday === 0 || weekday === 6) continue;
  const lotsToday = rand() < 0.45 ? 2 : 1;
  for (let k = 0; k < lotsToday; k++) {
    let r = rand();
    let product: (typeof PRODUCTS)[number] = PRODUCTS[0];
    for (const p of PRODUCTS) if ((r -= p.share) <= 0) { product = p; break; }
    if (t < day(product.launched)) product = PRODUCTS[2];
    const base = BASE[product.family];
    const month = new Date(t).getUTCMonth();
    const yymm = iso(t).slice(2, 7).replace("-", "");
    const key = `${product.id}-${yymm}`;
    serial.set(key, (serial.get(key) ?? 0) + 1);
    const lotNo = `${product.id.replace("-", "")[0]}${product.id.slice(-1)}-${yymm}-${String(serial.get(key)).padStart(3, "0")}`;
    const pilot = rand() < 0.055;
    const line = t < day("2025-04-14") ? pick(["L1", "L2"]) : pick(["L1", "L2", "L3"]);
    const use = (kind: string) => pick(materials.filter((m) => m.kind === kind && t >= m.from && t <= m.to)).id;
    const enzyme = use("enzyme");
    const dryer = rand() < 0.5 ? "D1" : "D2";

    // 여름에 습도가 높다.
    const humidity = clamp(normal(43 + 9 * Math.sin(((month - 3) / 12) * 2 * Math.PI), 5), 25, 70);
    const drift = dryer === "D2" && t >= DRYER_DRIFT_FROM && t < DRYER_REPLACED ? (t - DRYER_DRIFT_FROM) / (DRYER_REPLACED - DRYER_DRIFT_FROM) : 0;
    const dryTemp = normal(62, 0.7) - 5 * drift;
    const coat = normal(1.8, 0.09);
    let viscosity: number = normal(24, 1.6);
    if (++count === 611) viscosity *= 10; // 소수점 입력 실수를 흉내 낸 값

    insert("lot", { lot_no: lotNo, product_id: product.id, made_on: iso(t), line, is_pilot: pilot ? 1 : 0, quantity: Math.round(normal(pilot ? 4000 : 60000, pilot ? 500 : 5000) / 100) * 100, status: "" });
    insert("process", {
      lot_no: lotNo, enzyme_lot: enzyme, ink_lot: use("ink"), film_lot: use("film"),
      print_thickness_um: round(normal(11.5, 0.45), 2), coat_weight_mg: round(coat, 3), coat_viscosity_cp: round(viscosity, 1), dryer,
      dry_temp_c: round(dryTemp, 1), dry_minutes: round(normal(9, 0.35), 1), laminate_pressure_kpa: round(normal(310, 11), 0), cut_width_mm: round(normal(5.6, 0.025), 3),
      room_humidity_pct: rand() < 0.025 ? null : round(humidity, 1), shift: pick(["주간", "야간"]),
    });

    // ── 심어 둔 효과 ──
    const enzymeEffect = enzyme === BAD_ENZYME && product.family === "HOME" ? 0.95 : 0;
    const humidityEffect = product.family === "MINI" ? 0.055 * (humidity - 45) : 0;
    const pilotEffect = pilot ? 1.3 : 0;
    const coatEffect = product.family === "HOME" ? -4.2 * (coat - 1.8) : 0;
    const lotCv = normal(0, 0.3);
    const lotBias = normal(0, 0.8);
    const lotAcc = normal(0, 0.75);
    const algorithms: string[] = [product.algorithm];
    if (t >= day("2026-03-02") && product.family !== "PRO") algorithms.push("ALG-3");

    const retest = rand() < 0.08;
    let released = true;
    for (let rd = 1; rd <= (retest ? 2 : 1); rd++) {
      const roundEffect = retest && rd === 1 ? 1.15 : 0; // 재시험 사유가 된 1차 시험
      const testedOn = iso(Math.min(END, t + (rd === 1 ? 2 + Math.floor(rand() * 4) : 8 + Math.floor(rand() * 6)) * DAY));
      for (const algorithm of algorithms) {
        const algCv = algorithm === "ALG-3" ? -0.32 : algorithm === "ALG-1" ? 0.1 : 0;
        const algBias = algorithm === "ALG-3" ? 0.2 : algorithm === "ALG-1" ? 1.1 : 1.3;
        for (const level of LEVELS) {
          const mean = level * (1 + (algBias + lotBias * 0.5 + 1.8 * drift) / 100) + normal(0, level * 0.006);
          let sd: number, cv: number;
          if (level < 100) {
            sd = Math.max(1, base.sd + algCv * 0.7 + lotCv + (enzymeEffect + humidityEffect + pilotEffect + roundEffect) * 0.7 + coatEffect + normal(0, 0.25));
            cv = (sd / mean) * 100;
          } else {
            const levelShift = level === 120 ? 0.15 : level === 250 ? 0 : -0.1;
            cv = Math.max(1.2, base.cv + levelShift + algCv + lotCv + enzymeEffect + humidityEffect + pilotEffect + roundEffect + coatEffect * 0.35 + normal(0, 0.22));
            sd = (cv / 100) * mean;
          }
          insert("precision_test", { lot_no: lotNo, round: rd, algorithm, level_mgdl: level, tested_on: testedOn, n: 100, mean: round(mean, 1), sd: round(sd, 2), cv: round(cv, 2) });
          if (algorithm === product.algorithm && rd === (retest ? 2 : 1) && (level < 100 ? sd > base.sdMax : cv > base.cvMax)) released = false;
        }
        const within = clamp(
          98.4 + lotAcc + (algorithm === "ALG-3" ? 0.5 : 0) - enzymeEffect * 0.9 - (product.family === "PRO" ? 3.6 : 1.0) * drift - pilotEffect - roundEffect * 1.4, 80, 100,
        );
        const n = 200;
        const hit = Math.round((within / 100) * n) / n * 100;
        insert("accuracy_test", { lot_no: lotNo, round: rd, algorithm, tested_on: testedOn, n, within_15: round(hit, 1), bias_pct: round(algBias + lotBias + (product.family === "PRO" ? 3.2 : 1.8) * drift, 2) });
        if (algorithm === product.algorithm && rd === (retest ? 2 : 1) && hit < ACCURACY_MIN) released = false;
      }
    }
    db.prepare("UPDATE lot SET status=? WHERE lot_no=?").run(pilot ? "시생산" : released ? "출하" : "보류", lotNo);
  }
}
db.exec("COMMIT; VACUUM;");

const one = (sql: string) => db.prepare(sql).get() as Record<string, number | string>;
writeFileSync(
  path.join(process.cwd(), "data", "ground-truth.json"),
  JSON.stringify(
    {
      note: "데이터 생성기가 일부러 심어 둔 정답. 에이전트에게는 보여 주지 않고 평가에만 쓴다.",
      effects: [
        { id: "enzyme", where: "HOME, 2026-09-05 이후", cause: "효소 lot ENZ-2609", effect: "정밀도 CV 약 +0.95%p" },
        { id: "dryer", where: "PRO, 2026-01-12 ~ 2026-06-14, 건조기 D2", cause: "건조 온도가 최대 5℃ 하락", effect: "정확도(±15%) 최대 -3.6%p, 편향 최대 +3.2%p, 2026-06-15 교체 후 회복" },
        { id: "humidity", where: "MINI", cause: "작업실 습도", effect: "습도 1%p당 CV 약 +0.055%p" },
        { id: "algorithm", where: "HOME, MINI, 2026-03-02 이후", cause: "ALG-3", effect: "ALG-2보다 CV 약 -0.32%p, 편향 1.1%p 축소" },
        { id: "coat", where: "HOME", cause: "도포량", effect: "도포량이 적을수록 저농도 SD 증가" },
      ],
      traps: ["시생산 lot은 정밀도가 나쁘다", "재시험 lot의 1차 결과는 나쁘다", "점도 한 건이 10배로 입력됐다", "교대와 라인과 잉크와 필름은 영향이 없다"],
    },
    null, 2,
  ) + "\n",
);
console.log(one("SELECT count(*) lots, min(made_on) a, max(made_on) b, sum(is_pilot) pilots, sum(status='보류') held FROM lot"));
console.log(one("SELECT count(*) n FROM precision_test"), one("SELECT count(*) n FROM accuracy_test"));
db.close();
