import { z } from "zod";
import { FACTORS, METRICS, NUMERIC, TOOL_NAMES, type AnalysisTool } from "../analysis/catalog";
import { analyze, summarize } from "../analysis/run";
import { readKnowledge, searchKnowledge } from "../knowledge";

/** 도구 정의는 여기 한 곳에만 있다. 웹 에이전트와 MCP 서버가 같은 정의를 쓴다. */

const metric = z.string().optional().describe(`지표. ${Object.values(METRICS).map((m) => `${m.key}=${m.label}`).join(", ")}. 기본 precision_cv`);
const common = {
  metric,
  family: z.string().optional().describe("제품군 HOME, PRO, MINI. 생략하면 전체를 제품군별로 나눠 보여 준다"),
  product: z.string().optional().describe("특정 제품만 볼 때. HOME-1, HOME-2, PRO-1, PRO-2, MINI-1"),
  period: z.string().optional().describe('생산일 기간. "6M"(최근 6개월), "2026-01~2026-06", "2026-09-05~2026-12-18", "all". 최근은 데이터의 마지막 날 기준'),
  algorithm: z.string().optional().describe("ALG-1, ALG-2, ALG-3. 생략하면 제품별 적용 알고리즘"),
  filters: z.record(z.string(), z.union([z.string(), z.number(), z.array(z.string())])).optional().describe('요인으로 거르기. 예: {"dryer":"D2"}, {"dry_temp_c":"58~61"}'),
  include_pilot: z.boolean().optional().describe("시생산 lot 포함 여부. 기본 false"),
  round: z.enum(["latest", "first"]).optional().describe("시험 회차. 기본 latest(최종)"),
};
const groupKeys = Object.values(FACTORS).map((f) => `${f.key}(${f.label})`).join(", ");
const numberKeys = NUMERIC.map((f) => `${f.key}(${f.label})`).join(", ");

export const ANALYSIS: Record<AnalysisTool, { description: string; schema: z.ZodObject }> = {
  metric_trend: { description: "지표가 기간에 따라 어떻게 변했는지 본다. Mann-Kendall 추세 검정과 직전 구간 대비 변화를 함께 준다. '추이', '언제부터', '나빠지고 있나'에 쓴다. 기본 기간 12M.", schema: z.object({ ...common, bucket: z.enum(["month", "week", "quarter"]).optional().describe("묶는 단위. 기본 month") }) },
  compare_groups: { description: "한 요인의 그룹끼리 지표를 비교한다. ANOVA, Kruskal-Wallis, Tukey와 같은 기간 비교를 함께 준다. 'A와 B 중 무엇이 나은가', '효소 lot별 차이'에 쓴다. 숫자 요인은 사분위로 나눈다. factor가 algorithm이면 함께 시험한 lot만 비교한다.", schema: z.object({ factor: z.string().describe(`비교할 요인. ${groupKeys}`), ...common }) },
  screen_causes: { description: "원재료, 설비, 공정값 14개를 한 번에 훑어 지표를 가장 잘 설명하는 요인을 순위로 준다. '왜', '원인'을 물으면 먼저 쓴다. 나빠진 기간으로 period를 좁힌다.", schema: z.object(common) },
  correlate_factor: { description: "숫자 공정값 하나와 지표의 상관을 본다. Pearson, Spearman, 기울기를 준다.", schema: z.object({ factor: z.string().describe(`숫자 요인. ${numberKeys}`), ...common }) },
  control_chart: { description: "생산 순서대로 관리도를 그려 이상 신호(Nelson 규칙)와 공정능력(Cpk, Ppk)을 준다. '안정적인가', '이상 lot', '공정능력'에 쓴다.", schema: z.object(common) },
  list_lots: { description: "조건에 맞는 lot을 목록으로 준다. '기준을 벗어난 lot', '가장 나쁜 lot', '출하 보류된 lot'에 쓴다.", schema: z.object({ ...common, status: z.enum(["보류", "출하"]).optional().describe("실제 출하 판정. 보류된 lot을 찾을 때 쓴다"), only_failed: z.boolean().optional().describe("평균이 판정 기준을 벗어난 lot만. 출하 보류와는 다르다"), sort: z.enum(["worst", "best", "newest"]).optional(), limit: z.number().optional().describe("최대 100, 기본 20") }) },
  lot_detail: { description: "lot 하나의 시험 결과, 투입 원재료, 공정값이 평소와 얼마나 다른지 본다.", schema: z.object({ lot_no: z.string().describe("예: H1-2610-003") }) },
};
export { TOOL_NAMES };

export const runAnalysis = (tool: AnalysisTool, args: unknown) => summarize(analyze(tool, (args ?? {}) as object));

export const KNOWLEDGE = {
  search_knowledge: {
    description: "지식베이스에서 낱말로 문서를 찾는다. 용어, 기준, 표 구조, 변경 이력, 분석 순서가 들어 있다. 결과의 path를 read_knowledge로 읽는다.",
    schema: z.object({ query: z.string().describe("찾을 낱말 1~4개. 예: '정밀도 기준'") }),
    run: ({ query }: { query: string }) => { const hits = searchKnowledge(query); return hits.length ? { hits } : { hits, message: "찾은 문서가 없습니다. 다른 낱말로 찾거나 index 문서를 읽어 보세요." }; },
  },
  read_knowledge: {
    description: "지식베이스 문서 하나를 통째로 읽는다. 본문의 [[경로]]는 이어지는 문서다.",
    schema: z.object({ path: z.string().describe("예: policies/analysis-defaults") }),
    run: ({ path }: { path: string }) => { const d = readKnowledge(path); return { path: d.path, title: d.title, content: d.body, links: d.links }; },
  },
};
