import { AppHeader } from "@/components/app-header";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { recordedIds } from "@/lib/recordings";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <a href="#main" className="sr-only z-50 rounded-md bg-background focus:not-sr-only focus:absolute focus:p-2">본문으로 건너뛰기</a>
      <AppSidebar recorded={recordedIds()} />
      <SidebarInset className="h-dvh min-w-0 overflow-hidden">
        <AppHeader />
        <div id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
