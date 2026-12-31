import type { Metadata } from "next";
import { Chat } from "@/components/chat";
import { knowledgeGraph } from "@/lib/knowledge";
import { recordedIds } from "@/lib/recordings";

export const metadata: Metadata = { robots: { index: false } };
/** 대화 내용은 방문자의 브라우저에 있다. 주소의 id로 화면에서 불러온다. */
export default function Page() { return <Chat graph={knowledgeGraph()} recorded={recordedIds()} />; }
