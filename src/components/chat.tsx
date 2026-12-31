"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { BotMessageSquareIcon, HistoryIcon, PlayIcon, TriangleAlertIcon } from "lucide-react";
import { nanoid } from "nanoid";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Loader } from "@/components/ai-elements/loader";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from "@/components/ai-elements/prompt-input";
import { Suggestion } from "@/components/ai-elements/suggestion";
import { ArtifactPanel, type ActiveArtifact } from "@/components/artifact-panel";
import type { GraphData } from "@/components/graph";
import { MessageParts, reportArtifact } from "@/components/message-parts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { findChat, type Message, saveChat, setLeft, setRunning } from "@/lib/chats";
import { EXAMPLES } from "@/lib/examples";
import { isReport, isTool, nameOf, type ToolPart } from "@/lib/tool-parts";
import { cn } from "@/lib/utils";

export type Recording = { id: string; question: string; model: string; recordedAt: string; messages: Message[] };
type Session = { key: string; chat?: string; example?: string; initial: Message[]; send?: string };
const MAX_LENGTH = 800;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const transport = new DefaultChatTransport<Message>({
  api: "/api/chat",
  fetch: async (url, init) => { const r = await fetch(url, init); const n = r.headers.get("x-questions-left"); if (n !== null) setLeft(Number(n)); return r; },
});

/** 실패 응답의 본문이나 스트림의 오류 코드를 화면 문구로 바꾼다. */
function explain(error: Error): { title: string; text: string; examples: boolean } {
  try { const b = JSON.parse(error.message) as { code?: string; message?: string }; if (b.message) return { title: b.code === "visitor_limit" ? "질문 한도에 닿았습니다" : "질문을 보내지 못했습니다", text: b.message, examples: b.code === "visitor_limit" }; } catch { /* 스트림 오류는 JSON이 아니다 */ }
  if (error.message.includes("busy")) return { title: "지금 질문이 몰려 있습니다", text: "1분 뒤에 다시 물어봐 주세요. 그동안 실제로 실행해 저장해 둔 분석을 볼 수 있습니다.", examples: true };
  if (error.message.includes("quota")) return { title: "오늘 준비한 AI 사용량을 모두 썼습니다", text: "사용량은 매일 오전 9시에 다시 채워집니다. 그동안 실제로 실행해 저장해 둔 분석을 볼 수 있습니다.", examples: true };
  return { title: "답변을 만들다가 문제가 생겼습니다", text: "다시 시도해 주세요.", examples: false };
}

const HIDE = "acme-hide-basic-tools";
const onStorage = (l: () => void) => { window.addEventListener("acme-setting", l); return () => window.removeEventListener("acme-setting", l); };
function useHideTools() {
  const hide = useSyncExternalStore(onStorage, () => localStorage.getItem(HIDE) === "1", () => false);
  return [hide, (v: boolean) => { localStorage.setItem(HIDE, v ? "1" : "0"); window.dispatchEvent(new Event("acme-setting")); }] as const;
}

export function Chat({ graph, recorded }: { graph: GraphData; recorded: string[] }) {
  const path = usePathname();
  const [session, setSession] = useState<Session>({ key: "blank", initial: [] });
  const [input, setInput] = useState("");
  const [replay, setReplay] = useState<{ model: string; recordedAt: string; running: boolean } | null>(null);
  const [artifact, setArtifact] = useState<ActiveArtifact | null>(null);
  const [visible, setVisible] = useState(false);
  const [hideTools, setHideTools] = useHideTools();
  const at = useRef<string | null>(null);
  const run = useRef(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const seen = useRef(new Set<string>());
  const shown = useRef(false);

  const { messages, setMessages, sendMessage, status, stop, error, clearError } = useChat<Message>({ id: session.key, messages: session.initial, transport, throttle: 60 });
  const streaming = status === "submitted" || status === "streaming";
  const busy = streaming || Boolean(replay?.running);

  const open = useCallback((a: ActiveArtifact) => { clearTimeout(closing.current); setArtifact(a); requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true))); }, []);
  const close = useCallback(() => { setVisible(false); clearTimeout(closing.current); closing.current = setTimeout(() => setArtifact(null), 300); }, []);

  const begin = useCallback((next: Session) => { run.current++; seen.current.clear(); clearTimeout(closing.current); setVisible(false); setArtifact(null); setReplay(null); setSession(next); }, []);

  const halt = useRef(stop);
  useEffect(() => { halt.current = stop; }, [stop]);

  // 주소가 바뀌면 그 대화로 옮긴다. 새 대화를 시작하며 직접 바꾼 주소는 at에 먼저 적어 두어 건너뛴다.
  useEffect(() => {
    if (at.current === path) return;
    at.current = path;
    void halt.current();
    const [section, id] = path.split("/").filter(Boolean);
    if (section === "example") begin({ key: `example-${id}-${nanoid(6)}`, example: id, initial: [] });
    else if (section === "chat" && findChat(id)) begin({ key: `${id}-${nanoid(6)}`, chat: id, initial: findChat(id)!.messages });
    else {
      if (section === "chat") { at.current = "/"; window.history.replaceState(null, "", "/"); }
      begin({ key: `blank-${nanoid(6)}`, initial: [] });
      const q = new URLSearchParams(window.location.search).get("q");
      if (q) { setInput(q.slice(0, MAX_LENGTH)); window.history.replaceState(null, "", "/"); box.current?.focus(); }
    }
  }, [path, begin]);
  useEffect(() => () => { run.current++; at.current = null; void halt.current(); setRunning(null); }, []);

  /** 저장된 실제 실행을 단계별로 다시 보여 준다. */
  const play = useCallback(async (id: string) => {
    const token = ++run.current;
    const response = await fetch(`/examples/${id}.json`);
    if (!response.ok || token !== run.current) return;
    const rec = (await response.json()) as Recording;
    if (token !== run.current) return;
    const info = { model: rec.model, recordedAt: rec.recordedAt };
    setReplay({ ...info, running: true });
    const fast = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const done: Message[] = [];
    for (const m of rec.messages) {
      if (m.role === "user") { done.push(m); setMessages([...done]); await sleep(fast ? 0 : 500); if (token !== run.current) return; continue; }
      const parts: Message["parts"] = [];
      const show = (last?: unknown) => setMessages([...done, { ...m, metadata: undefined, parts: last ? [...parts, last as Message["parts"][number]] : [...parts] }]);
      for (const p of m.parts) {
        if (p.type === "text" && !fast) {
          for (let n = 9; n < p.text.length; n += 9) { show({ ...p, text: p.text.slice(0, n) }); await sleep(24); if (token !== run.current) return; }
        } else if (p.type === "reasoning" && !fast) {
          show(p); await sleep(700); if (token !== run.current) return;
        } else if (isTool(p) && !fast) {
          const { output: _, ...pending } = p as unknown as ToolPart;
          show({ ...pending, state: "input-available" });
          await sleep(nameOf(p as unknown as ToolPart).includes("knowledge") ? 450 : 1000);
          if (token !== run.current) return;
        }
        parts.push(p); show();
      }
      done.push(m); setMessages([...done]);
    }
    setReplay({ ...info, running: false });
    // 마지막에 연 리포트가 결론의 근거가 아닐 수 있어, 근거가 되는 리포트로 바꿔 둔다. 직접 닫았으면 그대로 둔다.
    const focus = EXAMPLES.find((e) => e.id === id)?.focus;
    if (focus === undefined || !shown.current) return;
    const report = rec.messages.flatMap((m) => m.parts as unknown as ToolPart[]).filter((p) => isTool(p) && isReport(p))[focus];
    if (report) open(reportArtifact(report));
  }, [setMessages, open]);

  // 새로 연 대화에서 할 일: 저장된 실행이면 재생하고, 방금 물은 질문이 있으면 보낸다.
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (started.current === session.key) return;
    started.current = session.key;
    if (session.example) void play(session.example);
    else if (session.send) void sendMessage({ text: session.send });
  }, [session, play, sendMessage]);

  useEffect(() => { if (session.chat && messages.length) saveChat(session.chat, messages); }, [session.chat, messages.length, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setRunning(streaming && session.chat ? session.chat : null); }, [streaming, session.chat]);

  useEffect(() => { shown.current = visible; }, [visible]);

  // 실행 중에 새로 생긴 리포트는 바로 연다. 좁은 화면에서는 대화를 덮으므로 카드로만 보여 준다.
  useEffect(() => {
    let latest: ToolPart | undefined;
    for (const p of messages.flatMap((m) => m.parts as unknown as ToolPart[])) if (isTool(p) && isReport(p) && !seen.current.has(p.toolCallId)) { seen.current.add(p.toolCallId); latest = p; }
    if (latest && busy && window.matchMedia("(min-width: 1024px)").matches) open(reportArtifact(latest));
  }, [messages, busy, open]);

  const ask = (value: string) => {
    const text = value.trim().slice(0, MAX_LENGTH);
    if (!text || busy) return;
    setInput("");
    if (session.chat) { clearError(); void sendMessage({ text }); return; }
    const id = nanoid(10);
    saveChat(id, [], (EXAMPLES.find((e) => e.id === session.example)?.question ?? text).slice(0, 50));
    at.current = `/chat/${id}`;
    window.history.pushState(null, "", at.current);
    begin({ key: `${id}-${nanoid(6)}`, chat: id, initial: session.example ? messages : [], send: text });
  };
  const halted = () => { run.current++; void stop(); setReplay((r) => (r ? { ...r, running: false } : r)); };

  const problem = error ? explain(error) : null;
  const empty = messages.length === 0 && !busy && !session.example && !session.send;
  const examples = EXAMPLES.filter((e) => recorded.includes(e.id));
  return (
    <main className="relative flex size-full overflow-hidden">
      <div className={cn("relative flex min-w-0 flex-col overflow-hidden px-3 py-2 transition-all duration-300 sm:px-6", artifact ? "w-full lg:w-1/2" : "mx-auto w-full max-w-4xl")}>
        <Conversation aria-label="대화">
          <ConversationContent className={cn("gap-4 max-sm:px-1", empty && "min-h-full")}>
            {empty ? (
              <ConversationEmptyState className="h-auto flex-1 px-0 py-4 sm:p-8" icon={<BotMessageSquareIcon className="size-12" />} title="무엇을 분석할까요?" description="가상 기업 acme의 바이오센서 생산 lot 753개를 분석합니다. 구체적으로 물을수록 정확한 결과를 얻을 수 있습니다.">
                <div className="flex w-full max-w-2xl flex-col gap-2">
                  {EXAMPLES.map((e) => (
                    <div key={e.id} className="flex items-center gap-2">
                      <Suggestion suggestion={e.question} onClick={ask} className="min-w-0 flex-1" />
                      {recorded.includes(e.id) && <Button asChild variant="ghost" size="sm" className="text-muted-foreground"><Link href={`/example/${e.id}`} aria-label={`저장된 실행 보기: ${e.question}`}><PlayIcon />저장본</Link></Button>}
                    </div>
                  ))}
                  <p className="pt-1 text-xs text-muted-foreground">질문을 누르면 AI가 지금 분석합니다. 저장본은 실제로 실행했던 기록을 바로 보여 줍니다.</p>
                </div>
              </ConversationEmptyState>
            ) : (
              <>
                {replay && <Alert><HistoryIcon /><AlertTitle>저장된 실행 기록입니다</AlertTitle><AlertDescription>{replay.recordedAt.slice(0, 10)}에 {replay.model.split("/").at(-1)} 모델로 실제 실행한 결과를 그대로 다시 보여 줍니다. 이어서 질문하면 새 대화로 저장됩니다.</AlertDescription></Alert>}
                {messages.map((m, i) => {
                  const next = messages[i + 1];
                  return <MessageParts key={`${m.id}-${i}`} message={m} live={busy && i === messages.length - 1} answer={next?.role === "user" ? next.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n") : undefined} disabled={busy} showTools={!hideTools} activeId={visible ? artifact?.id : undefined} open={open} onSubmit={ask} />;
                })}
              </>
            )}
            {busy && <div role="status"><Loader /><span className="sr-only">분석하는 중</span></div>}
            {problem && (
              <Alert variant="destructive" className="bg-destructive/10">
                <TriangleAlertIcon /><AlertTitle>{problem.title}</AlertTitle>
                <AlertDescription>
                  <p>{problem.text}</p>
                  {problem.examples && <ul className="mt-2 flex flex-col gap-1.5">{examples.map((e) => <li key={e.id}><Link href={`/example/${e.id}`} className="flex items-center gap-2 font-medium text-foreground underline-offset-4 hover:underline"><PlayIcon className="size-3.5 shrink-0" aria-hidden />{e.question}</Link></li>)}</ul>}
                </AlertDescription>
              </Alert>
            )}
          </ConversationContent>
          <ConversationScrollButton aria-label="맨 아래로" />
        </Conversation>
        <PromptInput onSubmit={({ text }) => ask(text)} className="mt-4">
          <PromptInputBody>
            <PromptInputTextarea ref={box} aria-label="질문" value={input} maxLength={MAX_LENGTH} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && busy) e.preventDefault(); }} placeholder={messages.length ? "이어서 물어보세요" : "acme 품질 데이터에 대해 물어보세요"} className="max-sm:text-base" />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              <div className="flex items-center gap-2 px-1">
                <Switch id="hide-basic-tools" size="sm" checked={hideTools} onCheckedChange={setHideTools} />
                <Label htmlFor="hide-basic-tools" className="text-xs text-muted-foreground">기본 도구 호출 숨기기</Label>
              </div>
            </PromptInputTools>
            <PromptInputSubmit disabled={!busy && !input.trim()} status={busy ? "streaming" : "ready"} onStop={halted} />
          </PromptInputFooter>
        </PromptInput>
        <p className="mt-2 text-center text-xs text-muted-foreground">AI는 실수할 수 있습니다. 회사와 데이터는 모두 가상입니다.</p>
      </div>
      <ArtifactPanel artifact={artifact} visible={visible} graph={graph} onClose={close} />
    </main>
  );
}
