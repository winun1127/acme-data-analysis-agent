"use client";
import { BookOpenIcon, ChartLineIcon, InfoIcon, PlayIcon, SquarePenIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ChatHistory } from "@/components/chat-history";
import { Mark } from "@/components/logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar } from "@/components/ui/sidebar";
import { useChats } from "@/lib/chats";
import { EXAMPLES } from "@/lib/examples";

const NAV = [
  ["/dashboard", "대시보드", ChartLineIcon],
  ["/", "새 대화", SquarePenIcon],
  ["/knowledge", "지식베이스", BookOpenIcon],
  ["/about", "작동 방식", InfoIcon],
] as const;

export function AppSidebar({ recorded }: { recorded: string[] }) {
  const path = usePathname();
  const { left } = useChats();
  const { setOpenMobile } = useSidebar();
  useEffect(() => setOpenMobile(false), [path, setOpenMobile]);
  return (
    <Sidebar>
      <SidebarHeader className="h-16 justify-center">
        <Link href="/" className="flex items-center gap-2.5 rounded-md p-2 font-semibold tracking-tight"><Mark className="size-7" />acme 데이터 분석</Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>모니터링 및 분석</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map(([href, label, Icon]) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton asChild isActive={path === href}><Link href={href} aria-current={path === href ? "page" : undefined}><Icon /><span>{label}</span></Link></SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <ChatHistory />
        <SidebarGroup>
          <SidebarGroupLabel>저장된 실행 예시</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {EXAMPLES.filter((e) => recorded.includes(e.id)).map((e) => (
                <SidebarMenuItem key={e.id}>
                  <SidebarMenuButton asChild isActive={path === `/example/${e.id}`}><Link href={`/example/${e.id}`} title={e.question}><PlayIcon /><span className="truncate">{e.question}</span></Link></SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <div className="flex items-center gap-2 p-2">
          <Avatar className="size-8"><AvatarFallback>체험</AvatarFallback></Avatar>
          <div className="grid min-w-0 flex-1 text-sm leading-tight">
            <span className="truncate font-medium">데모 방문자</span>
            <span className="truncate text-xs text-muted-foreground">{left === null ? "로그인 없이 쓸 수 있습니다" : `오늘 남은 질문 ${left}개`}</span>
          </div>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
