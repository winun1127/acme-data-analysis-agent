"use client";
import { useEffect, useRef, useState } from "react";
import { Streamdown } from "streamdown";
import type { Doc } from "@/lib/knowledge";
import { GraphKey, KnowledgeGraph, type GraphData } from "./graph";

export function KnowledgeView({ docs, graph }: { docs: Doc[]; graph: GraphData }) {
  const [id, setId] = useState("index");
  const reader = useRef<HTMLElement>(null);
  const doc = docs.find((d) => d.path === id) ?? docs[0];
  const titles = new Map(docs.map((d) => [d.path, d.title]));
  useEffect(() => { const read = () => { const h = decodeURIComponent(window.location.hash.slice(1)); if (docs.some((d) => d.path === h)) setId(h); }; read(); window.addEventListener("hashchange", read); return () => window.removeEventListener("hashchange", read); }, [docs]);
  const open = (next: string) => { window.history.replaceState(null, "", `#${next}`); setId(next); reader.current?.scrollTo({ top: 0 }); if (window.innerWidth < 1024) reader.current?.scrollIntoView({ behavior: "smooth" }); };
  const body = doc.body.replace(/\[\[([^\]]+)\]\]/g, (_, p: string) => `[${titles.get(p) ?? p}](#${p})`);
  const incoming = docs.filter((d) => d.links.includes(doc.path));
  return (
    <main id="main" className="flex flex-1 flex-col lg:grid lg:h-[calc(100dvh-3.5rem)] lg:grid-cols-[1.15fr_1fr]">
      <section aria-label="지식 그래프" className="flex min-h-[520px] flex-col px-4 py-5 sm:px-6 lg:min-h-0">
        <h1 className="text-[22px] font-bold tracking-tight">지식베이스</h1>
        <p className="mt-1.5 max-w-[62ch] text-[14.5px] leading-relaxed text-sub">Agent가 질문을 풀 때 찾아 읽는 문서 {docs.length}개와 그 연결입니다. 점을 누르면 원문을 볼 수 있습니다.</p>
        <div className="min-h-0 flex-1"><KnowledgeGraph data={graph} active={doc.path} onSelect={open} /></div>
        <GraphKey data={graph} />
      </section>
      <section ref={reader} aria-label="문서" className="scroll-mt-14 overflow-y-auto border-line bg-card px-5 py-6 max-lg:border-t sm:px-8 lg:border-l">
        <label className="flex items-center gap-2 text-[13px] text-sub"><span className="shrink-0">문서</span><select value={doc.path} onChange={(e) => open(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-line bg-card px-3 py-2 text-[14px] font-medium text-ink">{docs.map((d) => <option key={d.path} value={d.path}>{d.kind} / {d.title}</option>)}</select></label>
        <div className="prose-acme mt-6" onClick={(e) => { const a = (e.target as HTMLElement).closest("a"); const h = a?.getAttribute("href"); if (h?.startsWith("#")) { e.preventDefault(); open(decodeURIComponent(h.slice(1))); } }}>
          <Streamdown mode="static" controls={false} linkSafety={{ enabled: false }}>{body}</Streamdown>
        </div>
        {incoming.length > 0 && <div className="mt-8 border-t border-line pt-4 text-[14px]"><h2 className="font-semibold text-sub">이 문서를 가리키는 문서</h2><ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">{incoming.map((d) => <li key={d.path}><button onClick={() => open(d.path)} className="font-medium text-brand underline-offset-4 hover:underline">{d.title}</button></li>)}</ul></div>}
      </section>
    </main>
  );
}
