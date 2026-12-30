import { convertToModelMessages, hasToolCall, isStepCount, streamText, type LanguageModel, type UIMessage } from "ai";
import { MAX_OUTPUT_TOKENS, MAX_STEPS, MODEL } from "./config";
import { instructions } from "./prompt";
import { tools } from "./tools";

export async function runAgent(messages: UIMessage[], options: { model?: LanguageModel; abortSignal?: AbortSignal } = {}) {
  return streamText({
    model: options.model ?? MODEL,
    instructions: instructions(),
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: [isStepCount(MAX_STEPS), hasToolCall("ask_user")],
    // 마지막 단계에서는 도구를 막아 반드시 답변으로 끝나게 한다.
    prepareStep: ({ stepNumber }) => (stepNumber >= MAX_STEPS - 1 ? { toolChoice: "none" as const } : {}),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    temperature: 0.2,
    maxRetries: 1,
    abortSignal: options.abortSignal,
  });
}

/** 크레딧·예산·요청 한도에 걸린 오류인지 본다. 화면은 이때 저장된 실행 기록을 권한다. */
export function errorCode(error: unknown): "quota" | "failed" {
  const seen: string[] = [];
  for (let e = error as { message?: string; statusCode?: number; cause?: unknown; responseBody?: string; lastError?: unknown } | undefined, i = 0; e && i < 6; i++) {
    seen.push(String(e.statusCode ?? ""), String(e.message ?? e), String(e.responseBody ?? ""));
    e = (e.lastError ?? e.cause) as typeof e;
  }
  return /\b(402|429)\b|quota|credit|budget|rate.?limit|insufficient/i.test(seen.join(" ")) ? "quota" : "failed";
}
