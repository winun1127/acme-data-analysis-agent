"use client";
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";
import { useMemo } from "react";

export type GraphData = { nodes: { id: string; title: string; kind: string }[]; edges: { source: string; target: string }[] };
const W = 720, H = 640;
const KIND: Record<string, string> = { 안내: "#07463f", 기준: "#00907f", 제품: "#f47230", 공정: "#257de0", 표: "#6a4ce2", 절차: "#ee7fac", 이력: "#f2a600", 용어: "#53625e" };

/** 읽은 문서가 켜지는 지식 그래프. 배치는 데이터에서 한 번만 계산하므로 늘 같은 모양이다. */
export function KnowledgeGraph({ data, read = [], found = [], active, onSelect, dimUnread }: { data: GraphData; read?: string[]; found?: string[]; active?: string; onSelect?: (id: string) => void; dimUnread?: boolean }) {
  const { nodes, edges } = useMemo(() => {
    const degree = new Map<string, number>();
    for (const e of data.edges) for (const k of [e.source, e.target]) degree.set(k, (degree.get(k) ?? 0) + 1);
    const nodes = data.nodes.map((n, i) => ({ ...n, r: 7 + Math.sqrt(degree.get(n.id) ?? 1) * 2.6, x: W / 2 + 200 * Math.cos(i * 2.4), y: H / 2 + 200 * Math.sin(i * 2.4) }));
    const links = data.edges.map((e) => ({ ...e }));
    forceSimulation(nodes)
      .force("link", forceLink<(typeof nodes)[number], (typeof links)[number]>(links).id((n) => n.id).distance(105).strength(0.32))
      .force("charge", forceManyBody().strength(-620)).force("center", forceCenter(W / 2, H / 2)).force("x", forceX(W / 2).strength(0.06)).force("y", forceY(H / 2).strength(0.09))
      .force("collide", forceCollide<(typeof nodes)[number]>((n) => n.r + 26)).stop().tick(400);
    for (const n of nodes) { n.x = Math.round(Math.max(64, Math.min(W - 64, n.x))); n.y = Math.round(Math.max(22, Math.min(H - 34, n.y))); }
    const at = new Map(nodes.map((n) => [n.id, n]));
    return { nodes, edges: data.edges.map((e) => ({ a: at.get(e.source)!, b: at.get(e.target)! })) };
  }, [data]);
  const lit = new Set(read);
  const seen = new Set(found);
  const last = read.at(-1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role={onSelect ? "group" : "img"} aria-label={read.length ? `지식 그래프. 읽은 문서: ${data.nodes.filter((n) => lit.has(n.id)).map((n) => n.title).join(", ")}` : "지식베이스 문서의 연결 그래프"}>
      {edges.map(({ a, b }) => {
        const on = lit.has(a.id) && lit.has(b.id) || active === a.id || active === b.id;
        return <line key={a.id + b.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? "#00907f" : "#cdd6d2"} strokeWidth={on ? 1.8 : 1} opacity={dimUnread && !on ? 0.55 : 1} style={{ transition: "stroke .5s" }} />;
      })}
      {nodes.map((n) => {
        const on = !dimUnread || lit.has(n.id);
        const color = KIND[n.kind] ?? "#53625e";
        const body = (
          <>
            {(n.id === last || n.id === active) && <circle cx={n.x} cy={n.y} r={n.r + 7} fill={color} opacity={0.2} className={n.id === last ? "breathe" : undefined} />}
            <circle cx={n.x} cy={n.y} r={n.r} fill={on ? color : "#fff"} stroke={on ? "#fff" : seen.has(n.id) ? color : "#aab6b1"} strokeWidth={on ? 2 : seen.has(n.id) ? 2.5 : 1.5} style={{ transition: "fill .5s, stroke .5s" }} />
            <text x={n.x} y={n.y + n.r + 15} textAnchor="middle" fontSize={12.5} fontWeight={on && dimUnread ? 700 : 500} fill={on ? "#13211e" : "#6d7b77"} stroke="#ffffff" strokeWidth={3.5} paintOrder="stroke">{n.title}</text>
          </>
        );
        return onSelect ? <g key={n.id} role="button" tabIndex={0} aria-label={`${n.title} 문서 열기`} aria-pressed={active === n.id} onClick={() => onSelect(n.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(n.id); } }} className="cursor-pointer">{body}</g> : <g key={n.id}>{body}</g>;
      })}
    </svg>
  );
}

export function GraphKey({ data }: { data: GraphData }) {
  const kinds = [...new Set(data.nodes.map((n) => n.kind))];
  return <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-muted-foreground">{kinds.map((k) => <li key={k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: KIND[k] }} />{k}</li>)}</ul>;
}
