import { readdirSync } from "node:fs";
import path from "node:path";

/** 저장된 실제 실행이 있는 예시 질문의 id */
export const recordedIds = () => readdirSync(path.join(process.cwd(), "public", "examples")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
