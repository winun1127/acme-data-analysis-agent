"use client";
import clsx from "clsx";
import { Download } from "lucide-react";
import { useId, useState } from "react";
import type { Report, Table } from "@/lib/analysis/types";
import { ChartKey, ChartView } from "./chart";

const cell = (v: string | number | null) => (v === null ? "-" : typeof v === "number" ? v.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) : v);

function DataTable({ table, max = 200 }: { table: Table; max?: number }) {
  const numeric = table.columns.map((_, i) => table.rows.some((r) => typeof r[i] === "number"));
  return (
    <div className="max-h-[470px] overflow-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label={table.title}>
      <table className="nums w-full border-collapse text-[13px]">
        <thead className="sticky top-0 bg-paper">
          <tr>{table.columns.map((c, i) => <th key={i} scope="col" className={clsx("whitespace-nowrap px-3 py-2 font-semibold text-sub", numeric[i] ? "text-right" : "text-left")}>{c}</th>)}</tr>
        </thead>
        <tbody>{table.rows.slice(0, max).map((r, i) => <tr key={i} className="border-t border-line">{r.map((v, j) => <td key={j} className={clsx("px-3 py-1.5", numeric[j] ? "whitespace-nowrap text-right" : "text-left", j === 0 && "whitespace-nowrap")}>{cell(v)}</td>)}</tr>)}</tbody>
      </table>
      {table.rows.length > max && <p className="border-t border-line px-3 py-2 text-[13px] text-sub">앞의 {max}행만 보입니다. 전체는 CSV로 받을 수 있습니다.</p>}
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
        <h2 className="text-[20px] font-bold leading-snug tracking-tight">{report.title}</h2>
        <dl className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {report.scope.map((s) => <div key={s.label + s.value} className="flex gap-1.5"><dt className="text-faint">{s.label}</dt><dd className="font-medium">{s.value}</dd></div>)}
        </dl>
      </header>
      {report.panels.length > 1 && (
        <div role="tablist" aria-label="제품군과 알고리즘" className="flex flex-wrap gap-1.5">
          {report.panels.map((p, i) => (
            <button key={p.id} role="tab" id={`${id}-${i}`} aria-selected={panel === p} aria-controls={`${id}-panel`} onClick={() => setAt(i)} className={clsx("rounded-full border px-3.5 py-1.5 text-[13.5px] font-medium", panel === p ? "border-brand-deep bg-brand-deep text-white" : "border-line bg-card text-sub hover:border-faint")}>{p.label}</button>
          ))}
        </div>
      )}
      <div id={`${id}-panel`} role={report.panels.length > 1 ? "tabpanel" : undefined} className="flex flex-col gap-5">
        {panel.verdict && <p className="rounded-xl bg-tint px-4 py-3.5 text-[15px] font-medium leading-relaxed text-brand-deep">{panel.verdict}</p>}
        {panel.stats.length > 0 && (
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(138px,1fr))] gap-x-5 gap-y-4">
            {panel.stats.map((s) => (
              <div key={s.label} className="border-t-2 border-line pt-2">
                <dt className="text-[13px] text-sub">{s.label}</dt>
                <dd className={clsx("nums mt-0.5 text-[19px] font-bold tracking-tight", s.tone === "bad" && "text-bad", s.tone === "good" && "text-good")}>{s.value}</dd>
                {s.hint && <dd className="nums mt-0.5 text-[12.5px] leading-snug text-faint">{s.hint}</dd>}
              </div>
            ))}
          </dl>
        )}
        {panel.charts.map((c) => (
          <figure key={c.title + panel.id} className="rounded-xl border border-line bg-card p-4">
            <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[14.5px] font-semibold">{c.title}</span><ChartKey chart={c.chart} /></figcaption>
            <ChartView chart={c.chart} title={c.title} />
          </figure>
        ))}
        {panel.tables.map((t) => <section key={t.title} className="flex flex-col gap-2"><h3 className="text-[14.5px] font-semibold">{t.title}</h3><DataTable table={t} /></section>)}
        {report.notes.length > 0 && <section className="text-[13.5px] leading-relaxed text-sub"><h3 className="mb-1 font-semibold text-ink">읽을 때 주의할 점</h3><ul className="list-disc space-y-1 pl-5">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
        {panel.data && (
          <details className="group">
            <summary className="w-fit text-[14px] font-semibold text-brand">Lot 데이터 {panel.data.rows.length}행 보기</summary>
            <div className="mt-3 flex flex-col gap-2">
              <button onClick={() => download(panel.data!, `${report.title} ${panel.label}`)} className="flex w-fit items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-[13px] font-medium hover:border-faint"><Download className="size-4" aria-hidden />CSV 받기</button>
              <DataTable table={panel.data} max={100} />
            </div>
          </details>
        )}
      </div>
    </article>
  );
}
