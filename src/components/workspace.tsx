"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import clsx from "clsx";
import { ArrowUp, ChartColumn, ExternalLink, Network, Play, RotateCcw, Square } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Streamdown } from "streamdown";
import type { Report } from "@/lib/analysis/types";
import { EXAMPLES } from "@/lib/examples";
import { GraphKey, KnowledgeGraph, type GraphData } from "./graph";
import { ReportView } from "./report-view";
import { isReport, isTool, nameOf, Steps, type ToolPart } from "./steps";

type Meta = { model?: string; seconds?: number; tokens?: number };
type Message = UIMessage<Meta>;
export type Recording = { id: string; question: string; model: string; recordedAt: string; messages: Message[] };
const STORE = "acme-chat-v1";
const toolsOf = (m: Message) => m.parts.filter((p) => isTool(p as { type: string })) as unknown as ToolPart[];
const reportUrl = (p: ToolPart) => `tool=${nameOf(p)}&args=${encodeURIComponent(JSON.stringify(p.input ?? {}))}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 실패 응답의 본문이나 스트림의 오류 코드를 화면 문구로 바꾼다. */
function explain(error: Error): { text: string; quota: boolean } {
  try { const b = JSON.parse(error.message) as { code?: string; message?: string }; if (b.message) return { text: b.message, quota: b.code === "visitor_limit" }; } catch { /* 스트림 오류는 JSON이 아니다 */ }
  if (error.message.includes("busy")) return { text: "지금 질문이 몰려 AI가 잠시 쉬고 있습니다. 1분 뒤에 다시 물어봐 주세요. 그동안 실제로 실행해 저장해 둔 분석을 볼 수 있습니다.", quota: true };
  if (error.message.includes("quota")) return { text: "오늘 준비한 AI 사용량을 모두 썼습니다. 사용량은 매일 오전 9시에 다시 채워집니다. 그동안 실제로 실행해 저장해 둔 분석을 볼 수 있습니다.", quota: true };
  return { text: "답변을 만들다가 문제가 생겼습니다. 다시 시도해 주세요.", quota: false };
}

export function Workspace({ graph, recorded }: { graph: GraphData; recorded: string[] }) {
  const [input, setInput] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [tab, setTab] = useState<"report" | "graph">("graph");
  const [picked, setPicked] = useState<string | null>(null);
  const [mobile, setMobile] = useState<"chat" | "panel">("chat");
  const [replay, setReplay] = useState<{ id: string; model: string; recordedAt: string; running: boolean } | null>(null);
  const run = useRef(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const transport = useMemo(() => new DefaultChatTransport<Message>({
    api: "/api/chat",
    fetch: async (url, init) => { const r = await fetch(url, init); const n = r.headers.get("x-questions-left"); if (n !== null) setLeft(Number(n)); return r; },
  }), []);
  const { messages, setMessages, sendMessage, status, stop, error, clearError } = useChat<Message>({ transport, throttle: 60 });
  const busy = status === "submitted" || status === "streaming" || Boolean(replay?.running);

  // 새로 고쳐도 대화가 남도록 브라우저에만 저장한다. 서버에는 저장하지 않는다.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) { setInput(q.slice(0, 800)); window.history.replaceState(null, "", "/"); box.current?.focus(); return; }
    try { const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as { messages: Message[]; replay: typeof replay } | null; if (saved?.messages.length) { setMessages(saved.messages); setReplay(saved.replay); } } catch { /* 저장값이 깨졌으면 새로 시작한다 */ }
  }, [setMessages]);
  useEffect(() => {
    if (busy) return;
    try { if (messages.length) localStorage.setItem(STORE, JSON.stringify({ messages, replay })); } catch { /* 저장 공간이 없으면 넘어간다 */ }
  }, [messages, busy, replay]);

  const allTools = useMemo(() => messages.filter((m) => m.role === "assistant").flatMap(toolsOf), [messages]);
  const reports = useMemo(() => allTools.filter(isReport), [allTools]);
  const current = reports.find((r) => r.toolCallId === picked) ?? reports.at(-1);
  // 그래프에는 마지막 질문에서 읽은 문서만 켠다.
  const latest = useMemo(() => { const m = messages.at(-1); return m?.role === "assistant" ? toolsOf(m) : []; }, [messages]);
  const shown = latest.length ? latest : messages.at(-1)?.role === "user" ? [] : allTools;
  const read = useMemo(() => [...new Set(shown.filter((p) => nameOf(p) === "read_knowledge").map((p) => String((p.output as { path?: string } | undefined)?.path ?? p.input?.path ?? "")))].filter(Boolean), [shown]);
  const found = useMemo(() => shown.filter((p) => nameOf(p) === "search_knowledge").flatMap((p) => ((p.output as { hits?: { path: string }[] } | undefined)?.hits ?? []).map((h) => h.path)), [shown]);

  const reportCount = reports.length;
  useEffect(() => { if (reportCount) { setTab("report"); setPicked(null); } }, [reportCount]);
  useEffect(() => { if (busy && !latest.some(isReport)) setTab("graph"); }, [busy, latest]);
  useEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [messages, status, error]);

  const ask = useCallback((text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    run.current++;
    clearError(); setReplay(null); setInput(""); stick.current = true; setMobile("chat");
    if (replay) setMessages([]);
    void sendMessage({ text: question });
  }, [busy, clearError, sendMessage, replay, setMessages]);

  const reset = () => { run.current++; void stop(); clearError(); setMessages([]); setReplay(null); setPicked(null); setTab("graph"); setMobile("chat"); localStorage.removeItem(STORE); box.current?.focus(); };

  /** 저장된 실제 실행을 단계별로 다시 보여 준다. */
  const play = async (id: string) => {
    const token = ++run.current;
    void stop(); clearError(); stick.current = true; setMobile("chat"); setPicked(null);
    const response = await fetch(`/examples/${id}.json`);
    if (!response.ok || token !== run.current) return;
    const rec = (await response.json()) as Recording;
    const info = { id, model: rec.model, recordedAt: rec.recordedAt };
    setReplay({ ...info, running: true });
    const fast = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const done: Message[] = [];
    for (const m of rec.messages) {
      if (m.role === "user") { done.push(m); setMessages([...done]); await sleep(fast ? 0 : 500); if (token !== run.current) return; continue; }
      const parts: Message["parts"] = [];
      for (const p of m.parts) {
        if (p.type === "text") {
          for (let n = 0; n < p.text.length && !fast; n += 9) { setMessages([...done, { ...m, metadata: undefined, parts: [...parts, { ...p, text: p.text.slice(0, n) }] }]); await sleep(24); if (token !== run.current) return; }
        } else if (isTool(p as { type: string }) && !fast) {
          const { output: _, ...pending } = p as unknown as ToolPart;
          setMessages([...done, { ...m, metadata: undefined, parts: [...parts, { ...pending, state: "input-available" } as never] }]);
          await sleep(nameOf(p as unknown as ToolPart).includes("knowledge") ? 550 : 1100);
          if (token !== run.current) return;
        }
        parts.push(p);
        setMessages([...done, { ...m, metadata: undefined, parts: [...parts] }]);
      }
      done.push(m); setMessages([...done]);
    }
    setReplay({ ...info, running: false });
  };

  const empty = messages.length === 0;
  const problem = error ? explain(error) : null;
  const lastAssistant = messages.at(-1)?.role === "assistant" ? messages.at(-1) : undefined;
  const waiting = busy && (!lastAssistant || !toolsOf(lastAssistant).some((p) => !p.state.startsWith("output"))) && !(lastAssistant?.parts.at(-1)?.type === "text");

  return (
    <main id="main" className="flex min-h-0 flex-1 flex-col lg:grid lg:h-[calc(100dvh-3.5rem)] lg:grid-cols-[minmax(420px,1fr)_minmax(0,1.25fr)]">
      <div role="tablist" aria-label="화면 전환" className="sticky top-14 z-20 grid grid-cols-2 border-b border-line bg-card lg:hidden">
        {([["chat", "대화"], ["panel", reports.length ? `리포트 ${reports.length}` : "지식 그래프"]] as const).map(([k, label]) => <button key={k} role="tab" aria-selected={mobile === k} onClick={() => setMobile(k)} className={clsx("border-b-2 py-2.5 text-[14px] font-semibold", mobile === k ? "border-brand" : "border-transparent text-sub")}>{label}</button>)}
      </div>

      {/* 대화 */}
      <section aria-label="대화" className={clsx("min-h-0 flex-1 flex-col bg-card lg:flex lg:border-r lg:border-line", mobile === "chat" ? "flex" : "hidden")}>
        <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-[680px] flex-col gap-6 px-4 py-7 sm:px-7">
            {empty && <Intro onAsk={ask} onPlay={(id) => void play(id)} recorded={recorded} />}
            {replay && <p className="rounded-lg border border-line bg-paper px-3.5 py-2.5 text-[13.5px] leading-relaxed text-sub"><strong className="text-ink">저장된 실행 기록입니다.</strong> {replay.recordedAt.slice(0, 10)}에 {replay.model.split("/").at(-1)} 모델로 실제 실행한 결과를 그대로 다시 보여 줍니다.</p>}
            {messages.map((m, i) => m.role === "user"
              ? <div key={m.id} className="rise ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-brand-deep px-4 py-2.5 text-[15px] leading-relaxed text-white">{m.parts.map((p) => (p.type === "text" ? p.text : "")).join("")}</div>
              : <Answer key={m.id} message={m} live={busy && i === messages.length - 1} last={i === messages.length - 1} onAsk={ask} openReport={(id) => { setPicked(id); setTab("report"); setMobile("panel"); }} current={current?.toolCallId} />)}
            {waiting && <p role="status" className="breathe text-[14px] font-medium text-brand">{latest.length ? "결과를 읽고 다음 단계를 생각하는 중" : "질문을 이해하는 중"}</p>}
            {problem && (
              <div role="alert" className="rounded-xl bg-warn-tint px-4 py-3.5 text-[14.5px] leading-relaxed">
                <p className="font-medium text-warn">{problem.text}</p>
                {problem.quota && recorded.length > 0 && <ul className="mt-3 flex flex-col gap-1.5">{EXAMPLES.filter((e) => recorded.includes(e.id)).map((e) => <li key={e.id}><button onClick={() => void play(e.id)} className="flex items-center gap-2 text-left font-medium text-brand-deep underline-offset-4 hover:underline"><Play className="size-3.5 shrink-0 fill-current" aria-hidden />{e.question}</button></li>)}</ul>}
              </div>
            )}
          </div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="border-t border-line bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 max-lg:sticky max-lg:bottom-0 sm:px-7">
          <div className="mx-auto max-w-[626px]">
            <div className="flex items-end gap-2 rounded-2xl border border-[#87958f] bg-card py-1.5 pl-4 pr-1.5 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
              <label htmlFor="question" className="sr-only">질문</label>
              <textarea id="question" ref={box} value={input} maxLength={800} rows={1} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input); } }} placeholder={replay ? "직접 질문하면 새 대화로 시작합니다" : "acme 품질 데이터에 대해 물어보세요"} className="max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[16px] leading-6 outline-none [field-sizing:content] placeholder:text-faint" />
              {busy ? <button type="button" onClick={() => { run.current++; void stop(); setReplay((r) => (r ? { ...r, running: false } : r)); }} aria-label="멈추기" className="grid size-9 place-items-center rounded-xl bg-ink text-white"><Square className="size-3.5 fill-current" aria-hidden /></button>
                : <button type="submit" disabled={!input.trim()} aria-label="보내기" className="grid size-9 place-items-center rounded-xl bg-brand text-white disabled:bg-line disabled:text-faint"><ArrowUp className="size-5" aria-hidden /></button>}
            </div>
            <div className="mt-2 flex min-h-5 items-center justify-between gap-3 text-[12.5px] text-faint">
              <span>가상의 회사와 데이터입니다.{left !== null && ` 오늘 남은 질문 ${left}개`}</span>
              {!empty && <button type="button" onClick={reset} className="flex shrink-0 items-center gap-1 font-medium text-sub hover:text-ink"><RotateCcw className="size-3.5" aria-hidden />새 대화</button>}
            </div>
          </div>
        </form>
      </section>

      {/* 리포트와 지식 그래프 */}
      <section aria-label="리포트와 지식 그래프" className={clsx("min-h-0 flex-1 flex-col lg:flex", mobile === "panel" ? "flex" : "hidden")}>
        <div className="flex items-center gap-1 border-b border-line px-3 sm:px-5">
          <div role="tablist" aria-label="보기" className="flex">
            {([["report", "리포트", ChartColumn, reports.length], ["graph", "지식 그래프", Network, read.length]] as const).map(([k, label, Icon, n]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx("flex items-center gap-1.5 border-b-2 px-3 py-3 text-[14px] font-semibold", tab === k ? "border-brand text-ink" : "border-transparent text-sub hover:text-ink")}><Icon className="size-4" aria-hidden />{label}{n > 0 && <span className="nums rounded-full bg-tint px-1.5 text-[12px] text-brand-deep">{n}</span>}</button>
            ))}
          </div>
          {tab === "report" && current && <Link href={`/report?${reportUrl(current)}`} target="_blank" className="ml-auto flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-sub hover:text-ink"><ExternalLink className="size-4" aria-hidden /><span className="max-sm:sr-only">새 창에서 열기</span></Link>}
        </div>
        {tab === "report" ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {current ? (
              <div className="mx-auto max-w-[860px] px-4 py-6 sm:px-7">
                {reports.length > 1 && <label className="mb-5 flex items-center gap-2 text-[13px] text-sub"><span className="shrink-0">리포트 {reports.length}개 중</span><select value={current.toolCallId} onChange={(e) => setPicked(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-line bg-card px-3 py-2 text-[14px] font-medium text-ink">{reports.map((r, i) => <option key={r.toolCallId} value={r.toolCallId}>{i + 1}. {String((r.output as { title?: string }).title)}</option>)}</select></label>}
                <RemoteReport key={current.toolCallId} query={reportUrl(current)} />
              </div>
            ) : <p className="mx-auto max-w-sm px-6 pt-24 text-center text-[15px] leading-relaxed text-sub">Agent가 분석 도구를 쓰면 차트와 통계 결과가 여기에 나타납니다.</p>}
          </div>
        ) : (
          <div className="flex min-h-[560px] flex-1 flex-col px-3 pb-4 pt-4 sm:px-6 lg:min-h-0">
            <p className="text-[14px] leading-relaxed text-sub">{read.length ? <><strong className="text-ink">문서 {read.length}개를 읽었습니다.</strong> 색이 채워진 점이 Agent가 이번 질문에서 읽은 문서입니다.</> : busy ? "Agent가 필요한 문서를 찾고 있습니다." : "Agent는 데이터를 보기 전에 회사의 용어와 기준을 이 문서들에서 찾아 읽습니다. 질문하면 읽은 문서에 불이 들어옵니다."}</p>
            <div className="min-h-0 flex-1"><KnowledgeGraph data={graph} read={read} found={found} dimUnread={!empty} /></div>
            <GraphKey data={graph} />
          </div>
        )}
      </section>
    </main>
  );
}

function Intro({ onAsk, onPlay, recorded }: { onAsk: (q: string) => void; onPlay: (id: string) => void; recorded: string[] }) {
  return (
    <div className="flex flex-col gap-7 pb-2 pt-3 sm:pt-8">
      <div>
        <h1 className="text-[27px] font-bold leading-[1.35] tracking-tight sm:text-[31px]">품질 데이터에 물어보면<br />원인까지 찾아 드립니다</h1>
        <p className="mt-3.5 max-w-[54ch] text-[15.5px] leading-relaxed text-sub">바이오센서 제조사 acme의 생산 lot 753개를 분석하는 Agent입니다. 사내 문서에서 기준을 찾아 읽고, 통계 도구로 확인한 뒤, 근거가 되는 차트와 함께 답합니다.</p>
      </div>
      <section aria-labelledby="try">
        <h2 id="try" className="mb-1 text-[14px] font-semibold text-sub">이렇게 물어보세요</h2>
        <ul className="divide-y divide-line border-y border-line">
          {EXAMPLES.map((e) => (
            <li key={e.id} className="flex items-center gap-2">
              <button onClick={() => onAsk(e.question)} className="group flex min-w-0 flex-1 items-baseline gap-3 py-3 text-left">
                <span className="w-[84px] shrink-0 text-[12.5px] font-medium text-faint">{e.tag}</span>
                <span className="text-[15px] font-medium leading-snug group-hover:text-brand">{e.question}</span>
              </button>
              {recorded.includes(e.id) && <button onClick={() => onPlay(e.id)} aria-label={`저장된 실행 보기: ${e.question}`} className="flex shrink-0 items-center gap-1 rounded-full border border-line px-2.5 py-1.5 text-[12.5px] font-medium text-sub hover:border-brand hover:text-brand"><Play className="size-3 fill-current" aria-hidden />저장본</button>}
            </li>
          ))}
        </ul>
        {recorded.length > 0 && <p className="mt-2.5 text-[13px] text-faint">질문을 누르면 AI가 지금 분석합니다. 저장본은 실제로 실행했던 기록을 바로 보여 줍니다.</p>}
      </section>
    </div>
  );
}

function Answer({ message, live, last, onAsk, openReport, current }: { message: Message; live: boolean; last: boolean; onAsk: (q: string) => void; openReport: (id: string) => void; current?: string }) {
  const steps = toolsOf(message);
  const visible = steps.filter((p) => nameOf(p) !== "ask_user");
  const reports = steps.filter(isReport);
  const question = steps.find((p) => nameOf(p) === "ask_user" && p.state === "output-available");
  const finalStart = message.parts.map((p) => isTool(p as { type: string })).lastIndexOf(true);
  const texts = message.parts.map((p, i) => ({ p, i })).filter(({ p }) => p.type === "text" && p.text.trim());
  const text = texts.filter(({ i }) => i > finalStart || !live).filter(({ i }) => i > finalStart || !texts.some((t) => t.i > finalStart)).map(({ p }) => (p.type === "text" ? p.text : "")).join("\n\n");
  const meta = message.metadata;
  const q = question?.input as { question?: string; options?: { label: string; description?: string }[] } | undefined;
  return (
    <div className="flex flex-col gap-4">
      {visible.length > 0 && (live || !text
        ? <Steps parts={visible} live={live} />
        : <details className="group rounded-xl border border-line px-4 py-2.5"><summary className="text-[14px] font-medium text-sub">분석 과정 {visible.length}단계{meta?.seconds ? `, ${Math.round(meta.seconds)}초` : ""}</summary><div className="mt-2"><Steps parts={visible} live={false} /></div></details>)}
      {text && !question && <div className="prose-acme" aria-live={live ? "off" : undefined}><Streamdown mode={live ? "streaming" : "static"} controls={false} linkSafety={{ enabled: false }}>{text}</Streamdown></div>}
      {q?.question && (
        <div className="rise rounded-xl border border-line p-4">
          <p className="text-[15px] font-semibold leading-relaxed">{q.question}</p>
          <div className="mt-3 flex flex-col gap-2">{q.options?.map((o) => <button key={o.label} disabled={!last || live} onClick={() => onAsk(o.label)} className="rounded-lg border border-line px-3.5 py-2.5 text-left text-[14.5px] font-medium enabled:hover:border-brand enabled:hover:bg-tint disabled:text-faint">{o.label}{o.description && <span className="mt-0.5 block text-[13px] font-normal text-sub">{o.description}</span>}</button>)}</div>
          {last && <p className="mt-2.5 text-[13px] text-faint">아래 입력창에 직접 적어도 됩니다.</p>}
        </div>
      )}
      {!live && reports.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="만든 리포트">
          {reports.map((r) => <li key={r.toolCallId}><button onClick={() => openReport(r.toolCallId)} className={clsx("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] font-medium hover:bg-tint", current === r.toolCallId ? "bg-tint text-brand-deep" : "bg-paper text-sub")}><ChartColumn className="size-4 shrink-0 text-brand" aria-hidden />{String((r.output as { title?: string }).title)}</button></li>)}
        </ul>
      )}
    </div>
  );
}

const cache = new Map<string, Report>();
function RemoteReport({ query }: { query: string }) {
  const [report, setReport] = useState<Report | null>(cache.get(query) ?? null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (cache.has(query)) return;
    const control = new AbortController();
    fetch(`/api/report?${query}`, { signal: control.signal }).then(async (r) => { const b = (await r.json()) as Report & { message?: string }; if (!r.ok) throw new Error(b.message); cache.set(query, b); setReport(b); }).catch((e: Error) => { if (e.name !== "AbortError") setFailed(e.message); });
    return () => control.abort();
  }, [query]);
  if (failed) return <p role="alert" className="rounded-lg bg-bad-tint px-4 py-3 text-[14px] text-bad">리포트를 불러오지 못했습니다. {failed}</p>;
  if (!report) return <p role="status" className="breathe py-16 text-center text-[14px] text-sub">리포트를 그리는 중</p>;
  return <div className="rise"><ReportView report={report} /></div>;
}
