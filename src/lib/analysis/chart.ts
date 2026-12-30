import { runSql } from "../db";
import { InputError, type Report } from "./types";

export type ChartArgs = { title?: string; sql: string; type?: string; x: string; y: string; series?: string; unit?: string };

/** 에이전트가 쓴 SQL 결과를 그대로 그린다. 도구 7종으로 답할 수 없는 질문을 위한 것이다. */
export async function customChart(a: ChartArgs): Promise<Report> {
  const { columns, rows, truncated } = await runSql(a.sql);
  const at = (name: string | undefined, role: string) => {
    const i = columns.findIndex((c) => c.toLowerCase() === String(name ?? "").toLowerCase());
    if (i < 0) throw new InputError(`${role} 열 "${name ?? ""}" 이름이 결과에 없습니다. 결과의 열: ${columns.join(", ")}`);
    return i;
  };
  if (!rows.length) throw new InputError("쿼리 결과가 비어 있어 차트를 그릴 수 없습니다.");
  const type = a.type === "bar" || a.type === "scatter" ? a.type : "line";
  const x = at(a.x, "x"), y = at(a.y, "y"), g = a.series ? at(a.series, "series") : -1;
  if (!rows.some((r) => typeof r[y] === "number")) throw new InputError(`y 열 "${a.y}" 값이 숫자가 아닙니다.`);
  const names = g < 0 ? [a.y] : [...new Set(rows.map((r) => String(r[g])))];
  if (names.length > 8) throw new InputError(`계열이 ${names.length}개라 구분하기 어렵습니다. 8개 이하로 줄여 주세요.`);
  const categories = [...new Set(rows.map((r) => String(r[x])))];
  if (type !== "scatter" && categories.length > 120) throw new InputError("가로축 값이 120개를 넘습니다. 월이나 그룹으로 묶어 주세요.");
  if (type === "scatter" && !rows.some((r) => typeof r[x] === "number")) throw new InputError("scatter의 x는 숫자 열이어야 합니다.");
  const series = names.map((name) => {
    const mine = rows.filter((r) => g < 0 || String(r[g]) === name);
    if (type === "scatter") return { name, data: mine.filter((r) => typeof r[x] === "number" && typeof r[y] === "number").map((r) => [r[x], r[y]] as [number, number]) };
    const map = new Map(mine.map((r) => [String(r[x]), typeof r[y] === "number" ? r[y] : null]));
    return { name, data: categories.map((c) => map.get(c) ?? null) };
  });
  return {
    tool: "create_chart", title: a.title || "맞춤 차트", scope: [{ label: "방법", value: "Text-to-SQL" }, { label: "행 수", value: `${rows.length}${truncated ? "+" : ""}` }],
    panels: [{ id: "chart", label: "차트", stats: [], charts: [{ title: a.title || "맞춤 차트", chart: { kind: "custom", type, xLabel: a.x, yLabel: a.unit ? `${a.y} (${a.unit})` : a.y, categories, series } }], tables: [{ title: "조회 결과", columns, rows: rows.slice(0, 200) }] }],
    notes: [...(truncated ? ["결과가 1,000행을 넘어 앞부분만 썼습니다."] : [])],
  };
}
