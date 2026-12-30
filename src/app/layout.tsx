import type { Metadata, Viewport } from "next";
import { Header } from "@/components/header";
import "./globals.css";

const description = "가상 기업 acme의 바이오센서 품질 데이터를 분석하는 AI 에이전트. 지식베이스를 읽고 통계 도구로 원인을 찾아 리포트로 보여 줍니다.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  title: { default: "acme 데이터 분석 Agent", template: "%s | acme 데이터 분석 Agent" },
  description,
  openGraph: { title: "acme 데이터 분석 Agent", description, locale: "ko_KR", type: "website" },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="flex min-h-dvh flex-col">
        <Header />
        {children}
      </body>
    </html>
  );
}
