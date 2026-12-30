import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { customChart } from "../analysis/chart";
import { summarize } from "../analysis/run";
import { TOOL_NAMES } from "../analysis/catalog";
import { runSql } from "../db";
import { ANALYSIS, KNOWLEDGE, runAnalysis } from "./definitions";

/** 오류를 예외로 던지지 않고 글로 돌려준다. 모델이 읽고 스스로 고친다. */
const safely = async <T,>(work: () => T | Promise<T>) => {
  try { return await work(); } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
};

const PREVIEW = 40;
export const tools: ToolSet = {
  search_knowledge: tool({ description: KNOWLEDGE.search_knowledge.description, inputSchema: KNOWLEDGE.search_knowledge.schema, execute: (a) => safely(() => KNOWLEDGE.search_knowledge.run(a)) }),
  read_knowledge: tool({ description: KNOWLEDGE.read_knowledge.description, inputSchema: KNOWLEDGE.read_knowledge.schema, execute: (a) => safely(() => KNOWLEDGE.read_knowledge.run(a)) }),
  ...Object.fromEntries(TOOL_NAMES.map((name) => [name, tool({ description: ANALYSIS[name].description, inputSchema: ANALYSIS[name].schema, execute: (a: unknown) => safely(() => runAnalysis(name, a)) })])),
  execute_sql: tool({
    description: `SQLite에 SELECT 하나를 실행한다. 읽기 전용이고 4초 제한이 있다. 결과는 ${PREVIEW}행까지 보인다. 분석 도구로 답할 수 없는 질문(생산량, 재시험률 등)에만 쓴다.`,
    inputSchema: z.object({ purpose: z.string().describe("무엇을 알아보는 쿼리인지 한 문장"), sql: z.string() }),
    execute: ({ sql }) => safely(async () => { const r = await runSql(sql); return { columns: r.columns, rows: r.rows.slice(0, PREVIEW), row_count: r.truncated ? "1000+" : r.rows.length, ...(r.rows.length > PREVIEW ? { omitted: `앞 ${PREVIEW}행만 보인다. 보이는 행만으로 전체를 단정하지 않는다.` } : {}) }; }),
  }),
  create_chart: tool({
    description: "SELECT 결과를 차트로 그려 리포트 화면에 띄운다. 분석 도구가 이미 차트를 만들어 주는 질문에는 쓰지 않는다.",
    inputSchema: z.object({ title: z.string(), sql: z.string(), type: z.enum(["line", "bar", "scatter"]), x: z.string().describe("가로축 열 이름"), y: z.string().describe("세로축 숫자 열 이름"), series: z.string().optional().describe("계열을 나눌 열 이름"), unit: z.string().optional().describe("세로축 단위") }),
    execute: (a) => safely(async () => summarize(await customChart(a))),
  }),
  ask_user: tool({
    description: "질문의 뜻이 여러 가지라 답이 크게 달라질 때 사용자에게 되묻는다. 부르면 차례가 끝난다.",
    inputSchema: z.object({ question: z.string(), options: z.array(z.object({ label: z.string().describe("짧은 선택지"), description: z.string().optional() })).min(2).max(4) }),
    execute: () => ({ asked: true }),
  }),
};
