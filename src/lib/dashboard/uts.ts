import { adminClient } from "@/lib/dashboard/server";
import { readKhRows, type KhRow } from "@/lib/dashboard/sources";
import { ghiKh, rebuild } from "@/lib/dashboard/rebuild";
// Dùng chung (chỉ đọc) với Tuân thủ: gọi API statement của hệ thống bằng phiên dịch vụ admin và dựng cột như file statement
import { chiaKhoang, layKhoang, thuLai, type DichVuStatement } from "@/lib/uts/statement-loc";
import { tokenAdmin, xoaTokenAdmin } from "@/lib/uts/admin-session";
import { khachSanSangRaw, veSangRaw } from "@/lib/uts/statement-map";
import { mcpBat, layHet } from "@/lib/dashboard/utsMcp";

/* ---------------- Bảng kê Hotel / Flight lấy tự động từ hệ thống ----------------
   Thay cho việc tải file statement hằng ngày. Nguồn: API report statement của hệ thống (cùng nguồn với MCP Uts:
   hotel_statement / flight_statement), lọc theo NGÀY ĐẶT (= cột "Ngày giao dịch" của file statement).
   Mỗi dòng dựng lại đúng các cột của file (statement-map.ts của Tuân thủ) + "Email người đặt", rồi đọc bằng readKh
   như file tải lên và ghi bằng ghiKh: thay các giao dịch (mã giao dịch / số vé + ngày) có trong lần lấy, dòng khác giữ nguyên.
   Giá vốn từng dòng: trường cost_amount → cột "Giá vốn hệ thống" (fin_src_kh.gia_von_ht, migration 102); statement không có tên NCC.
   Chỉ dòng doanh nghiệp trả (không lấy phần cá nhân tự trả). Xong thì dựng lại GMV & giá vốn.
   Nguồn ưu tiên: Uts MCP khi có UTS_MCP_URL (+ UTS_MCP_TOKEN) — xem utsMcp.ts; không có thì API report.
   Biến môi trường: UTS_CHATBOT_API_URL (địa chỉ report), UTS_ACCOUNT_API_URL + UTS_ADMIN_SERVICE_EMAIL / _PASSWORD. */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Ngày YYYY-MM-DD (giờ Việt Nam) → Unix giây đầu ngày */
const unixVN = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 1000 - 7 * 3600;
export const homNayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export const congNgay = (d: string, n: number) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);

function baseUrl(): string {
  const u = process.env.UTS_CHATBOT_API_URL;
  if (!u) throw new Error("Thiếu UTS_CHATBOT_API_URL (địa chỉ report statement của hệ thống) — đặt biến này trên Vercel.");
  return u;
}

/** Lấy statement một dịch vụ theo ngày đặt, chia từng ngày, mỗi ngày thử lại tối đa 3 lần */
async function layStatement(dv: DichVuStatement, tu: string, den: string): Promise<{ rows: unknown[]; loi: string[] }> {
  // Có UTS_MCP_URL → lấy qua Uts MCP (hotel_statement / flight_statement: cùng trường như API report, có cost_amount)
  if (mcpBat() && dv !== "be") {
    const out: unknown[] = [], loi: string[] = [];
    for (let d = tu; d <= den; d = congNgay(d, 1)) {
      try { out.push(...(await thuLai(() => layHet(`${dv}_statement`, { booking_date_from: d, booking_date_to: d }), 3))); }
      catch (e) { loi.push(`${dv} ${d} (MCP): ${e instanceof Error ? e.message : String(e)}`); }
    }
    return { rows: out, loi };
  }
  const base = baseUrl(), out: unknown[] = [], loi: string[] = [];
  for (const k of chiaKhoang(unixVN(tu), unixVN(den) + 86400 - 1)) {
    try {
      const rs = await thuLai(async () => {
        const t = await tokenAdmin();
        try { return await layKhoang(dv, k, t, { baseUrl: base, timeoutMs: 60_000, loaiNgay: "booking" }); }
        catch (e) { if ((e as { code?: number })?.code === 401) xoaTokenAdmin(); throw e; }
      }, 3);
      out.push(...rs);
    } catch (e) {
      loi.push(`${dv} ${new Date((k.tu + 7 * 3600) * 1000).toISOString().slice(0, 10)}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { rows: out, loi };
}

/** Dựng bảng (tiêu đề + dòng) như file statement rồi đọc bằng bộ đọc bảng kê */
function sangKh(dv: "hotel" | "flight", api: unknown[]): { rows: KhRow[]; warns: string[]; notes: string[] } {
  const raw = (dv === "hotel" ? khachSanSangRaw(api as never[], 1, "booking") : veSangRaw(api as never[], 1, "booking"))
    .map((d, i): Record<string, string | number> => {
      const a = api[i] as { booker_email?: string; cost_amount?: number | null };
      // giá vốn của dòng theo hệ thống (cost_amount, có cả dòng hủy / hoàn); chưa có trường thì để trống
      return { ...d, "Email người đặt": String(a?.booker_email || ""), "Giá vốn hệ thống": a?.cost_amount == null || !Number.isFinite(Number(a.cost_amount)) ? "" : Math.round(Number(a.cost_amount)) };
    });
  if (!raw.length) return { rows: [], warns: [], notes: [] };
  const cols = Object.keys(raw[0]);
  const f = readKhRows(`He_thong_${dv}`, [cols, ...raw.map((d) => cols.map((c) => d[c] ?? null))]);
  return { rows: f.kh || [], warns: f.warns, notes: f.notes };
}

export interface KqDongBo { tu: string; den: string; dv: Record<string, { api: number; ghi: number; thay: number; gmv: number }>; loi: string[]; canhBao: string[]; rebuild: unknown }

/** Lấy bảng kê Hotel + Flight theo ngày đặt từ `tu` đến `den` (YYYY-MM-DD, giờ Việt Nam), ghi vào fin_src_kh và dựng lại */
export async function dongBoUts(tu: string, den: string, opts: { nguoi?: string; dung?: boolean } = {}): Promise<KqDongBo> {
  const nguoi = opts.nguoi || "tự động", batDau = Date.now(), sb = adminClient();
  console.log(`[dashboard-uts] bắt đầu ${tu} → ${den} (${nguoi})`);
  // ghi dấu "đang chạy" ngay từ đầu: lần chạy bị cắt giữa chừng (quá thời gian) vẫn để lại dấu vết ở tab Dữ liệu
  let id: number | null = null;
  try {
    const r = await sb.from("fin_uploads").insert({ file_name: `Đồng bộ hệ thống ${tu} → ${den} — đang chạy`, summary: { nguon: "uts", nguoi, bat_dau: new Date().toISOString() } }).select("id").single();
    id = (r.data as { id: number } | null)?.id ?? null;
  } catch { /* bỏ qua */ }
  const ghiLog = async (file_name: string, summary: Record<string, unknown>) => {
    try {
      if (id != null) await sb.from("fin_uploads").update({ file_name, summary, uploaded_at: new Date().toISOString() }).eq("id", id);
      else await sb.from("fin_uploads").insert({ file_name, summary });
    } catch { /* bỏ qua */ }
  };
  try {
    const kq = await chayDongBo(tu, den, opts);
    const giay = Math.round((Date.now() - batDau) / 1000);
    console.log(`[dashboard-uts] xong ${tu} → ${den} sau ${giay}s`, JSON.stringify({ dv: kq.dv, loi: kq.loi.slice(0, 5) }));
    await ghiLog(`Đồng bộ hệ thống ${tu} → ${den}`, { nguon: "uts", qua: mcpBat() ? "MCP" : "API report", nguoi, giay, dv: kq.dv, loi: kq.loi.slice(0, 20) });
    return kq;
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    console.error(`[dashboard-uts] lỗi ${tu} → ${den}: ${m}`);
    await ghiLog(`Đồng bộ hệ thống ${tu} → ${den} — LỖI`, { nguon: "uts", qua: mcpBat() ? "MCP" : "API report", nguoi, loi: [m] });
    throw e;
  }
}

async function chayDongBo(tu: string, den: string, opts: { nguoi?: string; dung?: boolean }): Promise<KqDongBo> {
  if (!ISO.test(tu) || !ISO.test(den) || tu > den) throw new Error("Khoảng ngày không hợp lệ (YYYY-MM-DD, từ ≤ đến)");
  if (unixVN(den) - unixVN(tu) > 62 * 86400) throw new Error("Mỗi lần lấy tối đa 62 ngày");
  const sb = adminClient(), now = new Date().toISOString();
  const kq: KqDongBo = { tu, den, dv: {}, loi: [], canhBao: [], rebuild: null };
  for (const dv of ["hotel", "flight"] as const) {
    const { rows: api, loi } = await layStatement(dv, tu, den);
    kq.loi.push(...loi);
    const { rows, warns } = sangKh(dv, api);
    kq.canhBao.push(...warns.map((w) => `${dv}: ${w}`));
    // ngày nào lấy lỗi thì không ghi ngày đó (giữ số cũ)
    const ngayLoi = new Set(loi.map((l) => l.split(" ")[1]?.replace(":", "")));
    const ghi = rows.filter((r) => !ngayLoi.has(r.ngay));
    // gom theo mã giao dịch / số vé để mọi dòng của một giao dịch nằm cùng một lô (ghiKh thay theo mã + ngày)
    const nhom = new Map<string, KhRow[]>();
    ghi.forEach((r) => { const k = r.ma_gd || r.so_ve || `${r.ngay}|${r.ten_cong_ty}|${r.gmv}`; const a = nhom.get(k) || []; a.push(r); nhom.set(k, a); });
    let lo: KhRow[] = [], w = 0, t = 0;
    const xa = async () => { if (!lo.length) return; const x = await ghiKh(sb, dv, lo, `Hệ thống · ${dv} ${tu}→${den}`, now); w += x.written; t += x.thay; lo = [];
      if (x.canChay && !kq.canhBao.some((c) => c.includes(x.canChay as string))) kq.canhBao.push(`Chưa lưu được giá vốn hệ thống — cần chạy ${x.canChay}`); };
    for (const a of Array.from(nhom.values())) { lo.push(...a); if (lo.length >= 500) await xa(); }
    await xa();
    kq.dv[dv] = { api: api.length, ghi: w, thay: t, gmv: Math.round(ghi.reduce((s, r) => s + (r.tong_tt ? r.tong_tt : r.gmv), 0)) };
  }
  if (opts.dung !== false) kq.rebuild = await rebuild(sb);
  return kq;
}
