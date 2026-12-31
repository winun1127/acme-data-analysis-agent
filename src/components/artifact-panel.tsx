"use client";
import { ExternalLinkIcon, Loader2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { Artifact, ArtifactActions, ArtifactClose, ArtifactContent, ArtifactHeader, ArtifactTitle } from "@/components/ai-elements/artifact";
import { GraphKey, KnowledgeGraph, type GraphData } from "@/components/graph";
import { ReportView } from "@/components/report-view";
import { Button } from "@/components/ui/button";
import type { Report } from "@/lib/analysis/types";
import { cn } from "@/lib/utils";

export type ActiveArtifact = { id: string; title: string } & ({ type: "report"; query: string } | { type: "graph"; read: string[]; found: string[] });

/** 대화 옆에서 밀려 나오는 패널. 좁은 화면에서는 대화를 덮는다. */
export function ArtifactPanel({ artifact, visible, graph, onClose }: { artifact: ActiveArtifact | null; visible: boolean; graph: GraphData; onClose: () => void }) {
  useEffect(() => {
    if (!artifact) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [artifact, onClose]);
  if (!artifact) return null;
  return (
    <section aria-label={artifact.title} className={cn("shrink-0 overflow-hidden bg-background transition-transform duration-300 ease-in-out max-lg:absolute max-lg:inset-0 max-lg:z-20 lg:w-1/2", visible ? "translate-x-0" : "translate-x-full")}>
      <Artifact className="size-full rounded-none border-0 border-l shadow-none max-lg:border-l-0">
        <ArtifactHeader className="gap-3">
          <ArtifactTitle className="truncate">{artifact.title}</ArtifactTitle>
          <ArtifactActions>
            {artifact.type === "report" && <Button asChild variant="ghost" size="sm" className="size-8 p-0 text-muted-foreground"><a href={`/report?${artifact.query}`} target="_blank" rel="noreferrer" title="새 창에서 열기"><ExternalLinkIcon className="size-4" /><span className="sr-only">새 창에서 열기</span></a></Button>}
            <ArtifactClose onClick={onClose} />
          </ArtifactActions>
        </ArtifactHeader>
        <ArtifactContent key={artifact.id} className="p-4 sm:p-6">
          {artifact.type === "report" ? <RemoteReport query={artifact.query} /> : (
            <div className="flex h-full min-h-[480px] flex-col">
              <p className="text-sm leading-relaxed text-muted-foreground"><strong className="font-medium text-foreground">문서 {artifact.read.length}개를 읽었습니다.</strong> 색이 채워진 점이 이 답변을 만들 때 읽은 문서이고, 테두리만 있는 점은 검색에 걸린 문서입니다.</p>
              <div className="min-h-0 flex-1"><KnowledgeGraph data={graph} read={artifact.read} found={artifact.found} dimUnread /></div>
              <GraphKey data={graph} />
            </div>
          )}
        </ArtifactContent>
      </Artifact>
    </section>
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
  if (failed) return <p role="alert" className="text-sm text-destructive">리포트를 불러오지 못했습니다. {failed}</p>;
  if (!report) return <div role="status" className="flex size-full min-h-60 items-center justify-center"><Loader2Icon className="size-6 animate-spin text-muted-foreground" /><span className="sr-only">리포트를 그리는 중</span></div>;
  return <ReportView report={report} />;
}
