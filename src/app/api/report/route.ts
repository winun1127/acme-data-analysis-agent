import { buildReport } from "@/lib/report";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  try {
    const args: unknown = JSON.parse(searchParams.get("args") || "{}");
    if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("args는 객체여야 합니다.");
    const report = await buildReport(searchParams.get("tool") ?? "", args);
    return Response.json(report, { headers: { "Cache-Control": "public, max-age=300, s-maxage=86400" } });
  } catch (e) {
    return Response.json({ message: e instanceof Error ? e.message : "리포트를 만들지 못했습니다." }, { status: 400 });
  }
}
