"use client";
import clsx from "clsx";
import { Download } from "lucide-react";
import { useId, useState } from "react";
import type { Report, Table } from "@/lib/analysis/types";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartKey, ChartView } from "./chart";

const cell = (v: string | number | null) => (v === null ? "-" : typeof v === "number" ? v.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) : v);

function DataTable({ table, max = 200 }: { table: Table; max?: number }) {
  const numeric = table.columns.map((_, i) => table.rows.some((r) => typeof r[i] === "number"));
  return (
    <div className="max-h-[470px] overflow-auto rounded-md border" tabIndex={0} role="region" aria-label={table.title}>
      <table className="nums w-full text-[13px]">
        <TableHeader className="sticky top-0 bg-muted">
          <TableRow>{table.columns.map((c, i) => <TableHead key={i} scope="col" className={clsx("h-9 px-3 text-muted-foreground", numeric[i] && "text-right")}>{c}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>{table.rows.slice(0, max).map((r, i) => <TableRow key={i}>{r.map((v, j) => <TableCell key={j} className={clsx("px-3 py-1.5", numeric[j] ? "text-right" : String(v ?? "").length > 24 && "min-w-48 whitespace-normal")}>{cell(v)}</TableCell>)}</TableRow>)}</TableBody>
      </table>
      {table.rows.length > max && <p className="border-t border-border px-3 py-2 text-[13px] text-muted-foreground">앞의 {max}행만 보입니다. 전체는 CSV로 받을 수 있습니다.</p>}
    </div>
  );
}

function download(table: Table, name: string) {
  // =, +, -, @로 시작하는 글자는 스프레드시트가 수식으로 읽으므로 앞에 작은따옴표를 붙인다.
  const safe = (v: string | number | null) => (typeof v === "string" ? `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"` : (v ?? ""));
  const url = URL.createObjectURL(new Blob(["\ufeff" + [table.columns, ...table.rows].map((r) => r.map(safe).join(",")).join("\n")], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: `${name.replace(/[^\w가-힣]+/g, "-")}.csv` }).click();
  URL.revokeObjectURL(url);
}

export function ReportView({ report }: { report: Report }) {
  const [at, setAt] = useState(0);
  const id = useId();
  const panel = report.panels[Math.min(at, report.panels.length - 1)];
  return (
    <article className="flex flex-col gap-5">
      <header>
        <h2 className="text-lg font-semibold leading-snug tracking-tight">{report.title}</h2>
        <dl className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {report.scope.map((s) => <div key={s.label + s.value} className="flex gap-1.5"><dt className="text-muted-foreground">{s.label}</dt><dd className="font-medium">{s.value}</dd></div>)}
        </dl>
      </header>
      {report.panels.length > 1 && (
        <Tabs value={String(report.panels.indexOf(panel))} onValueChange={(v) => setAt(Number(v))} className="max-w-full overflow-x-auto">
          <TabsList aria-label="제품군과 알고리즘">{report.panels.map((p, i) => <TabsTrigger key={p.id} value={String(i)} id={`${id}-${i}`} aria-controls={`${id}-panel`}>{p.label}</TabsTrigger>)}</TabsList>
        </Tabs>
      )}
      <div id={`${id}-panel`} role={report.panels.length > 1 ? "tabpanel" : undefined} className="flex flex-col gap-5">
        {panel.verdict && <p className="rounded-md bg-accent px-4 py-3 text-sm font-medium leading-relaxed text-accent-foreground">{panel.verdict}</p>}
        {panel.stats.length > 0 && (
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(138px,1fr))] gap-x-5 gap-y-4">
            {panel.stats.map((s) => (
              <div key={s.label} className="border-l-2 pl-3">
                <dt className="text-[13px] text-muted-foreground">{s.label}</dt>
                <dd className={clsx("nums mt-0.5 text-lg font-semibold tracking-tight", s.tone === "bad" && "text-destructive", s.tone === "good" && "text-good")}>{s.value}</dd>
                {s.hint && <dd className="nums mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{s.hint}</dd>}
              </div>
            ))}
          </dl>
        )}
        {panel.charts.map((c) => (
          <Card key={c.title + panel.id} role="figure" aria-label={c.title} className="gap-2 py-4">
            <CardHeader className="px-4"><CardTitle className="text-sm font-medium">{c.title}</CardTitle><CardAction><ChartKey chart={c.chart} /></CardAction></CardHeader>
            <CardContent className="px-4"><ChartView chart={c.chart} title={c.title} /></CardContent>
          </Card>
        ))}
        {panel.tables.map((t) => <section key={t.title} className="flex flex-col gap-2"><h3 className="text-sm font-medium">{t.title}</h3><DataTable table={t} /></section>)}
        {report.notes.length > 0 && <section className="text-[13.5px] leading-relaxed text-muted-foreground"><h3 className="mb-1 font-semibold text-foreground">읽을 때 주의할 점</h3><ul className="list-disc space-y-1 pl-5">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
        {panel.data && (
          <details className="group">
            <summary className="w-fit text-[14px] font-semibold text-primary">Lot 데이터 {panel.data.rows.length}행 보기</summary>
            <div className="mt-3 flex flex-col gap-2">
              <Button variant="outline" size="sm" className="w-fit" onClick={() => download(panel.data!, `${report.title} ${panel.label}`)}><Download className="size-4" aria-hidden />CSV 받기</Button>
              <DataTable table={panel.data} max={100} />
            </div>
          </details>
        )}
      </div>
    </article>
  );
}
