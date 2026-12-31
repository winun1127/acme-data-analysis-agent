"use client";
import { MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuAction, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { deleteChat, renameChat, type SavedChat, useChats } from "@/lib/chats";

export function ChatHistory() {
  const path = usePathname();
  const router = useRouter();
  const { chats, running } = useChats();
  const [removing, setRemoving] = useState<SavedChat | null>(null);
  const [renaming, setRenaming] = useState<SavedChat | null>(null);
  const [title, setTitle] = useState("");
  const remove = () => { if (!removing) return; deleteChat(removing.id); if (path === `/chat/${removing.id}`) router.push("/"); setRemoving(null); };
  const rename = () => { if (!renaming || !title.trim()) return; renameChat(renaming.id, title.trim()); setRenaming(null); };
  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>대화 기록</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {chats.length === 0 ? <p className="px-2 py-1 text-xs text-muted-foreground">아직 대화가 없습니다</p> : chats.map((c) => (
              <SidebarMenuItem key={c.id}>
                <SidebarMenuButton asChild isActive={path === `/chat/${c.id}`}><Link href={`/chat/${c.id}`}><span className="truncate">{c.title}</span></Link></SidebarMenuButton>
                {running === c.id && <SidebarMenuBadge className="group-hover/menu-item:hidden"><Spinner className="size-3.5" /></SidebarMenuBadge>}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><SidebarMenuAction showOnHover className="aria-expanded:bg-muted"><MoreHorizontalIcon /><span className="sr-only">{c.title} 메뉴</span></SidebarMenuAction></DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start">
                    <DropdownMenuItem onClick={() => { setRenaming(c); setTitle(c.title); }}><PencilIcon className="text-muted-foreground" />이름 바꾸기</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setRemoving(c)}><Trash2Icon />삭제</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      <Dialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>대화 삭제</DialogTitle><DialogDescription>&ldquo;{removing?.title}&rdquo; 대화를 삭제할까요? 되돌릴 수 없습니다.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setRemoving(null)}>취소</Button><Button variant="destructive" onClick={remove}>삭제</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!renaming} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader><DialogTitle>대화 이름 바꾸기</DialogTitle></DialogHeader>
          <div className="grid gap-2 py-2"><Label htmlFor="chat-title">이름</Label><Input id="chat-title" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) rename(); }} autoFocus /></div>
          <DialogFooter><Button variant="outline" onClick={() => setRenaming(null)}>취소</Button><Button onClick={rename} disabled={!title.trim()}>저장</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
