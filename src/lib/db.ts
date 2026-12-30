import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import path from "node:path";


export const DB_PATH = path.join(process.cwd(), "data", "acme.sqlite");
let db: DatabaseSync | undefined;

/** 앱 내부에서 쓰는 고정 쿼리용. 파일을 읽기 전용으로 연다. */
export function query<T>(sql: string, ...params: (string | number)[]): T[] {
  db ??= new DatabaseSync(DB_PATH, { readOnly: true });
  return db.prepare(sql).all(...params).map((row) => ({ ...row })) as T[];
}

/** 이름을 틀린 쿼리에 돌려주는 표와 열 목록. 모델이 한 번에 고칠 수 있게 한다. */
function schema() {
  const cols = query<{ t: string; c: string }>("SELECT m.name t, c.name c FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' ORDER BY m.name, c.cid");
  return [...Map.groupBy(cols, (x) => x.t)].map(([t, xs]) => `${t}(${xs.map((x) => x.c).join(", ")})`).join("; ");
}

export type SqlResult = { columns: string[]; rows: (string | number | null)[][]; truncated: boolean };
export const MAX_ROWS = 1000;

/** 주석과 문자열을 지운 뒤 문장의 종류를 본다. */
export function checkSql(sql: string): string | null {
  const bare = sql.replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"]|"")*"/g, '""').replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ").trim().replace(/;\s*$/, "");
  if (!bare) return "SQL이 비어 있습니다.";
  if (sql.length > 6000) return "SQL이 너무 깁니다. 6,000자 이하로 줄여 주세요.";
  if (bare.includes(";")) return "한 번에 SELECT 문 하나만 실행할 수 있습니다.";
  if (!/^(select|with)\b/i.test(bare)) return "읽기 전용입니다. SELECT 또는 WITH로 시작하는 문장만 실행할 수 있습니다.";
  if (/\b(pragma|attach|detach|vacuum|load_extension|insert|update|delete|drop|alter|create|reindex)\b/i.test(bare)) return "읽기 전용입니다. 데이터를 바꾸거나 설정을 건드리는 구문은 쓸 수 없습니다.";
  return null;
}

// 모델이 쓴 SQL은 별도 프로세스에서 돌린다. SQLite는 계산 중인 스레드를 밖에서 멈출 수 없어서,
// 끝나지 않는 쿼리는 프로세스째로 끊어야 한다. 환경 변수도 넘기지 않는다.
const CHILD = `
const { DatabaseSync } = require("node:sqlite");
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (input += d)).on("end", () => {
  let out;
  try {
    const { path, sql, max } = JSON.parse(input);
    const db = new DatabaseSync(path, { readOnly: true });
    const st = db.prepare(sql);
    const columns = st.columns().map((c) => c.name);
    const rows = []; let truncated = false;
    for (const row of st.iterate()) {
      if (rows.length >= max) { truncated = true; break; }
      rows.push(columns.map((c) => { const v = row[c]; return typeof v === "string" ? v.slice(0, 500) : v instanceof Uint8Array ? "(binary)" : v; }));
    }
    out = { ok: { columns, rows, truncated } };
  } catch (e) { out = { error: String(e.message || e) }; }
  process.stdout.write(JSON.stringify(out));
});
`;

export function runSql(sql: string, timeoutMs = 4000): Promise<SqlResult> {
  const problem = checkSql(sql);
  if (problem) return Promise.reject(new Error(problem));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--no-warnings", "--max-old-space-size=128", "-e", CHILD], { env: { NODE_ENV: "production" }, stdio: ["pipe", "pipe", "ignore"] });
    let out = "";
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d: string) => (out += d));
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", () => {
      clearTimeout(timer);
      if (timedOut) return reject(new Error(`쿼리가 ${timeoutMs / 1000}초를 넘겨 중단했습니다. 조건을 좁혀 주세요.`));
      try {
        const m = JSON.parse(out) as { ok?: SqlResult; error?: string };
        if (m.ok) resolve(m.ok);
        else reject(new Error(/no such (column|table)/.test(m.error ?? "") ? `${m.error}. 쓸 수 있는 표와 열: ${schema()}` : m.error));
      } catch { reject(new Error("쿼리 결과를 읽지 못했습니다.")); }
    });
    child.stdin.end(JSON.stringify({ path: DB_PATH, sql, max: MAX_ROWS }));
  });
}
