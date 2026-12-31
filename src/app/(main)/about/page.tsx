import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "작동 방식" };
const link = "font-medium text-primary underline underline-offset-4";

const STEPS = [
  ["문서를 먼저 읽는다", "\"정밀도가 나쁘다\"가 무슨 뜻인지, 시생산 lot은 넣는지 빼는지는 데이터베이스에 적혀 있지 않습니다. Agent는 질문을 받으면 지식베이스에서 용어와 기준을 찾아 원문 그대로 읽습니다."],
  ["통계는 도구가 계산한다", "추이, 그룹 비교, 원인 탐색, 상관, 관리도, lot 목록과 상세까지 도구 7종이 있습니다. 언어 모델은 어떤 도구를 어떤 조건으로 쓸지만 정하고, 숫자는 모두 코드가 계산합니다."],
  ["도구에 없으면 SQL을 쓴다", "재시험률처럼 정해진 도구로 답할 수 없는 질문은 Agent가 SQL을 직접 써서 조회하고 차트로 그립니다. 읽기 전용이고 4초가 넘으면 멈춥니다."],
  ["틀리면 고쳐서 다시 한다", "도구는 오류를 글로 돌려줍니다. 모르는 값을 넣으면 가능한 값을 함께 알려 주므로, 작은 모델도 스스로 고쳐서 이어 갑니다."],
] as const;
const TRUTH = [
  ["Home", "2026년 9월에 들어온 효소 lot 하나가 정밀도를 떨어뜨린다"],
  ["Pro", "건조기 D2의 온도가 반년 동안 서서히 내려가 정확도가 떨어지고, 6월 교체 뒤 회복한다"],
  ["Mini", "작업실 습도가 높을수록 정밀도가 나빠진다"],
  ["함정", "시생산 lot, 재시험 전 결과, 10배로 잘못 입력된 점도 한 건, 영향이 없는 교대와 라인"],
] as const;
const DIFF = [
  ["데이터와 문서", "사내 품질 데이터와 업무 지식", "모두 새로 만든 가상 데이터와 문서"],
  ["언어 모델", "사내 서버에서 직접 운영하는 Qwen", "Vercel AI Gateway로 부르는 Qwen"],
  ["분석 도구", "Python (SciPy, statsmodels)", "TypeScript로 다시 구현하고 SciPy 결과와 대조"],
  ["맞춤 분석", "격리된 환경에서 Python 코드 실행", "SQL 조회와 정해진 차트 형식"],
  ["접속", "사내망", "누구나, 로그인 없이. 하루 사용량에 상한이 있음"],
] as const;

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-[860px] px-4 py-10 sm:px-6">
      <h1 className="text-[29px] font-bold leading-snug tracking-tight">작은 모델로도 믿을 수 있는<br />분석을 하도록 만든 Agent</h1>
      <p className="mt-4 max-w-[64ch] text-[16px] leading-relaxed text-muted-foreground">제조사 품질팀이 쓰는 데이터 분석 Agent의 공개 데모입니다. 회사 밖으로 데이터를 내보낼 수 없어 직접 운영하는 작은 언어 모델을 써야 했고, 부족한 추론 능력은 지식베이스와 분석 도구로 채웠습니다.</p>

      <section className="mt-12"><h2 className="text-[20px] font-bold">질문 하나를 푸는 순서</h2>
        <ol className="mt-5 grid gap-x-10 gap-y-7 sm:grid-cols-2">{STEPS.map(([t, d], i) => <li key={t}><h3 className="flex gap-2.5 text-[16px] font-bold"><span className="nums text-primary">{i + 1}</span>{t}</h3><p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{d}</p></li>)}</ol>
      </section>

      <section className="mt-14"><h2 className="text-[20px] font-bold">구조</h2><Architecture /></section>

      <section className="mt-14"><h2 className="text-[20px] font-bold">RAG 대신 원문을 찾아 읽는 이유</h2>
        <p className="mt-3 max-w-[66ch] text-[15.5px] leading-relaxed text-muted-foreground">비슷한 뜻의 조각을 가져오는 방식은 표의 한 줄이나 예외 조항이 잘려 나가기 쉽습니다. 품질 기준은 한 줄 차이로 답이 뒤집힙니다. 문서가 수십 개이고 용어가 정해져 있으니, 정확한 낱말로 문서를 찾아 통째로 읽는 편이 낫습니다. 무엇을 읽고 답했는지도 그대로 남습니다. <Link className={link} href="/knowledge">지식베이스 보기</Link></p>
      </section>

      <section className="mt-14"><h2 className="text-[20px] font-bold">정답을 심어 둔 데이터</h2>
        <p className="mt-3 max-w-[66ch] text-[15.5px] leading-relaxed text-muted-foreground">Agent가 그럴듯한 말을 하는지가 아니라 맞는 답을 하는지 확인하려고, 가상 데이터를 만들 때 원인과 함정을 함께 심었습니다. 먼저 질문해 보고 아래를 열어 답을 맞춰 보세요.</p>
        <details className="mt-4 rounded-xl border border-border bg-card px-4 py-3"><summary className="text-[15px] font-semibold text-primary">심어 둔 정답 보기</summary><dl className="mt-3 space-y-2.5 text-[15px]">{TRUTH.map(([k, v]) => <div key={k} className="flex gap-4"><dt className="w-14 shrink-0 font-semibold">{k}</dt><dd className="text-muted-foreground">{v}</dd></div>)}</dl></details>
      </section>

      <section className="mt-14"><h2 className="text-[20px] font-bold">실제 서비스와 다른 점</h2>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-[14.5px]"><thead><tr className="border-b-2 border-border text-[13.5px] text-muted-foreground"><th className="py-2.5 pr-4 font-semibold"><span className="sr-only">항목</span></th><th className="py-2.5 pr-4 font-semibold">실제 서비스</th><th className="py-2.5 font-semibold">이 데모</th></tr></thead><tbody>{DIFF.map(([k, a, b]) => <tr key={k} className="border-b border-border align-top"><th scope="row" className="whitespace-nowrap py-3 pr-4 font-semibold">{k}</th><td className="py-3 pr-4 text-muted-foreground">{a}</td><td className="py-3">{b}</td></tr>)}</tbody></table></div>
      </section>

      <section className="mt-14"><h2 className="text-[20px] font-bold">쓰던 AI 도구에 연결하기</h2>
        <p className="mt-3 max-w-[66ch] text-[15.5px] leading-relaxed text-muted-foreground">같은 분석 도구와 지식베이스를 MCP 서버로도 열어 두었습니다. MCP를 지원하는 AI 앱에 이 사이트 주소 뒤에 <code className="rounded bg-border/70 px-1.5 py-0.5 font-mono text-[13.5px]">/api/mcp</code>를 붙여 등록하면 됩니다. 인증은 없습니다.</p>
      </section>
      <p className="mt-14 border-t border-border pt-5 text-[14px] leading-relaxed text-muted-foreground">만든 사람과 다른 프로젝트는 <a className={link} href="https://winun1127.github.io">포트폴리오</a>에, 전체 코드는 <a className={link} href="https://github.com/winun1127/acme-data-analysis-agent">GitHub</a>에 있습니다. acme는 실제 회사가 아니며, 의료나 제조 판단에 쓸 수 없습니다.</p>
    </main>
  );
}

function Architecture() {
  const box = (x: number, y: number, w: number, h: number, title: string, lines: string[], strong = false) => (
    <g key={title}><rect x={x} y={y} width={w} height={h} rx={12} fill={strong ? "#07463f" : "#fff"} stroke={strong ? "#07463f" : "#c5cdc9"} /><text x={x + 16} y={y + 27} fontSize={15} fontWeight={700} fill={strong ? "#fff" : "#13211e"}>{title}</text>{lines.map((l, i) => <text key={l} x={x + 16} y={y + 49 + i * 19} fontSize={13} fill={strong ? "#cfe9e5" : "#53625e"}>{l}</text>)}</g>
  );
  const arrow = (d: string) => <path d={d} fill="none" stroke="#6d7b77" strokeWidth={1.5} markerEnd="url(#tip)" />;
  return (
    <div className="mt-4 overflow-x-auto"><svg viewBox="0 0 820 372" className="w-full min-w-[680px]" role="img" aria-label="구조도. 브라우저의 질문을 Agent가 받아 언어 모델과 함께 다음 행동을 정하고, 지식베이스, 분석 도구 7종, SQL을 차례로 쓴다. 외부 AI 앱은 MCP 서버로 같은 도구를 쓴다.">
      <defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 8 4 0 8Z" fill="#6d7b77" /></marker></defs>
      {box(0, 20, 190, 96, "브라우저", ["대화, 리포트, 지식 그래프", "대화는 브라우저에만 저장"])}
      {box(280, 20, 220, 96, "Agent", ["생각하고, 도구를 쓰고,", "결과를 보고 다시 정한다"], true)}
      {box(600, 20, 220, 96, "언어 모델", ["Vercel AI Gateway의 Qwen", "하루 예산 한도"])}
      {box(280, 176, 220, 96, "분석 도구 7종", ["통계는 코드가 계산", "SciPy와 결과 대조"])}
      {box(20, 176, 220, 96, "지식베이스", ["Markdown 문서 27개", "찾고, 원문을 읽는다"])}
      {box(540, 176, 220, 96, "SQL과 맞춤 차트", ["읽기 전용, 4초 제한", "별도 프로세스에서 실행"])}
      {box(280, 316, 480, 48, "acme 가상 데이터 (SQLite)", [])}
      {box(0, 316, 190, 48, "외부 AI 앱 (MCP)", [])}
      {arrow("M190 60H278")}{arrow("M280 80H192")}{arrow("M500 60H598")}{arrow("M600 80H502")}
      {arrow("M390 116V174")}{arrow("M340 116V146H130V174")}{arrow("M440 116V146H650V174")}{arrow("M390 272V314")}{arrow("M650 272V314")}
      {arrow("M95 316V274")}{arrow("M190 332H260V244H278")}
    </svg></div>
  );
}
