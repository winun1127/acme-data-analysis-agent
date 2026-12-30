"use client";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [["/", "에이전트"], ["/dashboard", "모니터링"], ["/knowledge", "지식베이스"], ["/about", "작동 방식"]] as const;

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#07463f" />
      <path d="M16 6c4.2 5 6.3 8.5 6.3 11.500a6.3 6.3 0 0 1-12.6 0C9.7 14.5 11.8 11 16 6Z" fill="#7fe0cd" />
      <path d="M8 26h16" stroke="#7fe0cd" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-card px-4 sm:px-6">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:bg-card focus:p-2">본문으로 건너뛰기</a>
      <Link href="/" className="flex shrink-0 items-center gap-2.5 font-bold tracking-tight">
        <Mark className="size-7" />
        <span className="max-sm:sr-only">acme 데이터 분석 Agent</span>
      </Link>
      <nav aria-label="주 메뉴" className="ml-auto flex h-full items-stretch overflow-x-auto text-[14px] sm:text-[15px]">
        {NAV.map(([href, label]) => {
          const on = path === href;
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} className={clsx("flex items-center whitespace-nowrap border-b-2 px-2.5 sm:px-3.5", on ? "border-brand font-semibold text-ink" : "border-transparent text-sub hover:text-ink")}>
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
