"use client";
import clsx from "clsx";
import { ArrowRight, CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { MetricKey } from "@/lib/analysis/catalog";
import type { Dashboard } from "@/lib/dashboard";
import { ChartView } from "./chart";

const askUrl = (q: string) => `/?q=${encodeURIComponent(q)}`;
const lotUrl = (lot: string) => `/report?tool=lot_detail&args=${encodeURIComponent(JSON.stringify({ lot_no: lot }))}`;

export function DashboardView({ data }: { data: Dashboard }) {
  const [key, setKey] = useState<MetricKey>("precision_cv");
  const metric = data.metrics.find((m) => m.key === key)!;
  const { summary } = data;
  return (
    <main id="main" className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[26px] font-bold tracking-tight">품질 모니터링</h1>
        <p className="text-[13.5px] text-sub">데이터 기준일 {data.latest}. 양산 lot의 최종 시험 결과입니다.</p>
      </div>

      <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="signals">
          <h2 id="signals" className="text-[17px] font-bold">최근 3개월에 달라진 지표</h2>
          {data.signals.length ? (
            <ul className="mt-3 flex flex-col gap-2.5">
              {data.signals.map((x) => (
                <li key={x.id} className={clsx("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-3.5", x.level === "bad" ? "bg-bad-tint" : "bg-tint")}>
                  {x.level === "bad" ? <TriangleAlert className="size-5 text-bad" aria-hidden /> : <CircleCheck className="size-5 text-brand" aria-hidden />}
                  <div className="min-w-0 flex-1 basis-56"><p className="text-[15.5px] font-bold">{x.title}</p><p className="nums mt-0.5 text-[14px] text-sub">{x.detail}</p></div>
                  <Link href={askUrl(x.question)} className={clsx("flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[14px] font-semibold", x.level === "bad" ? "bg-brand-deep text-white hover:bg-brand" : "border border-brand/40 text-brand-deep hover:bg-card")}>Agent에게 물어보기<ArrowRight className="size-4" aria-hidden /></Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-[14.5px] text-sub">뚜렷하게 달라진 지표가 없습니다.</p>}
        </section>
        <div>
        <section aria-labelledby="quarter">
          <h2 id="quarter" className="text-[17px] font-bold">최근 3개월 생산</h2>
          <dl className="mt-3 grid grid-cols-3 gap-4">
            {([["생산 lot", summary.lots, summary.byFamily.map((f) => `${f.family.split(" ")[0]}\u00a0${f.lots}`).join(", ")], ["출하 보류", summary.held, `${((summary.held / summary.lots) * 100).toFixed(1)}%`], ["재시험", summary.retest, `${((summary.retest / summary.lots) * 100).toFixed(1)}%`]] as const).map(([label, v, hint]) => (
              <div key={label} className="border-t-2 border-line pt-2"><dt className="text-[13px] text-sub">{label}</dt><dd className="nums text-[28px] font-bold tracking-tight">{v}</dd><dd className="nums text-[12.5px] leading-snug text-faint">{hint}</dd></div>
            ))}
          </dl>
        </section>
        <section aria-labelledby="held" className="mt-8">
          <h2 id="held" className="text-[17px] font-bold">최근 출하 보류 lot</h2>
          <div className="mt-3 overflow-x-auto"><table className="nums w-full text-[14px]">
            <thead><tr className="border-b border-line text-left text-[13px] text-sub"><th className="py-2 pr-3 font-semibold">lot</th><th className="py-2 pr-3 font-semibold">제품</th><th className="py-2 pr-3 font-semibold">생산일</th><th className="py-2 pr-3 font-semibold">효소 lot</th><th className="py-2 text-right font-semibold">CV</th></tr></thead>
            <tbody>{data.held.slice(0, 5).map((h) => <tr key={h.lot} className="border-b border-line"><td className="whitespace-nowrap py-2.5 pr-3"><Link href={lotUrl(h.lot)} className="font-semibold text-brand underline-offset-4 hover:underline">{h.lot}</Link></td><td className="whitespace-nowrap py-2.5 pr-3">{h.product.replace("acme ", "")}</td><td className="whitespace-nowrap py-2.5 pr-3">{h.madeOn}</td><td className="whitespace-nowrap py-2.5 pr-3">{h.enzyme}</td><td className="py-2.5 text-right">{h.cv.toFixed(2)}%</td></tr>)}</tbody>
          </table></div>
        </section>
        </div>
      </div>

      <section aria-labelledby="trend" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="trend" className="text-[17px] font-bold">제품별 12개월 추이</h2>
          <div role="group" aria-label="지표 선택" className="flex flex-wrap gap-1.5">
            {data.metrics.map((m) => <button key={m.key} aria-pressed={m.key === key} onClick={() => setKey(m.key)} className={clsx("rounded-full border px-3.5 py-1.5 text-[13.5px] font-medium", m.key === key ? "border-brand-deep bg-brand-deep text-white" : "border-line bg-card text-sub hover:border-faint")}>{m.label}</button>)}
          </div>
        </div>
        <p className="mt-2 text-[13.5px] text-sub">{metric.help} 적용 알고리즘이 다른 Pro 1과 Pro 2는 섞지 않고 따로 봅니다.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {data.lines.map((l) => {
            const m = l.metrics[key];
            const diff = m.now - m.then;
            const bad = metric.better === "low" ? diff > 0 : metric.better === "high" ? diff < 0 : Math.abs(m.now) > Math.abs(m.then);
            const flat = Math.abs(diff) < (metric.unit === "%" && metric.digits === 1 ? 0.2 : 0.1);
            return (
              <figure key={l.id} className="rounded-xl border border-line bg-card p-4">
                <figcaption className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-bold">{l.label}</span>
                  <span className="nums text-[13px] text-sub">최근 3개월 <strong className="text-[17px] text-ink">{m.now.toFixed(metric.digits)}{metric.unit}</strong> <span className={clsx("font-semibold", flat ? "text-faint" : bad ? "text-bad" : "text-good")}>{diff > 0 ? "+" : ""}{diff.toFixed(metric.digits)}</span></span>
                </figcaption>
                <ChartView chart={m.chart} title={`${l.label} ${metric.label} 월별 추이`} height={230} compact />
              </figure>
            );
          })}
        </div>
        <p className="mt-2 text-[12.5px] text-faint">이름 옆의 증감은 직전 3개월과 비교한 값입니다. 색 띠는 평균 ± 표준편차, 붉은 점선은 판정 기준입니다.</p>
      </section>

      <div className="mt-10">
        <section aria-labelledby="changes">
          <h2 id="changes" className="text-[17px] font-bold">변경 이력</h2>
          <ol className="mt-3">{data.changes.map((c) => <li key={c.id} className="flex gap-4 border-b border-line py-2.5 text-[14px]"><time className="nums shrink-0 text-sub">{c.on}</time><span className="w-14 shrink-0 text-faint">{c.kind}</span><span>{c.summary}</span></li>)}</ol>
        </section>
      </div>
    </main>
  );
}
