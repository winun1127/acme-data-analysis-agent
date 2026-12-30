import { TOOL_NAMES, type AnalysisTool } from "./analysis/catalog";
import { customChart, type ChartArgs } from "./analysis/chart";
import { analyze } from "./analysis/run";
import type { Report } from "./analysis/types";

/** 도구 이름과 인자만으로 리포트를 다시 만든다. 데이터가 바뀌지 않으므로 같은 인자는 늘 같은 리포트다. */
export async function buildReport(tool: string, args: unknown): Promise<Report> {
  if (tool === "create_chart") return customChart(args as ChartArgs);
  if ((TOOL_NAMES as readonly string[]).includes(tool)) return analyze(tool as AnalysisTool, args as object);
  throw new Error("모르는 도구입니다.");
}
