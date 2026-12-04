/**
 * Số cấp duyệt tối đa của mọi chuỗi chính sách (duyệt bảng kê, sửa / xoá quy tắc, đổi tham số, agent dùng chung,
 * quy tắc chung). Thuần, dùng được cả phía trình duyệt. Đổi số này là đổi giới hạn ở mọi form và lúc lưu;
 * cột `tt_chinh_sach_quy_tac.so_cap` có ràng buộc DB tương ứng (SQL 98: 0–4).
 */
export const SO_CAP_TOI_DA = 4;
/** [1, 2, …, SO_CAP_TOI_DA] */
export const DS_CAP = Array.from({ length: SO_CAP_TOI_DA }, (_, i) => i + 1);

export const CAN_SQL_98 = 'Cần chạy SQL 98 (98_tuan_thu_chuoi_toi_da_4_cap.sql) trên Supabase để dùng chuỗi duyệt 3–4 cấp.';

/** Lỗi ghi DB → Error dễ hiểu: vướng ràng buộc số cấp / trạng thái chờ cũ (chưa chạy SQL 98) thì báo cần chạy SQL 98. */
export function nemLoiGhi(error: { message: string } | null | undefined): void {
  if (!error) return;
  if (/so_cap_check|tt_lan_chay_buoc_check/.test(error.message)) throw new Error(CAN_SQL_98);
  throw new Error(error.message);
}
