import { NextResponse } from "next/server";
import { guard } from "@/lib/dashboard/server";
import { errMsg, fail } from "@/lib/dashboard/mobility";
import { mobScope } from "@/lib/dashboard/mobScope";
import { aiCrit, type Cand, docAuto, docUser, readCrit, saveCrit, TEN_MO_HINH } from "@/lib/dashboard/mobCrit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** "Việc critical hôm nay" ở Dashboard tiến độ.
 *  GET: bản người đó tự bấm hôm nay, không có thì bản lịch chạy 6h45 sáng (api/cron/mobility-crit) của đúng phạm vi.
 *  POST ("Phân tích lại"): trang gửi ≤ 60 khách có tín hiệu nặng nhất trong phạm vi đang xem, AI viết 10–20 việc, lưu theo người + ngày.
 *  Người bị giới hạn phạm vi chỉ xem / phân tích khách của mình. */

async function auth() {
  const g = await guard(false, "m");
  if ("error" in g) return { err: fail(g.error, g.status) };
  return { g, sc: await mobScope(g.user.email) };
}
const whoOf = (sc: Awaited<ReturnType<typeof mobScope>>, w: unknown) => (sc.all ? String(w || "").slice(0, 60) : sc.name || "");

export async function GET(req: Request) {
  try {
    const a = await auth(); if ("err" in a) return a.err;
    const q = new URL(req.url).searchParams, day = String(q.get("day") || ""), who = whoOf(a.sc, q.get("who"));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("Ngày không hợp lệ", 400);
    if (!a.sc.all && !who) return NextResponse.json({ ok: true, data: null });
    const data = (await readCrit(docUser(a.g.user.email, day, who))) || (await readCrit(docAuto(day, who)));
    return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return fail(errMsg(e), 500); }
}

export async function POST(req: Request) {
  try {
    const a = await auth(); if ("err" in a) return a.err;
    const b = (await req.json().catch(() => ({}))) as { day?: string; who?: string; cands?: Cand[] };
    const day = String(b.day || ""), who = whoOf(a.sc, b.who);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("Ngày không hợp lệ", 400);
    let cands = (Array.isArray(b.cands) ? b.cands : []).filter((c) => c && typeof c.k === "string").slice(0, 60);
    const sc = a.sc; if (!sc.all) { const ks = sc.keys; cands = cands.filter((c) => ks.has(c.k)); }
    if (!cands.length) return fail("Không có khách nào có tín hiệu giảm để phân tích", 400, "empty");
    if (JSON.stringify(cands).length > 120_000) return fail("Dữ liệu gửi lên quá lớn", 413);
    const r = await aiCrit(cands, day);
    const data = { day, who, ...r, n: cands.length, model: TEN_MO_HINH(), by: a.g.user.email, at: new Date().toISOString() };
    await saveCrit(docUser(a.g.user.email, day, who), data);
    return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return fail(errMsg(e), 500); }
}
