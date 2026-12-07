import { supabaseAdmin } from '@/lib/supabase/admin';
import { giaTriTuThamSo, nhomCuaKhoa, nhomThamSoCua, type NhomThamSo } from './quy-tac-tham-so';

/**
 * Bản nháp: sau khi đổi tham số máy, viết lại cột Giá trị của các quy tắc RIÊNG cùng nhóm (chiết khấu, phí, hạn mức, tài khoản)
 * theo tham số mới. Quy tắc kế thừa bộ chung không đụng. Trả về số quy tắc đã cập nhật.
 */
export async function dongBoGiaTriQuyTac(hopDongId: string, org: string, khoa: string[] | 'tat_ca', thamSo: any, chiId?: string): Promise<number> {
  const sb = supabaseAdmin();
  const nhoms: NhomThamSo[] | null = khoa === 'tat_ca' ? null : nhomCuaKhoa(khoa);
  if (nhoms && !nhoms.length) return 0;
  let q = sb.from('tt_quy_tac').select('id, nhom, noi_dung, gia_tri, chung_id').eq('org_id', org).eq('hop_dong_id', hopDongId);
  if (chiId) q = q.eq('id', chiId);
  const { data } = await q;
  let dem = 0;
  for (const r of (data ?? []) as any[]) {
    if (r.chung_id) continue;
    const g = nhomThamSoCua(r);
    if (!g || (nhoms && !nhoms.includes(g))) continue;
    const gt = giaTriTuThamSo(g, thamSo);
    if (!gt || gt === r.gia_tri) continue;
    const { error } = await sb.from('tt_quy_tac').update({ gia_tri: gt }).eq('id', r.id);
    if (!error) dem++;
  }
  return dem;
}
