"use client";
import { ArrowRightIcon, CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { MetricKey } from "@/lib/analysis/catalog";
import type { Dashboard } from "@/lib/dashboard";
import { cn } from "@/lib/utils";
import { ChartView } from "./chart";

const askUrl = (q: string) => `/?q=${encodeURIComponent(q)}`;
const lotUrl = (lot: string) => `/report?tool=lot_detail&args=${encodeURIComponent(JSON.stringify({ lot_no: lot }))}`;

export function DashboardView({ data }: { data: Dashboard }) {
  const [key, setKey] = useState<MetricKey>("precision_cv");
  const metric = data.metrics.find((m) => m.key === key)!;
  const { summary } = data;
  const share = (n: number) => `${((n / summary.lots) * 100).toFixed(1)}%`;
  const totals = [
    ["생산 lot", summary.lots, summary.byFamily.map((f) => `${f.family.split(" ")[0]} ${f.lots}`).join(", ")],
    ["출하 보류", summary.held, share(summary.held)],
    ["재시험", summary.retest, share(summary.retest)],
  ] as const;
  return (
    <main className="@container/main flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-semibold">메인 대시보드</h1><p className="mt-1 text-sm text-muted-foreground">데이터 기준일 {data.latest}. 양산 lot의 최종 시험 결과입니다.</p></div>
        <ToggleGroup type="single" variant="outline" size="sm" value={key} onValueChange={(v) => v && setKey(v as MetricKey)} aria-label="지표 선택" className="flex-wrap">
          {data.metrics.map((m) => <ToggleGroupItem key={m.key} value={m.key} className="px-3">{m.label}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>

      {data.signals.length > 0 && (
        <Card className="gap-0 py-0">
          <ul aria-label="확인할 변화" className="divide-y">
            {data.signals.map((x) => (
              <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                {x.level === "bad" ? <TriangleAlertIcon className="size-4 shrink-0 text-destructive" /> : <CircleCheckIcon className="size-4 shrink-0 text-good" />}
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3"><strong className="font-medium">{x.title}</strong><span className="nums text-muted-foreground">{x.detail}</span></div>
                <Button asChild size="sm" variant="outline"><Link href={askUrl(x.question)} aria-label={`${x.title}: Agent에게 물어보기`}>물어보기<ArrowRightIcon /></Link></Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section aria-label="제품별 12개월 추이" className="grid gap-4 @3xl/main:grid-cols-2">
        {data.lines.map((l) => {
          const m = l.metrics[key];
          const diff = m.now - m.then;
          const bad = metric.better === "low" ? diff > 0 : metric.better === "high" ? diff < 0 : Math.abs(m.now) > Math.abs(m.then);
          const flat = Math.abs(diff) < (metric.unit === "%" && metric.digits === 1 ? 0.2 : 0.1);
          return (
            <Card key={l.id}>
              <CardHeader>
                <CardTitle className="font-semibold">{l.label}</CardTitle>
                <CardAction className="nums text-sm text-muted-foreground">최근 3개월 <strong className="text-base font-semibold text-foreground">{m.now.toFixed(metric.digits)}{metric.unit}</strong> <span className={cn("font-medium", !flat && (bad ? "text-destructive" : "text-good"))}>{diff > 0 ? "+" : ""}{diff.toFixed(metric.digits)}</span></CardAction>
              </CardHeader>
              <CardContent><ChartView chart={m.chart} title={`${l.label} ${metric.label} 월별 추이`} height={230} compact /></CardContent>
            </Card>
          );
        })}
        <p className="text-xs leading-relaxed text-muted-foreground @3xl/main:col-span-2">{metric.help} 증감은 직전 3개월과 비교한 값입니다. 색 띠는 평균 ± 표준편차, 붉은 점선은 판정 기준입니다. 적용 알고리즘이 다른 Pro 1과 Pro 2는 따로 봅니다.</p>
      </section>

      <div className="grid gap-4 @3xl/main:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader><CardTitle className="font-semibold">최근 3개월 생산</CardTitle></CardHeader>
            <CardContent><dl className="grid grid-cols-3 gap-4">{totals.map(([label, v, hint]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="nums text-2xl font-semibold tracking-tight">{v}</dd><dd className="nums text-xs text-muted-foreground">{hint}</dd></div>)}</dl></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="font-semibold">최근 출하 보류 lot</CardTitle><CardDescription>lot 번호를 누르면 상세 리포트를 엽니다.</CardDescription></CardHeader>
            <CardContent>
              <Table className="nums">
                <TableHeader><TableRow><TableHead>lot</TableHead><TableHead>제품</TableHead><TableHead>생산일</TableHead><TableHead>효소 lot</TableHead><TableHead className="text-right">CV</TableHead></TableRow></TableHeader>
                <TableBody>{data.held.slice(0, 5).map((h) => <TableRow key={h.lot}><TableCell><Link href={lotUrl(h.lot)} target="_blank" className="font-medium text-primary underline-offset-4 hover:underline">{h.lot}</Link></TableCell><TableCell>{h.product.replace("acme ", "")}</TableCell><TableCell>{h.madeOn}</TableCell><TableCell>{h.enzyme}</TableCell><TableCell className="text-right">{h.cv.toFixed(2)}%</TableCell></TableRow>)}</TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader><CardTitle className="font-semibold">변경 이력</CardTitle></CardHeader>
          <CardContent><ol className="divide-y text-sm">{data.changes.map((c) => <li key={c.id} className="flex gap-3 py-2.5"><time className="nums shrink-0 text-muted-foreground">{c.on}</time><span className="w-12 shrink-0 text-muted-foreground">{c.kind}</span><span>{c.summary}</span></li>)}</ol></CardContent>
        </Card>
      </div>
    </main>
  );
}
