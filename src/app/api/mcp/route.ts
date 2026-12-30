import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { ANALYSIS, KNOWLEDGE, TOOL_NAMES, runAnalysis } from "@/lib/agent/definitions";

/**
 * 분석 도구 7종과 지식베이스를 외부 AI 도구에 여는 MCP 서버.
 * 언어 모델을 부르지 않으므로 비용이 들지 않고, 세션을 두지 않아 어느 인스턴스가 받아도 된다.
 */
function createServer() {
  const server = new McpServer({ name: "acme-quality-data", version: "1.0.0" }, { instructions: "가상 기업 acme의 바이오센서 품질 데이터 분석 도구다. 용어와 기준은 search_knowledge로 먼저 확인한다." });
  const reply = (work: () => unknown) => {
    try { return { content: [{ type: "text" as const, text: JSON.stringify(work()) }] }; } catch (e) { return { isError: true, content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }] }; }
  };
  const annotations = { readOnlyHint: true, openWorldHint: false };
  for (const name of TOOL_NAMES) server.registerTool(name, { description: ANALYSIS[name].description, inputSchema: ANALYSIS[name].schema.shape, annotations }, (args: unknown) => reply(() => runAnalysis(name, args)));
  server.registerTool("search_knowledge", { description: KNOWLEDGE.search_knowledge.description, inputSchema: KNOWLEDGE.search_knowledge.schema.shape, annotations }, (a) => reply(() => KNOWLEDGE.search_knowledge.run(a)));
  server.registerTool("read_knowledge", { description: KNOWLEDGE.read_knowledge.description, inputSchema: KNOWLEDGE.read_knowledge.schema.shape, annotations }, (a) => reply(() => KNOWLEDGE.read_knowledge.run(a)));
  return server;
}

export async function POST(request: Request) {
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await createServer().connect(transport);
  return transport.handleRequest(request);
}
const notAllowed = () => Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "이 서버는 POST만 받습니다." }, id: null }, { status: 405, headers: { Allow: "POST" } });
export { notAllowed as GET, notAllowed as DELETE };
