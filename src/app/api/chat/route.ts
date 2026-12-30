import { createUIMessageStreamResponse, toUIMessageStream } from "ai";
import { errorCode, runAgent, servedModel } from "@/lib/agent/agent";
import { MODEL } from "@/lib/agent/config";
import { BadRequest, cleanMessages, takeTurn } from "@/lib/agent/guard";

export const maxDuration = 120;
const fail = (status: number, code: string, message: string) => Response.json({ code, message }, { status });

export async function POST(request: Request) {
  let messages;
  try {
    const text = await request.text();
    if (text.length > 400_000) return fail(413, "too_long", "대화가 너무 깁니다. 새 대화를 시작해 주세요.");
    messages = cleanMessages((JSON.parse(text) as { messages?: unknown }).messages);
  } catch (e) {
    return fail(400, "bad_request", e instanceof BadRequest ? e.message : "요청을 읽을 수 없습니다.");
  }
  const turn = takeTurn(request);
  if (!turn.ok) return fail(429, "visitor_limit", turn.reason === "minute" ? "질문이 잠시 몰렸습니다. 1분 뒤에 다시 물어봐 주세요." : "오늘 이 접속에서 쓸 수 있는 질문을 모두 썼습니다. 저장된 분석 예시는 계속 볼 수 있습니다.");

  const started = Date.now();
  let answeredBy = MODEL;
  const result = await runAgent(messages, { abortSignal: request.signal });
  return createUIMessageStreamResponse({
    headers: { "x-questions-left": String(turn.left) },
    stream: toUIMessageStream({
      stream: result.stream,
      sendReasoning: true,
      messageMetadata: ({ part }) => {
        // 대체 모델이 답했을 수 있으므로 Gateway가 알려 준 실제 모델을 적는다.
        if (part.type === "finish-step" && process.env.LOG_ROUTING) console.log("routing", part.response.modelId, JSON.stringify(part.providerMetadata));
        if (part.type === "finish-step") answeredBy = servedModel(part.providerMetadata, part.response.modelId) ?? answeredBy;
        return part.type === "finish" ? { model: answeredBy, seconds: Math.round((Date.now() - started) / 100) / 10, tokens: part.totalUsage.totalTokens } : undefined;
      },
      onError: (error) => { console.error("agent error", error); return errorCode(error); },
    }),
  });
}
