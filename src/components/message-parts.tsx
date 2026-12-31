"use client";
import { CopyCheckIcon, CopyIcon, NetworkIcon, ShapesIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { CodeBlock } from "@/components/ai-elements/code-block";
import { Message, MessageAction, MessageActions, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "@/components/ai-elements/reasoning";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import type { ActiveArtifact } from "@/components/artifact-panel";
import { AskUserCard, type AskUserInput } from "@/components/ask-user-card";
import { Button } from "@/components/ui/button";
import type { Message as ChatMessage } from "@/lib/chats";
import { BASIC_TOOLS, errorOf, isReport, isTool, knowledgeUsed, nameOf, reportTitle, reportUrl, type ToolPart, toolTitle } from "@/lib/tool-parts";

export const reportArtifact = (p: ToolPart): ActiveArtifact => ({ id: p.toolCallId, type: "report", title: reportTitle(p), query: reportUrl(p) });

function ArtifactCard({ artifact, active, open }: { artifact: ActiveArtifact; active: boolean; open: (a: ActiveArtifact) => void }) {
  const Icon = artifact.type === "graph" ? NetworkIcon : ShapesIcon;
  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-md border p-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <Icon className="size-4 shrink-0" />
        <div className="flex min-w-0 flex-col"><span className="text-sm font-medium">{artifact.title}</span><span className="text-xs text-muted-foreground">{artifact.type === "graph" ? "지식 그래프" : "분석 리포트"}</span></div>
      </div>
      <Button size="sm" variant={active ? "secondary" : "outline"} aria-label={`${artifact.title} 열기`} onClick={() => open(artifact)}>열기</Button>
    </div>
  );
}

function ToolCard({ part }: { part: ToolPart }) {
  const error = errorOf(part);
  const sql = typeof part.input?.sql === "string" ? part.input.sql : null;
  const { sql: _, ...rest } = part.input ?? {};
  // 지식베이스 원문은 JSON보다 글 그대로가 읽기 쉽다.
  const content = (part.output as { content?: unknown } | undefined)?.content;
  return (
    <Tool className="mb-0">
      <ToolHeader type={part.type} state={error ? "output-error" : part.state} title={toolTitle(part)} className="text-left" />
      <ToolContent>
        <ToolInput input={sql ? rest : (part.input ?? {})} />
        {sql && <CodeBlock code={sql} language="sql" />}
        {part.state.startsWith("output") && (typeof content === "string"
          ? <div className="max-h-80 overflow-auto rounded-md bg-muted/50 p-4 text-sm"><MessageResponse>{content}</MessageResponse></div>
          : <ToolOutput output={error ? undefined : part.output} errorText={error} className="[&>div]:max-h-80 [&>div]:overflow-auto [&>div>div:first-child:not(:last-child)]:p-3" />)}
      </ToolContent>
    </Tool>
  );
}

export function MessageParts({ message, live, answer, disabled, showTools, activeId, open, onSubmit }: { message: ChatMessage; live: boolean; answer?: string; disabled: boolean; showTools: boolean; activeId?: string; open: (a: ActiveArtifact) => void; onSubmit: (text: string) => void }) {
  const [copied, setCopied] = useState(false);
  const text = message.parts.flatMap((p) => (p.type === "text" && p.text.trim() ? [p.text.trim()] : [])).join("\n\n");
  const copy = () => { void navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const { read, found } = knowledgeUsed(message.parts.filter((p) => isTool(p)) as unknown as ToolPart[]);
  const graph: ActiveArtifact = { id: `${message.id}-graph`, type: "graph", title: `이 답변에서 읽은 문서 ${read.length}개`, read, found };
  const meta = message.metadata;
  return (
    <Message from={message.role} className="gap-4">
      {message.parts.map((part, i) => {
        const key = `${message.id}-${i}`;
        if (part.type === "reasoning") {
          if (!part.text.trim()) return null;
          return <Reasoning key={key} className="mb-0 w-full" isStreaming={live && i === message.parts.length - 1}><ReasoningTrigger /><ReasoningContent>{part.text}</ReasoningContent></Reasoning>;
        }
        if (part.type === "text") return part.text.trim() ? <MessageContent key={key}><MessageResponse>{part.text.trim()}</MessageResponse></MessageContent> : null;
        if (!isTool(part)) return null;
        const p = part as unknown as ToolPart;
        const name = nameOf(p);
        if (name === "ask_user") {
          if (p.state === "input-streaming") return <Shimmer key={key} className="text-sm">질문을 준비하는 중</Shimmer>;
          return errorOf(p) ? <ToolCard key={key} part={p} /> : <AskUserCard key={key} input={p.input as AskUserInput} answer={answer} disabled={disabled} onSubmit={onSubmit} />;
        }
        return (
          <Fragment key={key}>
            {(showTools || !BASIC_TOOLS.has(name)) && <ToolCard part={p} />}
            {isReport(p) && <ArtifactCard artifact={reportArtifact(p)} active={activeId === p.toolCallId} open={open} />}
          </Fragment>
        );
      })}
      {message.role === "assistant" && !live && read.length > 0 && <ArtifactCard artifact={graph} active={activeId === graph.id} open={open} />}
      {!live && text && (
        <MessageActions className={message.role === "user" ? "justify-end" : undefined}>
          <MessageAction onClick={copy} label="복사" tooltip="복사">{copied ? <CopyCheckIcon /> : <CopyIcon />}</MessageAction>
          {meta?.seconds !== undefined && <span className="nums text-xs text-muted-foreground">{Math.round(meta.seconds)}초{meta.model ? `, ${meta.model.split("/").at(-1)}` : ""}</span>}
        </MessageActions>
      )}
    </Message>
  );
}
