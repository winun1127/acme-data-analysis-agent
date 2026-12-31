"use client";
import { useEffect, useRef, useState } from "react";
import { Streamdown } from "streamdown";
import type { Doc } from "@/lib/knowledge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GraphKey, KnowledgeGraph, type GraphData } from "./graph";

export function KnowledgeView({ docs, graph }: { docs: Doc[]; graph: GraphData }) {
  const [id, setId] = useState("index");
  const reader = useRef<HTMLElement>(null);
  const doc = docs.find((d) => d.path === id) ?? docs[0];
  const titles = new Map(docs.map((d) => [d.path, d.title]));
  useEffect(() => { const read = () => { const h = decodeURIComponent(window.location.hash.slice(1)); if (docs.some((d) => d.path === h)) setId(h); }; read(); window.addEventListener("hashchange", read); return () => window.removeEventListener("hashchange", read); }, [docs]);
  const open = (next: string) => { window.history.replaceState(null, "", `#${next}`); setId(next); reader.current?.scrollTo({ top: 0 }); if (window.innerWidth < 1280) reader.current?.scrollIntoView({ behavior: "smooth" }); };
  const body = doc.body.replace(/\[\[([^\]]+)\]\]/g, (_, p: string) => `[${titles.get(p) ?? p}](#${p})`);
  const incoming = docs.filter((d) => d.links.includes(doc.path));
  return (
    <main className="flex flex-col xl:grid xl:h-full xl:grid-cols-[1.15fr_1fr]">
      <section aria-label="지식 그래프" className="flex min-h-[520px] flex-col px-4 py-5 sm:px-6 xl:min-h-0">
        <h1 className="text-xl font-semibold">지식베이스</h1>
        <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-muted-foreground">Agent가 질문을 풀 때 찾아 읽는 문서 {docs.length}개와 그 연결입니다. 점을 누르면 원문을 볼 수 있습니다.</p>
        <div className="min-h-0 flex-1"><KnowledgeGraph data={graph} active={doc.path} onSelect={open} /></div>
        <GraphKey data={graph} />
      </section>
      <section ref={reader} aria-label="문서" className="overflow-y-auto border-border px-5 py-6 max-xl:border-t sm:px-8 xl:border-l">
        <Select value={doc.path} onValueChange={open}><SelectTrigger className="w-full" aria-label="문서 고르기"><SelectValue /></SelectTrigger><SelectContent>{docs.map((d) => <SelectItem key={d.path} value={d.path}>{d.kind} / {d.title}</SelectItem>)}</SelectContent></Select>
        <div className="prose-acme mt-6" onClick={(e) => { const a = (e.target as HTMLElement).closest("a"); const h = a?.getAttribute("href"); if (h?.startsWith("#")) { e.preventDefault(); open(decodeURIComponent(h.slice(1))); } }}>
          <Streamdown mode="static" controls={false} linkSafety={{ enabled: false }}>{body}</Streamdown>
        </div>
        {incoming.length > 0 && <div className="mt-8 border-t border-border pt-4 text-[14px]"><h2 className="font-semibold text-muted-foreground">이 문서를 가리키는 문서</h2><ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">{incoming.map((d) => <li key={d.path}><button onClick={() => open(d.path)} className="font-medium text-primary underline-offset-4 hover:underline">{d.title}</button></li>)}</ul></div>}
      </section>
    </main>
  );
}
