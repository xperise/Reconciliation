import { NextResponse } from "next/server";
import { guard } from "@/lib/dashboard/server";
import { dongBoCongNo } from "@/lib/dashboard/congNoDrive";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Bấm tay ở tab Dữ liệu: lấy sổ công nợ phải thu từ Google Drive ngay (luôn ghi lại, kể cả file chưa đổi) */
export async function POST() {
  const g = await guard(true, "fin");
  if ("error" in g) return NextResponse.json({ error: g.error }, { status: g.status });
  try { return NextResponse.json({ ok: true, ...(await dongBoCongNo({ nguoi: g.user.email, ep: true })) }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}
