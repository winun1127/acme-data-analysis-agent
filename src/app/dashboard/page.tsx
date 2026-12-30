import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard-view";
import { dashboard } from "@/lib/dashboard";

export const metadata: Metadata = { title: "품질 모니터링" };
export default function Page() { return <DashboardView data={dashboard()} />; }
