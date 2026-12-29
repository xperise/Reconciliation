import { NextRequest, NextResponse } from "next/server";
import { dongBoCongNo } from "@/lib/dashboard/congNoDrive";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Hằng ngày 22h30 giờ Việt Nam (15:30 UTC, vercel.json): lấy sổ công nợ phải thu từ Google Drive; file chưa đổi thì bỏ qua.
 *  ?ep=1 để ghi lại kể cả file chưa đổi. Cần CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Không có quyền." }, { status: 401 });
  try { return NextResponse.json({ ok: true, ...(await dongBoCongNo({ ep: req.nextUrl.searchParams.get("ep") === "1" })) }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}
