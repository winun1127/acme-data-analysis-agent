"use client";
import clsx from "clsx";
import { BookOpen, ChartColumn, ChevronRight, Database, Loader2, Search, TriangleAlert } from "lucide-react";
import { TOOL_LABELS } from "@/lib/analysis/catalog";

export type ToolPart = { type: `tool-${string}`; toolCallId: string; state: string; input?: Record<string, unknown>; output?: unknown; errorText?: string };
export const isTool = (p: { type: string }): p is ToolPart => p.type.startsWith("tool-");
export const nameOf = (p: ToolPart) => p.type.slice(5);
export const isReport = (p: ToolPart) => nameOf(p) in TOOL_LABELS && p.state === "output-available" && !failed(p);
export const failed = (p: ToolPart) => p.state === "output-error" || Boolean((p.output as { error?: string } | undefined)?.error);

function describe(p: ToolPart): { icon: typeof Search; title: string; detail?: string } {
  const a = p.input ?? {};
  const out = p.output as Record<string, unknown> | undefined;
  switch (nameOf(p)) {
    case "search_knowledge": { const hits = out?.hits as { title: string }[] | undefined; return { icon: Search, title: `지식베이스에서 "${String(a.query ?? "")}" 찾기`, detail: hits?.length ? hits.map((h) => h.title).join(", ") : undefined }; }
    case "read_knowledge": return { icon: BookOpen, title: `문서 읽기: ${String(out?.title ?? a.path ?? "")}` };
    case "execute_sql": return { icon: Database, title: `SQL 조회: ${String(a.purpose ?? "")}`, detail: out?.row_count !== undefined ? `${String(out.row_count)}행` : undefined };
    default: return { icon: ChartColumn, title: `${TOOL_LABELS[nameOf(p) as keyof typeof TOOL_LABELS] ?? nameOf(p)}`, detail: out?.title ? String(out.title) : undefined };
  }
}

/** 에이전트가 거친 단계. 눌러 보면 도구에 넘긴 값과 돌려받은 값을 그대로 볼 수 있다. */
export function Steps({ parts, live }: { parts: ToolPart[]; live: boolean }) {
  return (
    <ol className="flex flex-col">
      {parts.map((p, i) => {
        const { icon: Icon, title, detail } = describe(p);
        const running = live && !["output-available", "output-error"].includes(p.state);
        const bad = failed(p);
        const sql = typeof p.input?.sql === "string" ? p.input.sql : null;
        return (
          <li key={p.toolCallId} className="rise relative flex gap-3">
            {i < parts.length - 1 && <span className="absolute bottom-0 left-[11px] top-7 w-px bg-line" aria-hidden />}
            <span className={clsx("mt-1.5 grid size-[23px] shrink-0 place-items-center rounded-full", bad ? "bg-warn-tint text-warn" : "bg-tint text-brand")}>{running ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : bad ? <TriangleAlert className="size-3.5" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}</span>
            <details className="group min-w-0 flex-1 py-1.5">
              <summary className="flex list-none items-start gap-1 text-[14px] leading-snug [&::-webkit-details-marker]:hidden">
                <span className="min-w-0"><span className="font-medium">{title}</span>{running && <span className="sr-only"> 실행 중</span>}{bad && <span className="ml-1.5 text-warn">오류를 읽고 다시 시도</span>}{detail && <span className="mt-0.5 block truncate text-[13px] text-faint">{detail}</span>}</span>
                <ChevronRight className="mt-0.5 size-4 shrink-0 text-faint transition-transform group-open:rotate-90" aria-hidden />
              </summary>
              <div className="mt-2 space-y-2 text-[12.5px]">
                <pre tabIndex={0} aria-label="도구 입력" className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-[#10211e] p-3 font-mono leading-relaxed text-[#dcebe6]">{sql ?? JSON.stringify(p.input ?? {}, null, 2)}</pre>
                {p.output !== undefined && <pre tabIndex={0} aria-label="도구 결과" className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-card p-3 font-mono leading-relaxed text-sub">{typeof (p.output as { content?: string }).content === "string" ? (p.output as { content: string }).content : JSON.stringify(p.output, null, 2).slice(0, 6000)}</pre>}
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
