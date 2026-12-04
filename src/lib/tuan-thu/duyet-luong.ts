import { cache } from 'react';
import { supabaseAdmin } from '@/lib/supabase/admin';

/**
 * Tiện ích chung cho luồng duyệt theo cấp (đề xuất sửa quy tắc, agent dùng chung, đổi tham số, quy tắc chung).
 * Luật thuần (cấp trước, không duyệt hai cấp liên tiếp) ở `quy-tac-chung.ts`: `capCanDuyetTruoc`, `xetCapLienTiep`.
 */

/** Id người dùng từ danh sách email (bảng ghi duyệt cũ lưu email). */
export async function idTheoEmail(emails: (string | null | undefined)[]): Promise<string[]> {
  const ds = Array.from(new Set(emails.filter(Boolean) as string[]));
  if (!ds.length) return [];
  const nho = await napEmail(ds);
  return ds.map((e) => nho.get(e)).filter(Boolean) as string[];
}

/** Email → id (email không có tài khoản thì không có trong Map), một truy vấn cho cả danh sách. */
export async function mapIdTheoEmail(emails: (string | null | undefined)[]): Promise<Map<string, string>> {
  const ds = Array.from(new Set(emails.filter(Boolean) as string[]));
  const nho = await napEmail(ds);
  const out = new Map<string, string>();
  for (const e of ds) { const id = nho.get(e); if (id) out.set(e, id); }
  return out;
}

async function napEmail(ds: string[]): Promise<Map<string, string | null>> {
  const nho = boNhoEmail();
  const thieu = ds.filter((e) => !nho.has(e));
  if (thieu.length) {
    const { data } = await supabaseAdmin().from('profiles').select('id, email').in('email', thieu);
    for (const e of thieu) nho.set(e, null);
    for (const p of (data ?? []) as any[]) if (p.email) nho.set(p.email, p.id);
  }
  return nho;
}

/** Bộ nhớ email → id cho một lượt dựng trang (React `cache`); ngoài lượt dựng trang mỗi lần gọi là bộ nhớ mới. */
const boNhoEmail = cache(() => new Map<string, string | null>());

/** Ghi một dòng; cột mới (migration chưa chạy) gây lỗi thì ghi lại không có các cột đó. */
export async function chenCoDuPhong(bang: string, dong: Record<string, unknown>, cotMoi: string[]): Promise<{ error: { message: string } | null }> {
  const sb = supabaseAdmin();
  const { error } = await sb.from(bang).insert(dong);
  if (!error || !cotMoi.some((c) => error.message.includes(c))) return { error };
  const bot = { ...dong };
  for (const c of cotMoi) delete bot[c];
  return sb.from(bang).insert(bot);
}

export const CAN_SQL_95 = 'Cần chạy SQL 95 (95_tuan_thu_tra_ve_luong_chung.sql) trên Supabase.';

/**
 * Người này có duyệt được cấp hiện tại không (để hiện nút / Việc của tôi), theo cùng luật với lúc quyết định:
 * thuộc người duyệt của cấp (hoặc admin), không phải người đề xuất, không duyệt hai cấp liên tiếp.
 * `dongYCuaCap(so)` trả id những người đã đồng ý ở cấp `so`. Trả thêm số cấp trước để hiện nút "Trả về cấp trước".
 */
export async function xetNguoiDuyetCap(
  org: string, n: { id: string; laAdmin: boolean; quyen?: string[] },
  dsCap: { so: number; can?: boolean; loai?: string; gia_tri?: string }[], capCho: number, nguoiDeXuatId: string | null | undefined,
  dongYCuaCap: (so: number) => Promise<string[]> | string[],
): Promise<{ choPhep: boolean; capTruoc: number | null }> {
  const { capCanDuyetTruoc, xetCapLienTiep } = await import('./quy-tac-chung');
  const { nguoiCuaCap } = await import('./nguoi-ngung');
  const cap = dsCap.find((c) => c.so === capCho);
  if (!cap || nguoiDeXuatId === n.id) return { choPhep: false, capTruoc: null };
  const truoc = capCanDuyetTruoc(dsCap, capCho);
  const daTruoc = truoc ? await dongYCuaCap(truoc.so) : [];
  const laAdmin = n.laAdmin || (n.quyen ?? []).includes('quan_tri');
  const x = xetCapLienTiep((await nguoiCuaCap(org, cap)).ds, nguoiDeXuatId, daTruoc, n.id, laAdmin);
  return { choPhep: x.choPhep, capTruoc: truoc?.so ?? null };
}
