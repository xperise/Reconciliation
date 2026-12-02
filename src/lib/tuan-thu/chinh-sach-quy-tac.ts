/**
 * Chọn chính sách sửa quy tắc áp dụng cho một lần sửa.
 * Thứ tự ưu tiên: người cụ thể hơn phòng (+4); khách cụ thể hơn mặc định (+2); mới tạo hơn (tie-break).
 */
export type ChinhSachQT = {
  id: string;
  nguoi_loai: 'phong' | 'nguoi';
  nguoi_gia_tri: string;
  phong_quy_tac: string;
  hanh_dong: ('them' | 'sua' | 'xoa')[];
  hop_dong_id: string | null;
  so_cap: number;
  created_at?: string;
};

export type NguoiSua = { id: string; phong: string | null };

export function chonChinhSach(
  ds: ChinhSachQT[],
  nguoi: NguoiSua,
  yeuCau: { phongQuyTac: string; hopDongId: string; hanhDong: 'them' | 'sua' | 'xoa' },
): ChinhSachQT | null {
  const khop = ds.filter((c) =>
    c.phong_quy_tac === yeuCau.phongQuyTac &&
    c.hanh_dong.includes(yeuCau.hanhDong) &&
    (c.hop_dong_id === null || c.hop_dong_id === yeuCau.hopDongId) &&
    ((c.nguoi_loai === 'nguoi' && c.nguoi_gia_tri === nguoi.id) || (c.nguoi_loai === 'phong' && nguoi.phong !== null && c.nguoi_gia_tri === nguoi.phong)),
  );
  if (!khop.length) return null;
  const diem = (c: ChinhSachQT) => (c.nguoi_loai === 'nguoi' ? 4 : 0) + (c.hop_dong_id !== null ? 2 : 0);
  return [...khop].sort((a, b) => diem(b) - diem(a) || String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))[0];
}
