import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as s from "../src/lib/analysis/stats";

const fx = JSON.parse(readFileSync("tests/fixtures/stats.json", "utf8"));
const near = (a: number, b: number, tol = 1e-7) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("그룹 비교가 SciPy·statsmodels와 일치한다", () => {
  for (const c of fx.groups) {
    const f = s.anova(c.groups), k = s.kruskal(c.groups), l = s.levene(c.groups);
    near(f.f, c.f, 1e-8); near(f.p, c.fp); near(k.h, c.h, 1e-8); near(k.p, c.hp); near(l.w, c.w, 1e-8); near(l.p, c.wp);
    s.tukey(c.groups).forEach((t, i) => near(t.p, c.tukey[i], 2e-4));
  }
});
test("상관과 회귀가 SciPy와 일치한다", () => {
  for (const c of fx.corr) {
    const p = s.pearson(c.x, c.y), r = s.spearman(c.x, c.y);
    near(p.r, c.r); near(p.p, c.p); near(p.slope, c.slope); near(p.intercept, c.intercept); near(r.rho, c.rho); near(r.p, c.rhop);
  }
});
test("Mann-Kendall이 kendalltau와 일치한다", () => {
  for (const c of fx.trend) { const m = s.mannKendall(c.y); near(m.tau, c.tau); near(m.p, c.p); }
});
test("BH 보정과 t 분위수", () => {
  s.benjaminiHochberg(fx.bh.p).forEach((q, i) => near(q, fx.bh.q[i]));
  for (const [df, t] of fx.t975) near(s.tQuantile(0.975, df), t, 1e-6);
});
test("Nelson 규칙", () => {
  assert.deepEqual(s.nelson([0, 0.1, 5, 0], 0, 1)[1], [2]);
  assert.equal(s.nelson(Array(9).fill(0.5), 0, 1)[2].length, 9);
  assert.equal(s.nelson(Array(8).fill(0.5), 0, 1)[2].length, 0);
  assert.equal(s.nelson([1, 2, 3, 4, 5, 6], 3.5, 9)[3].length, 6);
  assert.equal(s.nelson([1, 2, 3, 4, 5], 3, 9)[3].length, 0);
  assert.equal(s.nelson(Array.from({ length: 14 }, (_, i) => i % 2), 0.5, 9)[4].length, 14);
});
test("관리한계와 공정능력", () => {
  const c = s.individualsChart([1, 2, 1, 2]);
  near(c.ucl, 1.5 + 3 / 1.128); near(c.mrUcl, 3.267);
  const k = s.capability([1, 2, 3], 1, null, 5);
  assert.equal(k.cp, null); near(k.cpk, 1);
});
