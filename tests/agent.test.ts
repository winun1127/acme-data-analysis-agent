import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readUIMessageStream, toUIMessageStream, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { errorCode, runAgent } from "../src/lib/agent/agent";
import { cleanMessages, takeTurn } from "../src/lib/agent/guard";
import { PER_VISITOR_DAY, PER_VISITOR_MINUTE } from "../src/lib/agent/config";
import { docs, readKnowledge, searchKnowledge } from "../src/lib/knowledge";
import { josa } from "../src/lib/josa";

const user = (text: string): UIMessage => ({ id: "u", role: "user", parts: [{ type: "text", text }] });
const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };

/** 정해 둔 순서대로 도구를 부르는 가짜 모델로 실제 도구와 반복 흐름을 확인한다. */
function scripted(steps: ([string, object] | string)[]) {
  let i = 0;
  return new MockLanguageModelV4({
    doStream: async () => {
      const s = steps[Math.min(i, steps.length - 1)];
      const id = `c${i++}`;
      const parts = typeof s === "string"
        ? [{ type: "text-start", id }, { type: "text-delta", id, delta: s }, { type: "text-end", id }, { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage }]
        : [{ type: "tool-call", toolCallId: id, toolName: s[0], input: JSON.stringify(s[1]) }, { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage }];
      return { stream: new ReadableStream({ start(c) { c.enqueue({ type: "stream-start", warnings: [] }); for (const p of parts) c.enqueue(p); c.close(); } }) } as never;
    },
  });
}
async function run(steps: ([string, object] | string)[], question = "질문") {
  const result = await runAgent([user(question)], { model: scripted(steps) });
  let last: UIMessage | undefined;
  for await (const m of readUIMessageStream({ stream: toUIMessageStream({ stream: result.stream }) })) last = m;
  return last!;
}
const toolParts = (m: UIMessage) => m.parts.filter((p) => p.type.startsWith("tool-")) as unknown as { type: string; state: string; output: Record<string, unknown> }[];

test("문서를 읽고 도구를 쓴 뒤 답한다", async () => {
  const m = await run([["search_knowledge", { query: "정밀도 기준" }], ["read_knowledge", { path: "policies/precision" }], ["screen_causes", { family: "HOME", period: "4M" }], "효소 lot이 유력합니다."]);
  const t = toolParts(m);
  assert.deepEqual(t.map((p) => p.type), ["tool-search_knowledge", "tool-read_knowledge", "tool-screen_causes"]);
  assert.ok(t.every((p) => p.state === "output-available" && !p.output.error));
  assert.equal(m.parts.at(-1)?.type, "text");
});
test("도구 오류는 글로 돌아가고 흐름이 이어진다", async () => {
  const t = toolParts(await run([["execute_sql", { purpose: "x", sql: "SELECT nope FROM lot" }], ["create_chart", { title: "월별", sql: "SELECT substr(made_on,1,7) m, count(*) n FROM lot GROUP BY 1", type: "bar", x: "m", y: "n" }], "끝"]));
  assert.match(String(t[0].output.error), /nope.*lot\(lot_no, product_id/);
  assert.equal(t[1].output.title, "월별");
});
test("되물으면 차례를 끝낸다", async () => {
  const t = toolParts(await run([["ask_user", { question: "어떤 지표인가요?", options: [{ label: "정밀도" }, { label: "정확도" }] }], "여기까지 오면 안 됨"]));
  assert.equal(t.length, 1);
});
test("끝없이 도구만 불러도 멈춘다", async () => {
  assert.ok(toolParts(await run([["search_knowledge", { query: "정밀도" }]])).length <= 12);
});
test("한도 오류를 알아본다", () => {
  assert.equal(errorCode({ statusCode: 402, message: "x" }), "quota");
  assert.equal(errorCode(new Error("Failed", { cause: { message: "quota_for_entity_exceeded" } })), "quota");
  assert.equal(errorCode(new Error("Rate limit exceeded: limit of 5 requests per minute reached. Add credits for more.")), "busy");
  assert.equal(errorCode(new Error("socket hang up")), "failed");
});
test("방문자별 한도", () => {
  const from = (ip: string) => new Request("http://x", { headers: { "x-real-ip": ip } });
  for (let i = 0; i < PER_VISITOR_MINUTE; i++) assert.ok(takeTurn(from("1.1.1.1"), 1000).ok);
  assert.deepEqual(takeTurn(from("1.1.1.1"), 1000), { ok: false, reason: "minute" });
  assert.ok(takeTurn(from("2.2.2.2"), 1000).ok);
  for (let i = PER_VISITOR_MINUTE; i < PER_VISITOR_DAY; i++) assert.ok(takeTurn(from("1.1.1.1"), 1000 + i * 61_000).ok);
  assert.deepEqual(takeTurn(from("1.1.1.1"), 5_000_000), { ok: false, reason: "day" });
  assert.ok(takeTurn(from("1.1.1.1"), 100_000_000).ok);
});
test("브라우저가 보낸 대화에서 모르는 것을 걸러 낸다", () => {
  const out = cleanMessages([user("안녕"), { id: "a", role: "assistant", parts: [{ type: "tool-evil", toolCallId: "1", state: "output-available", input: {}, output: 1 }, { type: "tool-lot_detail", toolCallId: "2", state: "input-available", input: {} }, { type: "text", text: "네" }] }, user("다음")]);
  assert.equal(out[1].parts.length, 1);
  assert.throws(() => cleanMessages([{ role: "system", parts: [] }]));
  assert.throws(() => cleanMessages([user("가".repeat(900))]), /800자/);
  assert.throws(() => cleanMessages([]));
});
test("지식베이스의 연결이 모두 이어지고, 검색이 맞는 문서를 찾는다", () => {
  for (const d of docs().values()) for (const l of d.links) assert.ok(docs().has(l), `${d.path} → ${l}`);
  for (const [q, want] of [["정밀도 기준", "policies/precision"], ["시생산 lot은 빼나", "policies/pilot-lots"], ["재시험률", "policies/retest"], ["건조기 교체", "process/drying"], ["원인 찾는 순서", "playbooks/root-cause"], ["ALG-3 전환", "playbooks/algorithm-review"]]) assert.ok(searchKnowledge(q).slice(0, 3).some((h) => h.path === want), `${q}: ${searchKnowledge(q).map((h) => h.path)}`);
  assert.throws(() => readKnowledge("../package.json"));
});
test("조사", () => {
  assert.deepEqual([josa("효소", "이/가"), josa("효소 lot", "을/를"), josa("정밀도 CV", "은/는"), josa("습도", "와/과"), josa("ENZ-2609", "을/를")], ["효소가", "효소 lot을", "정밀도 CV는", "습도와", "ENZ-2609를"]);
});
test("데이터 생성기는 고정된 시드를 쓴다", () => assert.match(readFileSync("scripts/generate-data.ts", "utf8"), /let state = 20261218/));
