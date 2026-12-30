import { createHash, randomBytes } from "node:crypto";
import type { UIMessage } from "ai";
import { MAX_HISTORY, MAX_QUESTION, PER_VISITOR_DAY, PER_VISITOR_MINUTE } from "./config";
import { tools } from "./tools";

/**
 * 방문자별 한도. 서버 인스턴스의 메모리에 두므로 인스턴스가 바뀌면 다시 센다.
 * 넘쳐도 되는 1차 방어선이고, 지출의 최종 상한은 AI Gateway의 프로젝트 예산이 맡는다.
 * IP는 매번 새로 만드는 값과 섞어 해시로만 들고 있다.
 */
const SALT = randomBytes(16);
const visits = new Map<string, number[]>();
const DAY = 86_400_000;

export function takeTurn(request: Request, now = Date.now()): { ok: true; left: number } | { ok: false; reason: "minute" | "day" } {
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const key = createHash("sha256").update(SALT).update(ip).digest("base64url");
  if (visits.size > 5000) for (const [k, t] of visits) if (now - t.at(-1)! > DAY) visits.delete(k);
  const mine = (visits.get(key) ?? []).filter((t) => now - t < DAY);
  if (mine.length >= PER_VISITOR_DAY) return { ok: false, reason: "day" };
  if (mine.filter((t) => now - t < 60_000).length >= PER_VISITOR_MINUTE) return { ok: false, reason: "minute" };
  visits.set(key, [...mine, now]);
  return { ok: true, left: PER_VISITOR_DAY - mine.length - 1 };
}

export class BadRequest extends Error {}

/** 브라우저가 보낸 대화를 그대로 믿지 않는다. 아는 모양만 골라 다시 만든다. */
export function cleanMessages(input: unknown): UIMessage[] {
  if (!Array.isArray(input) || !input.length) throw new BadRequest("대화가 비어 있습니다.");
  const out: UIMessage[] = [];
  for (const raw of input.slice(-MAX_HISTORY) as { id?: unknown; role?: unknown; parts?: unknown }[]) {
    if (!raw || (raw.role !== "user" && raw.role !== "assistant") || !Array.isArray(raw.parts)) throw new BadRequest("대화 형식이 올바르지 않습니다.");
    const parts: unknown[] = [];
    for (const p of raw.parts as Record<string, unknown>[]) {
      if (p?.type === "text" && typeof p.text === "string") {
        if (raw.role === "user" && p.text.length > MAX_QUESTION) throw new BadRequest(`질문은 ${MAX_QUESTION}자까지 쓸 수 있습니다.`);
        if (p.text) parts.push({ type: "text", text: p.text.slice(0, 6000) });
      } else if (raw.role === "assistant" && typeof p?.type === "string" && p.type.startsWith("tool-") && p.type.slice(5) in tools && p.state === "output-available" && typeof p.toolCallId === "string") {
        // 지난 차례의 긴 결과는 줄인다. 필요하면 도구를 다시 부르면 된다.
        const text = JSON.stringify(p.output ?? null);
        parts.push({ type: p.type, toolCallId: p.toolCallId.slice(0, 100), state: "output-available", input: p.input ?? {}, output: text.length > 3000 ? { summary: text.slice(0, 3000), shortened: true } : p.output });
      } else if (raw.role === "assistant" && p?.type === "step-start") parts.push({ type: "step-start" });
    }
    if (parts.some((p) => (p as { type: string }).type !== "step-start")) out.push({ id: String(raw.id ?? out.length), role: raw.role, parts } as UIMessage);
  }
  while (out.length && out[0].role !== "user") out.shift();
  if (out.at(-1)?.role !== "user") throw new BadRequest("마지막 메시지는 질문이어야 합니다.");
  return out;
}
