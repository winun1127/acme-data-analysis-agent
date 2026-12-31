import { Chat } from "@/components/chat";
import { knowledgeGraph } from "@/lib/knowledge";
import { recordedIds } from "@/lib/recordings";

export default function Page() { return <Chat graph={knowledgeGraph()} recorded={recordedIds()} />; }
