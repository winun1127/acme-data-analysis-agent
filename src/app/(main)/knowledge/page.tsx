import type { Metadata } from "next";
import { KnowledgeView } from "@/components/knowledge-view";
import { docs, knowledgeGraph } from "@/lib/knowledge";

export const metadata: Metadata = { title: "지식베이스" };
export default function Page() { return <KnowledgeView docs={[...docs().values()]} graph={knowledgeGraph()} />; }
