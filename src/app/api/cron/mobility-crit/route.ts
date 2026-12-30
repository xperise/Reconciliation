import { NextRequest, NextResponse } from "next/server";
import { aiCrit, candsFor, docAuto, loadCritData, saveCrit, TEN_MO_HINH } from "@/lib/dashboard/mobCrit";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Mobility · 6h45 sáng giờ Việt Nam (23:45 UTC, vercel.json), sau khi cron mobility-taxi lấy giao dịch:
 *  tính tín hiệu rủi ro của mọi khách, cho AI viết "Việc critical hôm nay" cho cả đội và cho từng PIC (PIC chính / BD / CS),
 *  lưu mob_db aicrit/auto-<ngày>-<all|PIC>. ?who=<tên PIC> để chạy riêng một người. Cần CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Không có quyền." }, { status: 401 });
  const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  try {
    const D = await loadCritData(day);
    const only = req.nextUrl.searchParams.get("who");
    const scopes = only != null ? [only] : ["", ...D.team];
    const out: Record<string, string> = {};
    const run = async (who: string) => {
      const cands = candsFor(D, who);
      if (!cands.length) { out[who || "cả đội"] = "không có khách"; return; }
      try {
        const r = await aiCrit(cands, day);
        await saveCrit(docAuto(day, who), { day, who, ...r, n: cands.length, model: TEN_MO_HINH(), by: "lịch 6h45", at: new Date().toISOString(), auto: true });
        out[who || "cả đội"] = `${r.viec.length} việc / ${cands.length} khách`;
      } catch (e) { out[who || "cả đội"] = "LỖI " + (e instanceof Error ? e.message : String(e)); }
    };
    for (let i = 0; i < scopes.length; i += 4) await Promise.all(scopes.slice(i, i + 4).map(run));   // 4 lượt song song
    console.log("mobility-crit:", day, JSON.stringify(out));
    return NextResponse.json({ ok: true, day, ket_qua: out });
  } catch (e) {
    console.error("mobility-crit:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
