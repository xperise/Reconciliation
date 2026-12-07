// Chỉ dùng phía server. Bản xuất danh sách khách Mobility cho hệ thống khác (KPI Hub…).
// Dashboard (mobility.html) tự lưu bản xuất vào mob_db: export/meta + export/c<stamp>~<i> (JSON nén gzip, base64, chia phần).
import { createHash, timingSafeEqual } from "crypto";
import { gunzipSync } from "zlib";

export type ExportMeta = { v: number; stamp: string; parts: number; at: string; day: string; n: number; sig: string };
export type ExportRow = { ma: string; ma_khac?: string[]; pic?: string | null; [k: string]: unknown };

/** So khoá theo thời gian cố định. MOBILITY_EXPORT_KEY có thể chứa nhiều khoá cách nhau dấu phẩy (để đổi khoá không gián đoạn). */
export function keyOk(header: string | null, env = process.env.MOBILITY_EXPORT_KEY): boolean {
  const got = (header || "").replace(/^Bearer\s+/i, "").trim();
  if (!got || !env) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  const g = h(got);
  return env.split(",").map((k) => k.trim()).filter((k) => k.length >= 24).some((k) => timingSafeEqual(h(k), g));
}

export function decodeParts(parts: string[]): ExportRow[] {
  const rows = JSON.parse(gunzipSync(Buffer.from(parts.join(""), "base64")).toString("utf8"));
  if (!Array.isArray(rows)) throw new Error("Bản xuất không đúng định dạng");
  return rows as ExportRow[];
}

/** Lọc theo mã HĐ (khớp cả mã đã gộp) và PIC. Thứ tự kết quả theo thứ tự mã được hỏi. */
export function filterRows(rows: ExportRow[], opt: { ma?: string[]; pic?: string }): { rows: ExportRow[]; khong_thay: string[] } {
  let out = rows, miss: string[] = [];
  if (opt.ma && opt.ma.length) {
    const idx = new Map<string, ExportRow>();
    rows.forEach((r) => { idx.set(String(r.ma), r); (r.ma_khac || []).forEach((k) => { if (!idx.has(k)) idx.set(k, r); }); });
    const seen = new Set<string>(); out = [];
    for (const k of opt.ma) { const r = idx.get(k); if (!r) { miss.push(k); continue; } if (!seen.has(r.ma)) { seen.add(r.ma); out.push(r); } }
  }
  if (opt.pic) { const p = opt.pic.trim().toLowerCase(); out = out.filter((r) => (p === "_none" ? !r.pic : String(r.pic || "").toLowerCase() === p)); }
  return { rows: out, khong_thay: miss };
}

export const parseCodes = (v: unknown): string[] =>
  [...new Set((Array.isArray(v) ? v : String(v || "").split(/[\s,;]+/)).map((x) => String(x).trim()).filter((x) => /^[\p{L}\p{N}_.\-]{1,80}$/u.test(x)))].slice(0, 20000);
