import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(process.cwd(), "knowledge");
export type Doc = { path: string; title: string; kind: string; tags: string[]; body: string; links: string[] };

let cache: Map<string, Doc> | undefined;
export function docs(): Map<string, Doc> {
  if (cache) return cache;
  const found = new Map<string, Doc>();
  for (const file of readdirSync(ROOT, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".md")).sort()) {
    const text = readFileSync(path.join(ROOT, file), "utf8");
    const [, head, body] = /^---\n([\s\S]*?)\n---\n+([\s\S]*)$/.exec(text) ?? ["", "", text];
    const field = (k: string) => new RegExp(`^${k}: (.*)$`, "m").exec(head)?.[1].trim() ?? "";
    const id = file.split(path.sep).join("/").replace(/\.md$/, "");
    found.set(id, { path: id, title: field("title") || id, kind: field("kind"), tags: field("tags").replace(/^\[|\]$/g, "").split(",").map((t) => t.trim()).filter(Boolean), body: body.trim(), links: [...new Set([...body.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]))] });
  }
  return (cache = found);
}

export type Hit = { path: string; title: string; kind: string; lines: string[] };

/**
 * 임베딩 없이 원문에서 낱말을 찾는다. 문서가 스무 개 남짓이고 용어가 정해져 있어서,
 * 뜻이 비슷한 조각을 가져오는 것보다 정확한 문서를 통째로 읽는 편이 틀릴 일이 적다.
 */
export function searchKnowledge(query: string, limit = 5): Hit[] {
  const words = [...new Set(query.toLowerCase().split(/[\s,·/()?.!"']+/).filter((w) => w.length > 1 || /[0-9%]/.test(w)))].slice(0, 12);
  if (!words.length) return [];
  // 조사가 붙은 말도 찾도록 한글 낱말은 끝을 한두 글자 줄인 꼴도 함께 본다.
  const forms = words.map((w) => (/[가-힣]$/.test(w) ? [w, w.slice(0, -1), w.slice(0, -2)].filter((x, i) => i === 0 || x.length >= 2) : [w]));
  return [...docs().values()]
    .map((d) => {
      const title = d.title.toLowerCase(), tags = d.tags.join(" ").toLowerCase(), body = d.body.toLowerCase();
      let score = 0;
      const seen = new Set<string>();
      for (const variants of forms)
        for (const [i, v] of variants.entries()) {
          const n = (title.includes(v) ? 6 : 0) + (tags.includes(v) ? 5 : 0) + (d.path.includes(v) ? 4 : 0) + Math.min(3, body.split(v).length - 1);
          if (n) { score += n / (i + 1); seen.add(v); break; }
        }
      const lines = d.body.split("\n").filter((l) => l.trim() && !l.startsWith("#") && !/^[|\s-]+$/.test(l) && [...seen].some((v) => l.toLowerCase().includes(v))).slice(0, 3).map((l) => l.trim().slice(0, 160));
      return { score, hit: { path: d.path, title: d.title, kind: d.kind, lines } };
    })
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.hit);
}

export function readKnowledge(target: string): Doc {
  const id = target.trim().replace(/^\/|^knowledge\/|\.md$/g, "").replace(/^\[\[|\]\]$/g, "");
  const all = docs();
  const doc = all.get(id) ?? [...all.values()].find((d) => d.title === id || d.path.endsWith(`/${id}`));
  if (!doc) throw new Error(`"${target}" 문서가 없습니다. 있는 문서: ${[...all.keys()].join(", ")}`);
  return doc;
}

export function knowledgeGraph() {
  const all = docs();
  return {
    nodes: [...all.values()].map(({ path, title, kind }) => ({ id: path, title, kind })),
    edges: [...all.values()].flatMap((d) => d.links.filter((l) => all.has(l)).map((l) => ({ source: d.path, target: l }))).filter((e, i, a) => a.findIndex((x) => (x.source === e.source && x.target === e.target) || (x.source === e.target && x.target === e.source)) === i),
  };
}
