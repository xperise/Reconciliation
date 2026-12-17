import { NextResponse } from "next/server";
import { guard } from "@/lib/dashboard/server";
import { errMsg, fail } from "@/lib/dashboard/mobility";
import { layGiaoDichTaxi } from "@/lib/dashboard/mobTaxi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Giao dịch taxi XPAY từ Card Core trong [from, to] (YYYY-MM-DD). Chỉ đọc; dashboard xem trước rồi người dùng bấm Lưu. */
export async function GET(req: Request) {
  try {
    const g = await guard(true, "m");
    if ("error" in g) return fail(g.error, g.status);
    const u = new URL(req.url), from = u.searchParams.get("from") || "", to = u.searchParams.get("to") || "";
    const ok = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x);
    if (!ok(from) || !ok(to) || from > to) return fail("Tham số from/to phải là YYYY-MM-DD và from ≤ to", 400);
    if ((Date.parse(to) - Date.parse(from)) / 864e5 > 62) return fail("Mỗi lần lấy tối đa 62 ngày", 400);
    const r = await layGiaoDichTaxi(from, to);
    return NextResponse.json({ ok: true, from, to, ...r }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return fail(errMsg(e), 502); }
}
