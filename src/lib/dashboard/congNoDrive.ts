import { google } from "googleapis";
import { adminClient, fetchAll } from "@/lib/dashboard/server";
import { readSource, type ArRow } from "@/lib/dashboard/sources";
import { ghiDm, ghiAr, rebuild } from "@/lib/dashboard/rebuild";
import type { Customer } from "@/lib/dashboard/types";

/* ---------------- Sổ công nợ phải thu lấy tự động từ Google Drive ----------------
   Thay cho tải tay file GOC_CONG_NO_PHAI_THU…: mỗi tối (cron 22h30 giờ Việt Nam) tải file Excel trên Drive bằng tài khoản
   dịch vụ Google, đọc bằng đúng bộ đọc file tải lên (readSource: sheet CNO PTHU + KHACH HANG), ghi danh mục khách → công nợ
   (thay theo hóa đơn, lô theo khách) → dựng lại GMV & giá vốn. File chưa đổi kể từ lần lấy trước thì bỏ qua (trừ khi ép).
   Biến môi trường: GOOGLE_SA_EMAIL / GOOGLE_SA_KEY (hoặc TT_GOOGLE_SA_EMAIL / TT_GOOGLE_SA_KEY đang có), DASH_CONG_NO_FILE_ID
   (mặc định file GOC_CONG_NO của kế toán). File phải được chia sẻ quyền xem cho email tài khoản dịch vụ. */

export const FILE_CONG_NO_MAC_DINH = "16OXh0CTb57Fn53S2cMUy_IS52FmawRfH";
const TEN_LOG = "Công nợ phải thu từ Google Drive";

const saEmail = () => process.env.GOOGLE_SA_EMAIL || process.env.TT_GOOGLE_SA_EMAIL || "";
const saKey = () => String(process.env.GOOGLE_SA_KEY || process.env.TT_GOOGLE_SA_KEY || "").replace(/\\n/g, "\n");
export const fileCongNo = () => process.env.DASH_CONG_NO_FILE_ID || FILE_CONG_NO_MAC_DINH;

/** Tải file (Excel trên Drive, hoặc Google Sheet thì xuất ra .xlsx) */
async function taiFile(fileId: string): Promise<{ ten: string; sua: string | null; buf: ArrayBuffer }> {
  const email = saEmail(), key = saKey();
  if (!email || !key) throw new Error("Thiếu tài khoản dịch vụ Google (GOOGLE_SA_EMAIL / GOOGLE_SA_KEY hoặc TT_GOOGLE_SA_EMAIL / TT_GOOGLE_SA_KEY) trên Vercel.");
  const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/drive.readonly"] });
  const drive = google.drive({ version: "v3", auth });
  let meta;
  try {
    meta = (await drive.files.get({ fileId, fields: "name, mimeType, modifiedTime", supportsAllDrives: true })).data;
  } catch (e) {
    const code = (e as { code?: number })?.code;
    if (code === 404 || code === 403) throw new Error(`Tài khoản dịch vụ không mở được file công nợ (HTTP ${code}) — chia sẻ file trên Drive (quyền Người xem) cho ${email}.`);
    throw e;
  }
  const laSheet = meta.mimeType === "application/vnd.google-apps.spreadsheet";
  const r = laSheet
    ? await drive.files.export({ fileId, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }, { responseType: "arraybuffer" })
    : await drive.files.get({ fileId, alt: "media", supportsAllDrives: true }, { responseType: "arraybuffer" });
  return { ten: meta.name || "GOC_CONG_NO.xlsx", sua: meta.modifiedTime || null, buf: r.data as ArrayBuffer };
}

/** Gom lô theo khách (mỗi khách nằm trọn một lô) */
function loTheoKhach(rows: ArRow[], co = 500): ArRow[][] {
  const g = new Map<string, ArRow[]>();
  rows.forEach((r) => { const a = g.get(r.ma_kh) || []; a.push(r); g.set(r.ma_kh, a); });
  const out: ArRow[][] = []; let lo: ArRow[] = [];
  for (const a of Array.from(g.values())) { lo.push(...a); if (lo.length >= co) { out.push(lo); lo = []; } }
  if (lo.length) out.push(lo);
  return out;
}

export interface KqCongNo { boQua?: string; file?: string; sua?: string | null; dong?: number; khachMoi?: number; thay?: number; canhBao?: string[]; rebuild?: unknown }

export async function dongBoCongNo(opts: { nguoi?: string; ep?: boolean } = {}): Promise<KqCongNo> {
  const nguoi = opts.nguoi || "tự động", sb = adminClient(), now = new Date().toISOString(), batDau = Date.now();
  console.log(`[dashboard-congno] bắt đầu (${nguoi})`);
  // lần lấy trước: file chưa sửa thì không ghi lại
  const truoc = (await fetchAll<{ file_name: string | null; summary: Record<string, unknown> | null }>("fin_uploads", "id"))
    .filter((u) => u.file_name === TEN_LOG).pop();
  let id: number | null = null;
  const ghiLog = async (file_name: string, summary: Record<string, unknown>) => {
    try {
      if (id != null) await sb.from("fin_uploads").update({ file_name, summary, uploaded_at: new Date().toISOString() }).eq("id", id);
      else await sb.from("fin_uploads").insert({ file_name, summary });
    } catch { /* bỏ qua */ }
  };
  try {
    const f0 = await taiFile(fileCongNo());
    if (!opts.ep && f0.sua && truoc?.summary?.sua === f0.sua) {
      console.log(`[dashboard-congno] bỏ qua — file chưa đổi từ ${f0.sua}`);
      return { boQua: `File chưa đổi kể từ lần lấy trước (sửa lúc ${f0.sua})`, file: f0.ten, sua: f0.sua };
    }
    try { const r = await sb.from("fin_uploads").insert({ file_name: `${TEN_LOG} — đang chạy`, summary: { nguon: "drive", nguoi, file: f0.ten } }).select("id").single(); id = (r.data as { id: number } | null)?.id ?? null; } catch { /* bỏ qua */ }
    const existing = await fetchAll<Customer>("fin_customers");
    const arCodes = Array.from(new Set((await fetchAll<{ ma_kh: string }>("fin_ar")).map((r) => r.ma_kh)));
    const src = await readSource(new File([f0.buf], f0.ten.endsWith(".xlsx") ? f0.ten : `${f0.ten}.xlsx`), existing, arCodes);
    if (src.kind !== "ar" || !src.ar?.length) throw new Error(`File không đọc được sổ công nợ (sheet CNO PTHU): ${src.warns.join("; ") || "không có dòng"}`);
    const dm = await ghiDm(sb, src.dm || [], now);
    let thay = 0, dong = 0;
    for (const lo of loTheoKhach(src.ar)) { const x = await ghiAr(sb, lo, now); thay += x.thay; dong += x.written; }
    const rb = await rebuild(sb);
    const giay = Math.round((Date.now() - batDau) / 1000);
    console.log(`[dashboard-congno] xong sau ${giay}s: ${dong} dòng, ${dm.moi} khách mới`);
    const kq: KqCongNo = { file: f0.ten, sua: f0.sua, dong, khachMoi: dm.moi, thay, canhBao: src.warns, rebuild: rb };
    await ghiLog(TEN_LOG, { nguon: "drive", nguoi, file: f0.ten, sua: f0.sua, giay, dong, khach_moi: dm.moi, thay, canh_bao: src.warns.slice(0, 10) });
    return kq;
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    console.error(`[dashboard-congno] lỗi: ${m}`);
    await ghiLog(`${TEN_LOG} — LỖI`, { nguon: "drive", nguoi, loi: [m] });
    throw e;
  }
}
