import type { Metadata } from "next";
import Link from "next/link";
import { ReportView } from "@/components/report-view";
import type { Report } from "@/lib/analysis/types";
import { buildReport } from "@/lib/report";

export const metadata: Metadata = { title: "분석 리포트", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ tool?: string; args?: string }> }) {
  const { tool = "", args = "{}" } = await searchParams;
  let report: Report | null = null;
  let problem = "";
  try { report = await buildReport(tool, JSON.parse(args)); } catch (e) { problem = e instanceof SyntaxError ? "주소가 올바르지 않습니다." : e instanceof Error ? e.message : ""; }
  return (
    <main id="main" className="mx-auto w-full max-w-[920px] px-4 py-8 sm:px-6">
      {report ? <ReportView report={report} /> : <div className="py-20 text-center"><h1 className="text-xl font-bold">리포트를 열 수 없습니다</h1><p className="mt-2 text-muted-foreground">{problem}</p></div>}
      <p className="mt-10 border-t border-border pt-4 text-[14px] text-muted-foreground">가상 기업 acme의 가상 데이터입니다. <Link href="/" className="font-medium text-primary underline underline-offset-4">Agent에게 직접 물어보기</Link></p>
    </main>
  );
}
