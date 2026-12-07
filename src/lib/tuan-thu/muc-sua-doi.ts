/**
 * Mục được đề xuất sửa đổi sau kích hoạt (thay cho chọn quy tắc 4 phòng — đã bỏ 07/12/2026).
 * `tt_sua_doi.ma_quy_tac` lưu mã mục này. Hàm thuần.
 */
import { giaTriTuThamSo, type NhomThamSo } from './quy-tac-tham-so';

export type MucSuaDoi = { ma: string; ten: string; phong_ban: string; nhom?: NhomThamSo };
export const MUC_SUA_DOI: MucSuaDoi[] = [
  { ma: 'CHIET-KHAU', ten: 'Chiết khấu', phong_ban: 'ke_toan', nhom: 'chiet_khau' },
  { ma: 'PHI', ten: 'Phí dịch vụ', phong_ban: 'ke_toan', nhom: 'phi' },
  { ma: 'TAI-KHOAN', ten: 'Tài khoản nhận tiền', phong_ban: 'ke_toan', nhom: 'tai_khoan' },
  { ma: 'HAN-MUC', ten: 'Hạn mức tháng', phong_ban: 'demand', nhom: 'han_muc' },
  { ma: 'KY', ten: 'Kỳ bảng kê / hạn gửi', phong_ban: 'demand' },
  { ma: 'DINH-MUC', ten: 'Định mức (phòng, vé)', phong_ban: 'demand' },
  { ma: 'DIEU-KHOAN', ten: 'Điều khoản khác', phong_ban: 'ceo' },
];

/** Mô tả giá trị đang áp dụng của một mục, từ tham số máy. */
export function dangApDung(muc: MucSuaDoi, thamSo: any): string | null {
  if (muc.nhom) return giaTriTuThamSo(muc.nhom, thamSo);
  const t = thamSo ?? {};
  if (muc.ma === 'KY') return t.ky?.kieu === 'hai_dot' ? `2 đợt (1–${t.ky.ngay_cat}, ${t.ky.ngay_cat + 1}–cuối tháng)` : '1 kỳ/tháng';
  if (muc.ma === 'DINH-MUC') return (t.dinh_muc_phong ?? []).length ? `${t.dinh_muc_phong.length} nhóm định mức phòng` : 'Không có định mức phòng';
  return null;
}

/** Danh sách cho form đề xuất: mỗi mục kèm giá trị đang áp dụng (dạng giống quy tắc cũ để form dùng lại). */
export function dsMucSuaDoi(thamSo: any) {
  return MUC_SUA_DOI.map((m) => ({ ma: m.ma, noi_dung: m.ten, gia_tri: dangApDung(m, thamSo), phong_ban: m.phong_ban }));
}
