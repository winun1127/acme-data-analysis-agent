"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useChats } from "@/lib/chats";
import { EXAMPLES } from "@/lib/examples";

const PAGES: Record<string, string> = { dashboard: "메인 대시보드", knowledge: "지식베이스", about: "작동 방식" };

export function AppHeader() {
  const [section, id] = usePathname().split("/").filter(Boolean);
  const { chats } = useChats();
  const title = section === "chat" ? (chats.find((c) => c.id === id)?.title ?? "대화") : section === "example" ? EXAMPLES.find((e) => e.id === id)?.question : undefined;
  const crumbs: { label: string; href: string }[] = [{ label: "모니터링 및 분석", href: "/dashboard" }];
  if (section in PAGES) crumbs.push({ label: PAGES[section], href: `/${section}` });
  else crumbs.push({ label: "데이터 분석 에이전트", href: "/" });
  if (title) crumbs.push({ label: title, href: "#" });
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center" />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap">
          {crumbs.map((c, i) => i === crumbs.length - 1
            ? <BreadcrumbItem key={c.href} className="min-w-0"><BreadcrumbPage className="truncate">{c.label}</BreadcrumbPage></BreadcrumbItem>
            : [<BreadcrumbItem key={c.href} className="hidden shrink-0 md:flex"><BreadcrumbLink asChild><Link href={c.href}>{c.label}</Link></BreadcrumbLink></BreadcrumbItem>, <BreadcrumbSeparator key={`${c.href}-s`} className="hidden md:block" />])}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  );
}
