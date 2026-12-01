import { supabaseAdmin } from '@/lib/supabase/admin';
import { danhSachCongTyAdmin } from '@/lib/tuan-thu/corporate-api';

/**
 * Đồng bộ master data khách hàng MLX từ admin (tên, MST, địa chỉ).
 * Chỉ ghi các trường admin có giá trị. Các trường khác (chiết khấu, tên viết tắt, mã khách nội bộ...) giữ nguyên.
 * Khớp dòng: theo MST trước, rồi theo tên đã chuẩn hoá (không phân biệt hoa thường, bỏ khoảng trắng thừa).
 */
export async function dongBoMasterDataMlx(): Promise<{ tong: number; them: number; cap_nhat: number; bo_qua: number }> {
  const sb = supabaseAdmin();
  const cty = await danhSachCongTyAdmin('');
  const { data: hien } = await sb.from('mlx_customers').select('id, ten_cong_ty, mst');
  const theoMst = new Map<string, string>(), theoTen = new Map<string, string>();
  for (const r of (hien ?? []) as any[]) {
    if (r.mst) theoMst.set(String(r.mst).replace(/\s/g, ''), r.id);
    theoTen.set(String(r.ten_cong_ty ?? '').replace(/\s+/g, ' ').trim().toLowerCase(), r.id);
  }
  let them = 0, capNhat = 0, boQua = 0;
  for (const c of cty) {
    if (!c.ten) { boQua++; continue; }
    const mst = c.mst?.replace(/\s/g, '') ?? '';
    const tenKey = c.ten.replace(/\s+/g, ' ').trim().toLowerCase();
    const id = (mst && theoMst.get(mst)) || theoTen.get(tenKey);
    const capNhatDong: Record<string, string> = { ten_cong_ty: c.ten };
    if (mst) capNhatDong.mst = mst;
    if (c.dia_chi) capNhatDong.dia_chi = c.dia_chi;
    if (id) {
      const { error } = await sb.from('mlx_customers').update({ ...capNhatDong, updated_at: new Date().toISOString() }).eq('id', id);
      if (!error) capNhat++; else boQua++;
    } else {
      const { error } = await sb.from('mlx_customers').insert({ ...capNhatDong, ten_viet_tat: c.ten_hien_thi ?? '', dia_chi: c.dia_chi ?? '', mst: mst });
      if (!error) them++; else boQua++;
    }
  }
  return { tong: cty.length, them, cap_nhat: capNhat, bo_qua: boQua };
}
