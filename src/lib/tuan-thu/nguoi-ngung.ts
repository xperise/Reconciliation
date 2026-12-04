import { cache } from 'react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiDuyetHieuLuc } from './chuyen-viec';

/** Thành viên coi như đã nghỉ: ngưng trong Tuân thủ (SQL 92) hoặc tài khoản Xperise đã khoá. */
export const laNgung = (t: { ngung?: boolean | null; profiles?: { is_active?: boolean | null } | null }) => t.ngung === true || t.profiles?.is_active === false;

/**
 * Người đã ngưng (SQL 92, `tt_thanh_vien.ngung`) trong tổ chức. Chưa chạy SQL 92 hoặc lỗi đọc → tập rỗng
 * (hành vi như cũ). Chỉ chạy phía server.
 */
export const nguoiNgung = cache(async (org: string): Promise<Set<string>> => {
  const ds = await thanhVienToChuc(org);
  return new Set((ds ?? []).filter(laNgung).map((t) => t.user_id));
});

/**
 * Mọi dòng `tt_thanh_vien` của tổ chức (kèm `profiles.is_active`), đọc một lần cho mỗi lượt dựng trang
 * (React `cache`): Việc của tôi xét hàng chục đề xuất, mỗi đề xuất trước đây đọc lại thành viên của phòng.
 * Lỗi đọc → null. Ngoài lượt dựng trang (server action) `cache` không nhớ, mỗi lần gọi đọc mới.
 */
const thanhVienToChuc = cache(async (org: string): Promise<any[] | null> => {
  try {
    const { data, error } = await supabaseAdmin().from('tt_thanh_vien').select('*, profiles(is_active)').eq('org_id', org);
    return error ? null : ((data ?? []) as any[]);
  } catch { return null; }
});

/** Id admin của tổ chức: vai trò admin của ứng dụng (thành viên tổ chức) hoặc có quyền quản trị Tuân thủ. */
export async function idAdminToChuc(org: string): Promise<string[]> {
  return [...await idAdminCache(org)];
}

const idAdminCache = cache(async (org: string): Promise<string[]> => {
  const sb = supabaseAdmin();
  const [{ data: q }, { data: mem }] = await Promise.all([
    sb.from('tt_quyen').select('user_id').eq('org_id', org).eq('quyen', 'quan_tri'),
    sb.from('tt_nguoi_to_chuc').select('user_id').eq('org_id', org),
  ]);
  const quanTri = new Set(((q ?? []) as any[]).map((x) => x.user_id as string));
  const thanhVien = new Set(((mem ?? []) as any[]).map((m) => m.user_id as string));
  const ids = Array.from(new Set([...quanTri, ...thanhVien]));
  if (!ids.length) return [];
  const { data: pf } = await sb.from('profiles').select('id, role, is_active').in('id', ids);
  const ngung = await nguoiNgung(org);
  return ((pf ?? []) as any[])
    .filter((p) => p.is_active !== false && !ngung.has(p.id) && (quanTri.has(p.id) || (p.role === 'admin' && thanhVien.has(p.id))))
    .map((p) => p.id);
});

/** Thành viên đang hoạt động của từng phòng (bỏ người ngưng) — dùng cho chế độ "tất cả" / "đa số". */
export async function thanhVienHoatDongTheoPhong(org: string): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const t of (await thanhVienToChuc(org)) ?? []) if (!laNgung(t)) (out[t.phong_ban] ??= []).push(t.user_id);
  return out;
}

/**
 * Người được duyệt một cấp { loai, gia_tri }: người cụ thể, hoặc thành viên đang hoạt động của phòng.
 * Người ngưng bị bỏ; không còn ai → admin của tổ chức (`veAdmin`).
 */
export async function nguoiCuaCap(org: string, cap: { loai?: string; gia_tri?: string }): Promise<{ ds: string[]; veAdmin: boolean }> {
  let duoc: string[] = [];
  if (cap.loai === 'nguoi') duoc = cap.gia_tri ? [cap.gia_tri] : [];
  else if (cap.gia_tri) {
    duoc = ((await thanhVienToChuc(org)) ?? []).filter((x) => x.phong_ban === cap.gia_tri && !laNgung(x)).map((x) => x.user_id);
  }
  const ngung = await nguoiNgung(org);
  if (duoc.length && duoc.every((u) => !ngung.has(u))) return { ds: duoc, veAdmin: false };
  return nguoiDuyetHieuLuc(duoc, ngung, await idAdminToChuc(org));
}
