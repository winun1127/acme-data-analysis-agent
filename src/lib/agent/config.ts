export const MODEL = process.env.AGENT_MODEL || "alibaba/qwen4-35b-a3b";
/** 앞 모델이 분당 요청 한도나 장애에 걸리면 AI Gateway가 차례로 대신 부르는 모델 */
export const FALLBACK_MODELS = ["alibaba/qwen3.6-35b-a3b", "alibaba/qwen3.7-flash", "alibaba/qwen3-next-80b-a3b-instruct"].filter((m) => m !== MODEL);
export const MAX_STEPS = 12;
export const MAX_OUTPUT_TOKENS = 4000;
/** 방문자 한 명(IP 기준)이 보낼 수 있는 질문 수 */
export const PER_VISITOR_DAY = Number(process.env.VISITOR_DAILY_LIMIT) || 15;
export const PER_VISITOR_MINUTE = 4;
export const MAX_QUESTION = 800;
export const MAX_HISTORY = 9;
