import assert from "node:assert/strict";
import test from "node:test";
import { analyze, summarize } from "../src/lib/analysis/run";
import { parsePeriod } from "../src/lib/analysis/params";
import { checkSql, runSql } from "../src/lib/db";

const panel = (r: ReturnType<typeof analyze>, id: string) => r.panels.find((p) => p.id.startsWith(id))!;
const top = (r: ReturnType<typeof analyze>, id: string) => panel(r, id).tables[0].rows[0];

// 데이터에 심어 둔 정답(data/ground-truth.json)을 도구가 찾아내는지 본다.
test("HOME 정밀도 악화의 원인으로 효소 lot을 가장 먼저 꼽는다", () => {
  assert.equal(top(analyze("screen_causes", { family: "HOME", metric: "precision_cv", period: "4M" }), "HOME")[1], "enzyme_lot");
  const c = analyze("compare_groups", { family: "HOME", metric: "precision_cv", factor: "enzyme_lot", period: "4M" });
  assert.match(panel(c, "HOME").verdict!, /ENZ-2609/);
  assert.ok(c.notes.some((n) => n.includes("같은 기간끼리")));
});
test("PRO 정확도 저하의 원인으로 건조를 꼽고, 교체 뒤에는 차이가 없다", () => {
  const before = analyze("compare_groups", { family: "PRO", metric: "accuracy_within_15", factor: "dryer", period: "2026-02~2026-06-14" });
  assert.ok(before.panels.some((p) => /차이가 있습니다/.test(p.verdict!) && /D2/.test(p.verdict!)));
  const after = analyze("compare_groups", { family: "PRO", metric: "accuracy_bias", factor: "dryer", period: "2026-06-15~2026-12-18" });
  assert.ok(after.panels.every((p) => !/차이가 있습니다/.test(p.verdict!)));
});
test("MINI에서 습도와 CV의 상관을 찾는다", () => {
  assert.match(panel(analyze("correlate_factor", { family: "MINI", factor: "room_humidity_pct", period: "all" }), "MINI").verdict!, /양의 상관/);
});
test("ALG-3은 같은 lot끼리 비교한다", () => {
  const r = analyze("compare_groups", { family: "HOME", factor: "algorithm", period: "all" });
  const rows = panel(r, "HOME").tables[0].rows;
  assert.deepEqual(rows.map((x) => x[0]), ["ALG-2", "ALG-3"]);
  assert.equal(rows[0][1], rows[1][1]);
});
test("점도 입력 실수를 상관 계산에서 뺀다", () => {
  assert.ok(analyze("correlate_factor", { factor: "coat_viscosity_cp", period: "all" }).notes.some((n) => n.includes("입력 실수")));
});
test("모든 도구가 기본 인자로 돌고 요약이 짧다", () => {
  for (const [t, a] of [["metric_trend", {}], ["compare_groups", { factor: "line" }], ["screen_causes", {}], ["correlate_factor", { factor: "건조 온도" }], ["control_chart", {}], ["list_lots", { only_failed: true, period: "all" }], ["lot_detail", { lot_no: "h1-2610-001" }]] as const) {
    const size = JSON.stringify(summarize(analyze(t, a))).length;
    assert.ok(size < 16000, `${t} ${size}`);
  }
});
test("입력을 너그럽게 읽고, 모르는 값이면 가능한 값을 알려 준다", () => {
  assert.equal(analyze("metric_trend", { family: "acme Home 1" }).scope.find((c) => c.label === "제품")!.value, "acme Home 1");
  assert.equal(analyze("metric_trend", { product: "home", metric: "정밀도 CV" }).panels[0].id, "HOME · ALG-2");
  assert.throws(() => analyze("metric_trend", { metric: "맛" }), /가능한 값/);
  assert.throws(() => analyze("metric_trend", { filters: { dryer: "D9" } }), /D1, D2/);
  assert.deepEqual(parsePeriod("3M"), { from: "2026-10-01", to: "2026-12-18" });
  assert.deepEqual(parsePeriod("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
  assert.throws(() => parsePeriod("2026-02-31~2026-03-01"));
});
test("SQL은 읽기만 허용한다", async () => {
  for (const bad of ["DELETE FROM lot", "SELECT 1; DROP TABLE lot", "PRAGMA table_info(lot)", "WITH x AS (SELECT 1) DELETE FROM lot", "ATTACH 'x' AS y", ""]) assert.ok(checkSql(bad), bad);
  assert.equal(checkSql("SELECT 'a;b' -- 주석;\n FROM lot;"), null);
  const r = await runSql("SELECT count(*) AS n FROM lot");
  assert.deepEqual(r.columns, ["n"]);
  assert.ok((r.rows[0][0] as number) > 700);
  assert.equal((await runSql("SELECT * FROM precision_test")).truncated, true);
  await assert.rejects(runSql("SELECT nope FROM lot"), /nope/);
  await assert.rejects(runSql("WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT count(*) FROM c", 500), /중단/);
});

test("출하 보류 lot은 lot.status로 고른다", () => {
  const held = analyze("list_lots", { status: "보류", period: "all", filters: { enzyme_lot: "ENZ-2609" } });
  assert.equal(held.panels[0].tables[0].rows.length, 7);
  assert.ok(held.panels[0].tables[0].rows.every((r) => r[3] === "보류"));
});
