import type { ToolUIPart } from "ai";
import { TOOL_LABELS } from "@/lib/analysis/catalog";

export type ToolPart = { type: `tool-${string}`; toolCallId: string; state: ToolUIPart["state"]; input?: Record<string, unknown>; output?: unknown; errorText?: string };
export const isTool = (p: { type: string }): boolean => p.type.startsWith("tool-");
export const nameOf = (p: ToolPart) => p.type.slice(5);
export const errorOf = (p: ToolPart) => p.errorText ?? (p.output as { error?: string } | undefined)?.error;
export const isReport = (p: ToolPart) => nameOf(p) in TOOL_LABELS && p.state === "output-available" && !errorOf(p);
export const reportUrl = (p: ToolPart) => `tool=${nameOf(p)}&args=${encodeURIComponent(JSON.stringify(p.input ?? {}))}`;
export const reportTitle = (p: ToolPart) => String((p.output as { title?: string } | undefined)?.title ?? "분석 리포트");
/** 문서를 찾고 읽거나 SQL로 확인하는 기본 도구. 화면에서 숨길 수 있다. */
export const BASIC_TOOLS = new Set(["search_knowledge", "read_knowledge", "execute_sql"]);

/** 도구 호출 하나를 사람이 읽을 제목으로 바꾼다. */
export function toolTitle(p: ToolPart): string {
  const input = p.input ?? {};
  const output = p.output as { title?: string } | undefined;
  switch (nameOf(p)) {
    case "search_knowledge": return `지식베이스 검색: ${String(input.query ?? "")}`;
    case "read_knowledge": return `문서 읽기: ${String(output?.title ?? input.path ?? "")}`;
    case "execute_sql": return `SQL 조회: ${String(input.purpose ?? "")}`;
    default: return TOOL_LABELS[nameOf(p) as keyof typeof TOOL_LABELS] ?? nameOf(p);
  }
}

/** 이 답변에서 읽은 문서와 검색에 걸린 문서 */
export function knowledgeUsed(parts: ToolPart[]) {
  const done = parts.filter((p) => p.state === "output-available" && !errorOf(p));
  return {
    read: [...new Set(done.filter((p) => nameOf(p) === "read_knowledge").map((p) => String((p.output as { path?: string }).path ?? p.input?.path ?? "")))].filter(Boolean),
    found: done.filter((p) => nameOf(p) === "search_knowledge").flatMap((p) => ((p.output as { hits?: { path: string }[] }).hits ?? []).map((h) => h.path)),
  };
}
