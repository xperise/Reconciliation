import { NextRequest, NextResponse } from "next/server";
import { dongBoTaxi } from "@/lib/dashboard/mobTaxi";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Mobility · hằng ngày 6h sáng giờ Việt Nam (23:00 UTC, vercel.json): lấy giao dịch taxi XPAY mới từ Card Core
 *  (từ 2 ngày trước giao dịch cuối đến hôm nay) và lưu thẳng vào dashboard. ?from=&to= (YYYY-MM-DD) để lấy bù. Cần CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Không có quyền." }, { status: 401 });
  try {
    const q = req.nextUrl.searchParams;
    const r = await dongBoTaxi({ from: q.get("from") || undefined, to: q.get("to") || undefined });
    if (!r.ok) console.error("mobility-taxi:", r.loi);
    else console.log(`mobility-taxi: ${r.from}→${r.to} lấy ${r.lay}, mới ${r.moi}, trùng ${r.trung}, theo ${r.truong}`);
    return NextResponse.json(r, { status: r.ok ? 200 : 502 });
  } catch (e) {
    console.error("mobility-taxi:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
