/**
 * 배포된 Agent에게 실제로 물어 심어 둔 정답을 찾는지 확인한다.
 * 사용: npx tsx scripts/evaluate.ts <주소> [--save] [질문 id...]
 * --save를 붙이면 통과한 실행을 public/examples에 저장해 화면에서 다시 볼 수 있게 한다.
 */
import { DefaultChatTransport, readUIMessageStream, type UIMessage } from "ai";
import { writeFileSync } from "node:fs";
import { EXAMPLES } from "../src/lib/examples";

const [url, ...rest] = process.argv.slice(2);
const save = rest.includes("--save");
const only = rest.filter((a) => !a.startsWith("--"));
if (!url) throw new Error("주소를 넣어 주세요.");

type Part = { type: string; input?: Record<string, unknown>; output?: { error?: string } };
type Check = [string, (text: string, tools: Part[]) => boolean];
const used = (tools: Part[], ...names: string[]) => names.some((n) => tools.some((t) => t.type === `tool-${n}` && !t.output?.error));
const CHECKS: Record<string, Check[]> = {
  "home-precision": [["효소 ENZ-2609를 원인으로 꼽는다", (t) => t.includes("ENZ-2609")], ["비교로 확인한다", (_, p) => used(p, "compare_groups")]],
  "pro-accuracy": [["건조기 D2를 꼽는다", (t) => t.includes("D2")], ["온도 하락을 말한다", (t) => /온도/.test(t)], ["6월 교체를 말한다", (t) => /6월|2026-06/.test(t)]],
  algorithm: [["ALG-3이 정밀도가 낫다고 한다", (t) => /ALG-3/.test(t) && /정밀도|CV/.test(t)], ["짝지어 비교한다", (_, p) => used(p, "compare_groups")]],
  "mini-humidity": [["습도 상관을 확인한다", (_, p) => used(p, "correlate_factor")], ["습도라고 답한다", (t) => /습도/.test(t)]],
  "retest-sql": [["차트를 그린다", (_, p) => used(p, "create_chart")], ["12월에 오른 것을 놓치지 않는다", (t) => /2026-12|12월/.test(t)]],
  vague: [["되묻는다", (_, p) => used(p, "ask_user")]],
};

async function ask(id: string, question: string) {
  const messages: UIMessage[] = [{ id: "question", role: "user", parts: [{ type: "text", text: question }] }];
  const stream = await new DefaultChatTransport({ api: new URL("/api/chat", url).href }).sendMessages({ chatId: id, messages, trigger: "submit-message", messageId: undefined, abortSignal: AbortSignal.timeout(150_000) });
  let answer: UIMessage | undefined;
  let failure: unknown;
  for await (const m of readUIMessageStream({ stream, onError: (e) => { failure = e; } })) answer = m;
  if (failure || !answer) throw failure ?? new Error("답이 없습니다.");
  const text = answer.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
  const tools = answer.parts.filter((p) => p.type.startsWith("tool-")) as Part[];
  const results = [["지식베이스를 읽는다", (_: string, p: Part[]) => used(p, "read_knowledge") || id === "vague"] as Check, ["답에 도구 표기나 코드가 새지 않는다", (t: string) => !/<\/?[a-z_]|```/i.test(t)] as Check, ...CHECKS[id]].map(([name, check]) => ({ name, ok: check(text, tools) }));
  const passed = results.every((r) => r.ok);
  if (save && passed) writeFileSync(`public/examples/${id}.json`, JSON.stringify({ id, question, model: (answer.metadata as { model: string }).model, recordedAt: new Date().toISOString(), messages: [...messages, answer] }, (k, v) => (k === "providerMetadata" || k === "callProviderMetadata" ? undefined : v)));
  return { passed, results, text, tools, meta: answer.metadata as { model: string; seconds: number; tokens: number } };
}

let failed = 0;
for (const e of EXAMPLES.filter((x) => !only.length || only.includes(x.id))) {
  try {
    const r = await ask(e.id, e.question);
    if (!r.passed) failed++;
    console.log(`\n${r.passed ? "통과" : "실패"} ${e.id} (${r.meta?.seconds}초, ${r.meta?.tokens} 토큰, ${r.meta?.model})`);
    for (const c of r.results) console.log(`  ${c.ok ? "✓" : "✗"} ${c.name}`);
    console.log("  도구:", r.tools.map((t) => `${t.type.slice(5)}${t.output?.error ? "(오류)" : ""} ${JSON.stringify(t.input).slice(0, 140)}`).join("\n        "));
    console.log("  답:", r.text.replace(/\n/g, "\n      "));
  } catch (error) { failed++; console.log(`\n오류 ${e.id}: ${String(error)}`); }
}
process.exitCode = failed ? 1 : 0;
