import { supabaseAdmin } from '@/lib/supabase/admin';
import { coQuyen, type NguoiTT } from './db';

export type NoiDat = 'beautiful' | 'admin';
export type QuyenDat = { beautiful: boolean; admin: boolean; coBang: boolean };

/**
 * Ai được bấm "Đặt lên Beautiful" / "Đặt lên Admin" cho một hợp đồng (SQL 101, `tt_chinh_sach_dat_cau_hinh`):
 * admin luôn được; chính sách riêng của khách thắng mặc định (theo từng nơi); nơi chưa có chính sách nào → admin + quyền quản trị.
 * Chưa chạy SQL 101 → theo luật mặc định đó (coBang = false).
 */
export async function quyenDatCauHinh(org: string, n: NguoiTT, hopDongId: string): Promise<QuyenDat> {
  const macDinh = n.laAdmin || coQuyen(n, 'quan_tri');
  const { data, error } = await supabaseAdmin().from('tt_chinh_sach_dat_cau_hinh').select('noi, hop_dong_id, nguoi_loai, nguoi_gia_tri')
    .eq('org_id', org).or(`hop_dong_id.eq.${hopDongId},hop_dong_id.is.null`);
  if (error) return { beautiful: macDinh, admin: macDinh, coBang: false };
  const duoc = (noi: NoiDat) => {
    if (n.laAdmin) return true;
    const cua = ((data ?? []) as any[]).filter((c) => c.noi === noi);
    const rieng = cua.filter((c) => c.hop_dong_id === hopDongId);
    const ds = rieng.length ? rieng : cua.filter((c) => c.hop_dong_id === null);
    if (!ds.length) return macDinh;
    return ds.some((c) => (c.nguoi_loai === 'phong' ? c.nguoi_gia_tri === n.phong_ban : c.nguoi_gia_tri === n.id));
  };
  return { beautiful: duoc('beautiful'), admin: duoc('admin'), coBang: true };
}
