import { NextResponse } from "next/server";
import { guard } from "@/lib/dashboard/server";
import { dongBoUts, homNayVN, congNgay } from "@/lib/dashboard/uts";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Bấm tay ở tab Dữ liệu: lấy bảng kê Hotel / Flight từ hệ thống theo ngày đặt { tu, den } (mặc định 7 ngày gần nhất) rồi dựng lại */
export async function POST(req: Request) {
  const g = await guard(true, "fin");
  if ("error" in g) return NextResponse.json({ error: g.error }, { status: g.status });
  try {
    const b = (await req.json().catch(() => ({}))) as { tu?: string; den?: string };
    const den = b.den || homNayVN(), tu = b.tu || congNgay(den, -6);
    return NextResponse.json({ ok: true, ...(await dongBoUts(tu, den, { nguoi: g.user.email })) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
