import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Chat } from "@/components/chat";
import { EXAMPLES } from "@/lib/examples";
import { knowledgeGraph } from "@/lib/knowledge";
import { recordedIds } from "@/lib/recordings";

type Props = { params: Promise<{ id: string }> };
export const generateStaticParams = () => recordedIds().map((id) => ({ id }));
export const dynamicParams = false;
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { id } = await params; return { title: EXAMPLES.find((e) => e.id === id)?.question }; }

/** 저장된 실제 실행을 다시 보여 주는 주소. 링크로 공유할 수 있다. */
export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!recordedIds().includes(id)) notFound();
  return <Chat graph={knowledgeGraph()} recorded={recordedIds()} />;
}
