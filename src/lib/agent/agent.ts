import { convertToModelMessages, hasToolCall, isStepCount, streamText, type LanguageModel, type UIMessage } from "ai";
import { FALLBACK_MODELS, MAX_OUTPUT_TOKENS, MAX_STEPS, MODEL } from "./config";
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
    providerOptions: { gateway: { models: FALLBACK_MODELS } },
    abortSignal: options.abortSignal,
  });
}

/** 잠시 몰린 것(busy)과 크레딧·예산을 다 쓴 것(quota)을 가른다. 화면은 두 경우 모두 저장된 실행 기록을 권한다. */
export function errorCode(error: unknown): "busy" | "quota" | "failed" {
  const seen: string[] = [];
  for (let e = error as { message?: string; statusCode?: number; cause?: unknown; responseBody?: string; lastError?: unknown } | undefined, i = 0; e && i < 6; i++) {
    seen.push(String(e.statusCode ?? ""), String(e.message ?? e), String(e.responseBody ?? ""));
    e = (e.lastError ?? e.cause) as typeof e;
  }
  const text = seen.join(" ");
  if (/\b429\b|rate.?limit/i.test(text)) return "busy";
  return /\b402\b|quota|credit|budget|insufficient/i.test(text) ? "quota" : "failed";
}

/** Gateway 응답 정보에서 실제로 답한 모델을 찾는다. */
export function servedModel(metadata: unknown): string | undefined {
  const routing = (metadata as { gateway?: { routing?: { modelAttempts?: { modelId?: string; canonicalSlug?: string; success?: boolean }[] } } } | undefined)?.gateway?.routing;
  const hit = routing?.modelAttempts?.find((a) => a.success);
  return hit?.canonicalSlug ?? hit?.modelId;
}
