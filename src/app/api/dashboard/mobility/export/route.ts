import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/dashboard/server";
import { errMsg } from "@/lib/dashboard/mobility";
import { decodeParts, filterRows, keyOk, parseCodes, type ExportMeta, type ExportRow } from "@/lib/dashboard/mobExport";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Cổng CHỈ ĐỌC danh sách khách Mobility cho hệ thống khác (KPI Hub…), xác thực bằng khoá:
 *    Authorization: Bearer <MOBILITY_EXPORT_KEY>
 *  GET  ?ma=20000025,20006095  (lọc theo mã HĐ, khớp cả mã đã gộp) · ?pic=Khoa (· _none = chưa phân công) · ?limit=&offset=
 *  POST {"ma": [...], "pic": "..."}  khi danh sách mã dài.
 *  Số liệu = bản xuất dashboard tự lưu (đúng như dashboard đang hiện). Không có số thẻ, pantoken, SĐT, email người liên hệ.
 *  Đường này được middleware bỏ qua (không cần đăng nhập) — mọi kiểm tra quyền nằm ở khoá. */

const H = { "Cache-Control": "no-store" };
const err = (error: string, status: number) => NextResponse.json({ error }, { status, headers: H });
let CACHE: { stamp: string; rows: ExportRow[] } | null = null;

async function load(): Promise<{ meta: ExportMeta; rows: ExportRow[] } | null> {
  const sb = adminClient();
  const { data: m, error } = await sb.from("mob_db").select("data").eq("path", "export/meta").maybeSingle();
  if (error) throw new Error(error.message);
  const meta = m?.data as ExportMeta | undefined;
  if (!meta || !meta.stamp || !meta.parts) return null;
  if (CACHE && CACHE.stamp === meta.stamp) return { meta, rows: CACHE.rows };
  const paths = Array.from({ length: meta.parts }, (_, i) => `export/c${meta.stamp}~${i}`);
  const { data: ps, error: e2 } = await sb.from("mob_db").select("path,data").in("path", paths);
  if (e2) throw new Error(e2.message);
  const byP = new Map((ps || []).map((p: { path: string; data: { b?: string } }) => [p.path, p.data?.b || ""]));
  if (paths.some((p) => !byP.get(p))) throw new Error("Bản xuất đang được ghi dở, thử lại sau ít giây");
  const rows = decodeParts(paths.map((p) => byP.get(p) as string));
  CACHE = { stamp: meta.stamp, rows };
  return { meta, rows };
}

async function handle(req: NextRequest, q: { ma?: unknown; pic?: unknown; limit?: unknown; offset?: unknown }) {
  if (!process.env.MOBILITY_EXPORT_KEY) return err("Máy chủ chưa cấu hình MOBILITY_EXPORT_KEY", 503);
  if (!keyOk(req.headers.get("authorization"))) return err("Sai hoặc thiếu khoá (Authorization: Bearer <khoá>)", 401);
  try {
    const x = await load();
    if (!x) return err("Chưa có bản xuất: cần mở dashboard Mobility một lần để tạo", 404);
    const ma = parseCodes(q.ma), pic = typeof q.pic === "string" ? q.pic.slice(0, 60) : undefined;
    const f = filterRows(x.rows, { ma, pic });
    const off = Math.max(0, Number(q.offset) || 0), lim = Math.min(20000, Math.max(1, Number(q.limit) || 20000));
    const page = f.rows.slice(off, off + lim);
    return NextResponse.json({
      generated_at: x.meta.at, du_lieu_ngay: x.meta.day, phut_tu_luc_tao: Math.round((Date.now() - Date.parse(x.meta.at)) / 60000),
      tong_khach: x.rows.length, khop: f.rows.length, offset: off, so_dong: page.length, khong_thay: f.khong_thay, customers: page,
    }, { headers: H });
  } catch (e) { return err(errMsg(e), 500); }
}

export async function GET(req: NextRequest) {
  const s = req.nextUrl.searchParams;
  return handle(req, { ma: s.get("ma") || undefined, pic: s.get("pic") || undefined, limit: s.get("limit"), offset: s.get("offset") });
}
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  return handle(req, { ma: b.ma, pic: b.pic, limit: b.limit, offset: b.offset });
}
