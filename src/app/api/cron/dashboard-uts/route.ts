import { NextRequest, NextResponse } from "next/server";
import { dongBoUts, homNayVN, congNgay } from "@/lib/dashboard/uts";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Hằng ngày 7h sáng giờ Việt Nam (0:00 UTC, vercel.json): lấy lại bảng kê Hotel / Flight 7 ngày đặt gần nhất từ hệ thống (bắt kịp hủy / đổi / số hóa đơn mới cấp)
 *  rồi dựng lại GMV & giá vốn. ?tu=&den= (YYYY-MM-DD) để lấy bù. Cần CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Không có quyền." }, { status: 401 });
  try {
    const q = req.nextUrl.searchParams;
    const den = q.get("den") || homNayVN(), tu = q.get("tu") || congNgay(den, -6);
    return NextResponse.json({ ok: true, ...(await dongBoUts(tu, den)) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
