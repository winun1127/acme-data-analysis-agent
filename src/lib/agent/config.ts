export const MODEL = process.env.AGENT_MODEL || "alibaba/qwen3.6-35b-a3b";
export const MAX_STEPS = 12;
export const MAX_OUTPUT_TOKENS = 4000;
/** 방문자 한 명(IP 기준)이 보낼 수 있는 질문 수 */
export const PER_VISITOR_DAY = Number(process.env.VISITOR_DAILY_LIMIT) || 15;
export const PER_VISITOR_MINUTE = 4;
export const MAX_QUESTION = 800;
export const MAX_HISTORY = 9;
