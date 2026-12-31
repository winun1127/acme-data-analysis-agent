"use client";
import { BarChart, BoxplotChart, LineChart, ScatterChart } from "echarts/charts";
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { ScatterJitter } from "echarts/features";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";
import type { Chart, Limits } from "@/lib/analysis/types";

echarts.use([BarChart, BoxplotChart, LineChart, ScatterChart, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, ScatterJitter, SVGRenderer]);

/** 검증한 범주 색. 순서를 바꾸면 색약 구분이 깨진다. */
export const SERIES = ["#00907f", "#f47230", "#257de0", "#ee7fac", "#6a4ce2", "#f2a600", "#53625e", "#a3b0ab"];
const INK = "#13211e", SUB = "#53625e", GRID = "#e8ecea", AXIS = "#c5cdc9", BAD = "#dc3c3d", GRAY = "#b9c3bf";
const FONT = '"Pretendard Variable", Pretendard, sans-serif';
type Option = Record<string, unknown>;

const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const row = (label: string, value: unknown) => `<div style="display:flex;justify-content:space-between;gap:18px"><span style="color:${SUB}">${esc(label)}</span><b style="font-weight:600">${esc(value)}</b></div>`;
const tip = (title: string, rows: [string, unknown][]) => `<div style="font-weight:700;margin-bottom:4px">${esc(title)}</div>${rows.map(([l, v]) => row(l, v)).join("")}`;
const tooltip = { backgroundColor: "#fff", borderColor: "#dde3e0", borderWidth: 1, padding: [10, 12], textStyle: { color: INK, fontSize: 13, fontFamily: FONT }, extraCssText: "box-shadow:0 6px 20px rgba(19,33,30,.12);border-radius:10px", confine: true };
const valueAxis = (name: string, unit = "") => ({ type: "value", scale: true, name: unit ? `${name} (${unit})` : name, nameTextStyle: { color: SUB, fontSize: 12 }, axisLabel: { color: SUB, fontSize: 12, formatter: (v: number) => String(Number(v.toFixed(3))) }, splitLine: { lineStyle: { color: GRID } }, axisLine: { show: false }, axisTick: { show: false } });
const catAxis = (data: string[]) => ({ type: "category", data, axisLabel: { color: SUB, fontSize: 12, hideOverlap: true }, axisLine: { lineStyle: { color: AXIS } }, axisTick: { show: false } });
const dashed = (value: number, label: string, axis: "xAxis" | "yAxis", color = SUB, start = false) => ({ [axis]: value, label: { formatter: label, color, fontSize: 12, fontFamily: FONT, position: axis === "yAxis" ? (start ? "insideStartTop" : "insideEndTop") : "end" }, lineStyle: { type: [6, 4], width: 1.5, color } });
const limitLines = (l: Limits, axis: "xAxis" | "yAxis") => [...(l.upper !== null ? [dashed(l.upper, `기준 상한 ${l.upper}`, axis, "#b3261e")] : []), ...(l.lower !== null ? [dashed(l.lower, `기준 하한 ${l.lower}`, axis, "#b3261e")] : [])];
/** 값과 기준선이 모두 보이도록 축 범위를 잡는다. */
const range = (values: number[], l?: Limits) => {
  const all = [...values, ...(l ? [l.lower, l.upper] : [])].filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo || 1) * 0.08;
  const step = 10 ** Math.floor(Math.log10(hi - lo || 1)) / 2;
  return { min: Math.floor((lo - pad) / step) * step, max: Math.ceil((hi + pad) / step) * step };
};
const markLine = (data: unknown[]) => ({ symbol: "none", silent: true, data, animation: false });
const ring = { borderColor: "#fff", borderWidth: 1.5 };

function build(c: Chart): { option: Option; height: number } {
  const grid = { left: 8, right: 16, top: 40, bottom: 8, containLabel: true };
  switch (c.kind) {
    case "trend": {
      const lo = c.points.map((p) => p.mean - (p.sd ?? 0)), hi = c.points.map((p) => p.mean + (p.sd ?? 0));
      const r = range([...lo, ...hi], c.limits);
      return { height: 320, option: { grid: { ...grid, top: c.changes.length ? 62 : 40 }, tooltip: { ...tooltip, trigger: "axis", axisPointer: { lineStyle: { color: AXIS } }, formatter: (ps: { dataIndex: number }[]) => { const p = c.points[ps[0].dataIndex]; return tip(p.x, [["평균", `${p.mean.toFixed(c.digits)} ${c.unit}`], ["표준편차", p.sd === null ? "-" : p.sd.toFixed(c.digits)], ["lot 수", p.n], ...c.changes.filter((h) => h.x === p.x).map((h): [string, unknown] => ["변경", h.label])]); } },
        xAxis: { ...catAxis(c.points.map((p) => p.x)), boundaryGap: false }, yAxis: { ...valueAxis(c.yLabel, c.unit), ...r },
        series: [
          { type: "line", data: lo, stack: "band", symbol: "none", lineStyle: { opacity: 0 }, silent: true, stackStrategy: "all" },
          { type: "line", data: hi.map((h, i) => h - lo[i]), stack: "band", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: SERIES[0], opacity: 0.12 }, silent: true, stackStrategy: "all" },
          { type: "line", z: 5, data: c.points.map((p) => ({ value: p.mean, symbolSize: p.flag ? 13 : 8, itemStyle: { color: p.flag ? BAD : SERIES[0], ...ring } })), symbol: "circle", lineStyle: { width: 2, color: SERIES[0] }, markLine: markLine([...limitLines(c.limits, "yAxis"), ...c.changes.map((h, i) => ({ xAxis: h.x, label: { formatter: h.label.split(" (")[0], color: SUB, fontSize: 11, fontFamily: FONT, position: "end", distance: i % 2 ? 18 : 4 }, lineStyle: { color: AXIS, width: 1, type: "solid" } }))]) },
        ] } };
    }
    case "groups": {
      const r = range(c.groups.flatMap((g) => [g.min, g.max]), c.limits);
      return { height: Math.max(220, 90 + c.groups.length * 44), option: { grid: { ...grid, top: 28, bottom: 26 }, tooltip: { ...tooltip, trigger: "item", formatter: (p: { seriesIndex: number; dataIndex: number; data: { lot?: string; value: (string | number)[] } }) => { if (p.data?.lot) return tip(p.data.lot, [["값", `${Number(p.data.value[0]).toFixed(c.digits)} ${c.unit}`]]); const g = c.groups[p.dataIndex]; return tip(g.name, [["평균", g.mean.toFixed(c.digits)], ["중앙값", g.median.toFixed(c.digits)], ["사분위", `${g.q1.toFixed(c.digits)} ~ ${g.q3.toFixed(c.digits)}`], ["lot 수", g.n]]); } },
        yAxis: { ...catAxis(c.groups.map((g) => g.name)), inverse: true, jitter: 18, jitterOverlap: true, axisLabel: { color: INK, fontSize: 12, interval: 0, formatter: (v: string) => `${v}  (${c.groups.find((g) => g.name === v)?.n})` } },
        xAxis: { ...valueAxis(c.yLabel, c.unit), ...r, nameLocation: "middle", nameGap: 28 },
        series: [
          { type: "boxplot", boxWidth: [8, 22], itemStyle: { color: "rgba(0,144,127,.10)", borderColor: SERIES[0], borderWidth: 1.5 }, data: c.groups.map((g) => [Math.max(g.min, g.q1 - 1.5 * (g.q3 - g.q1)), g.q1, g.median, g.q3, Math.min(g.max, g.q3 + 1.5 * (g.q3 - g.q1))]), markLine: markLine(limitLines(c.limits, "xAxis")) },
          { type: "scatter", symbolSize: 6, itemStyle: { color: SERIES[0], opacity: 0.45 }, data: c.groups.flatMap((g) => g.dots.map((d) => ({ value: [d.y, g.name], lot: d.lot }))) },
          { type: "scatter", symbol: "diamond", symbolSize: 13, z: 6, itemStyle: { color: SERIES[1], ...ring }, data: c.groups.map((g) => [g.mean, g.name]) },
        ] } };
    }
    case "rank": {
      return { height: Math.max(180, 50 + c.items.length * 27), option: { grid: { ...grid, top: 6, right: 48, bottom: 26 }, tooltip: { ...tooltip, trigger: "item", formatter: (p: { dataIndex: number }) => { const i = c.items[p.dataIndex]; return tip(i.name, [[c.xLabel, i.value.toFixed(3)], ["판단", i.significant ? "뚜렷함" : "확인 안 됨"]]); } },
        yAxis: { ...catAxis(c.items.map((i) => i.name)), inverse: true, axisLabel: { color: INK, fontSize: 12, interval: 0 } }, xAxis: { ...valueAxis(c.xLabel), scale: false, min: 0, nameLocation: "middle", nameGap: 28 },
        series: [{ type: "bar", barMaxWidth: 14, data: c.items.map((i) => ({ value: i.value, itemStyle: { color: i.significant ? SERIES[0] : GRAY, borderRadius: [0, 4, 4, 0] } })), label: { show: true, position: "right", color: INK, fontSize: 12, fontFamily: FONT, formatter: (p: { dataIndex: number }) => (c.items[p.dataIndex].significant ? c.items[p.dataIndex].value.toFixed(2) : "") } }] } };
    }
    case "scatter": {
      const xs = c.dots.map((d) => Number(d.x));
      const [a, b] = [Math.min(...xs), Math.max(...xs)];
      return { height: 340, option: { grid: { ...grid, bottom: 26 }, tooltip: { ...tooltip, trigger: "item", formatter: (p: { data: { lot?: string; value: number[] } }) => (p.data.lot ? tip(p.data.lot, [[c.xLabel, `${p.data.value[0]} ${c.xUnit}`], [c.yLabel, `${p.data.value[1].toFixed(c.digits)} ${c.unit}`]]) : "") },
        xAxis: { ...valueAxis(c.xLabel, c.xUnit), nameLocation: "middle", nameGap: 28, ...range(xs), axisLine: { show: true, lineStyle: { color: AXIS } }, splitLine: { show: false } }, yAxis: { ...valueAxis(c.yLabel, c.unit), ...range(c.dots.map((d) => d.y), c.limits) },
        series: [
          { type: "scatter", symbolSize: 9, itemStyle: { color: SERIES[0], opacity: 0.6, borderColor: "#fff", borderWidth: 1 }, data: c.dots.map((d) => ({ value: [Number(d.x), d.y], lot: d.lot })), markLine: markLine(limitLines(c.limits, "yAxis")) },
          ...(c.fit ? [{ type: "line", silent: true, symbol: "none", lineStyle: { width: 2, color: SERIES[1] }, data: [a, b].map((x) => [x, c.fit!.intercept + c.fit!.slope * x]) }] : []),
        ] } };
    }
    case "control": {
      return { height: 340, option: { grid: { ...grid, right: 20 }, tooltip: { ...tooltip, trigger: "axis", axisPointer: { lineStyle: { color: AXIS } }, formatter: (ps: { dataIndex: number }[]) => { const d = c.dots[ps[0].dataIndex]; return tip(d.lot, [["생산일", d.x], ["값", `${d.y.toFixed(c.digits)} ${c.unit}`], ...(d.rules.length ? [["신호", `규칙 ${d.rules.join(", ")}`] as [string, unknown]] : [])]); } },
        xAxis: { ...catAxis(c.dots.map((d) => String(d.x))), axisLabel: { color: SUB, fontSize: 12, hideOverlap: true, formatter: (v: string) => v.slice(2) } },
        yAxis: { ...valueAxis(c.yLabel, c.unit), ...range([...c.dots.map((d) => d.y), c.ucl, c.lcl], c.limits) },
        series: [{ type: "line", data: c.dots.map((d) => ({ value: d.y, symbolSize: d.rules.length ? 10 : 6, itemStyle: { color: d.rules.length ? BAD : SERIES[0], ...ring } })), symbol: "circle", showAllSymbol: true, lineStyle: { width: 1.2, color: "#8fc9c0" }, markLine: markLine([...limitLines(c.limits, "yAxis"), dashed(c.ucl, `관리상한 ${c.ucl.toFixed(c.digits)}`, "yAxis", SUB, true), dashed(c.lcl, `관리하한 ${c.lcl.toFixed(c.digits)}`, "yAxis", SUB, true), { ...dashed(c.center, `중심 ${c.center.toFixed(c.digits)}`, "yAxis", SUB, true), lineStyle: { type: "solid", width: 1, color: AXIS } }]) }] } };
    }
    case "profile": {
      const clip = (z: number) => Math.max(-6, Math.min(6, z));
      return { height: 60 + c.items.length * 32, option: { grid: { ...grid, top: 6, right: 24, bottom: 26 }, tooltip: { ...tooltip, trigger: "item", formatter: (p: { dataIndex: number }) => { const i = c.items[p.dataIndex]; return tip(i.name, [["이 lot", i.value], ["보통", i.typical], ["벗어난 정도", `${i.z}σ`]]); } },
        yAxis: { ...catAxis(c.items.map((i) => i.name)), inverse: true, axisLine: { show: false }, axisLabel: { color: INK, fontSize: 12, interval: 0, formatter: (v: string) => `${v}  ${c.items.find((i) => i.name === v)?.value}` } }, xAxis: { ...valueAxis("평소와의 거리 (σ)"), min: -6, max: 6, interval: 3, nameLocation: "middle", nameGap: 28 },
        series: [{ type: "bar", barMaxWidth: 12, data: c.items.map((i) => ({ value: clip(i.z), itemStyle: { color: Math.abs(i.z) > 3 ? BAD : SERIES[0], borderRadius: i.z >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4] } })), markLine: markLine([-3, 3].map((v) => ({ ...dashed(v, "", "xAxis"), label: { show: false } }))) }] } };
    }
    case "custom": {
      const many = c.series.length > 1;
      const scatter = c.type === "scatter";
      return { height: 340, option: { color: SERIES, grid: { ...grid, top: many ? 66 : 40, bottom: scatter ? 26 : 8 }, legend: many ? { top: 0, left: 0, icon: "roundRect", itemWidth: 12, itemHeight: 8, textStyle: { color: INK, fontSize: 12, fontFamily: FONT } } : undefined,
        tooltip: { ...tooltip, trigger: scatter ? "item" : "axis", axisPointer: { type: c.type === "bar" ? "shadow" : "line" } },
        xAxis: scatter ? { ...valueAxis(c.xLabel), nameLocation: "middle", nameGap: 28 } : { ...catAxis(c.categories), boundaryGap: c.type === "bar" }, yAxis: { ...valueAxis(c.yLabel), scale: c.type !== "bar", nameTextStyle: { color: SUB, fontSize: 12, align: "left" } },
        series: c.series.map((s) => ({ type: c.type, name: s.name, data: s.data, barMaxWidth: 24, barGap: "10%", symbolSize: 8, symbol: "circle", lineStyle: { width: 2 }, itemStyle: c.type === "bar" ? { borderRadius: [4, 4, 0, 0] } : { ...ring } })) } };
    }
  }
}

export function ChartView({ chart, title, height, compact }: { chart: Chart; title: string; height?: number; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const built = build(chart);
  const h = height ?? built.height;
  useEffect(() => {
    if (!ref.current) return;
    const instance = echarts.init(ref.current, undefined, { renderer: "svg" });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    instance.setOption({ textStyle: { fontFamily: FONT }, animation: !still, animationDuration: 450, ...build(chart).option } as echarts.EChartsCoreOption);
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(ref.current);
    return () => { observer.disconnect(); instance.dispose(); };
  }, [chart]);
  return <div ref={ref} role="img" aria-label={`${title} 차트${compact ? "" : ". 같은 값이 아래 표에 있습니다."}`} style={{ height: h }} className="w-full" />;
}

const KEYS: Record<Chart["kind"], [string, string][]> = {
  trend: [["평균", SERIES[0]], ["평균 ± 표준편차", "#cfe9e5"], ["평소와 다른 구간", BAD]],
  groups: [["lot 하나", "#8fc9c0"], ["평균", SERIES[1]]],
  rank: [["뚜렷한 요인", SERIES[0]], ["확인 안 됨", GRAY]],
  scatter: [["lot 하나", SERIES[0]], ["추세선", SERIES[1]]],
  control: [["lot 하나", SERIES[0]], ["이상 신호", BAD]],
  profile: [["평소 범위", SERIES[0]], ["크게 벗어남 (3σ 초과)", BAD]],
  custom: [],
};
export function ChartKey({ chart }: { chart: Chart }) {
  const keys = KEYS[chart.kind].filter(([k]) => (k !== "추세선" || (chart.kind === "scatter" && chart.fit)) && (k !== "평소와 다른 구간" || (chart.kind === "trend" && chart.points.some((p) => p.flag))));
  return keys.length ? <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted-foreground">{keys.map(([k, color]) => <li key={k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: color }} />{k}</li>)}</ul> : null;
}
