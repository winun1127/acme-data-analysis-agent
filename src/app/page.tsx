import { readdirSync } from "node:fs";
import path from "node:path";
import { Workspace } from "@/components/workspace";
import { knowledgeGraph } from "@/lib/knowledge";

export default function Page() {
  const recorded = readdirSync(path.join(process.cwd(), "public", "examples")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
  return <Workspace graph={knowledgeGraph()} recorded={recorded} />;
}
