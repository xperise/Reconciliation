-- =====================================================================
-- 92 · Tuân thủ · Người dùng ngưng hoạt động (người đã nghỉ)
--   • tt_thanh_vien.ngung: người còn trong danh sách nhưng không làm việc nữa.
--     Không vào được Tuân thủ; việc duyệt được chỉ định đích danh cho họ chuyển về admin
--     (cấp người cụ thể → admin; phòng không còn ai hoạt động → admin; bước bảng kê đích danh → cả phòng của bước).
--   • Admin có nút "Chuyển việc cho…" để thay người này bằng người khác trong mọi chuỗi duyệt và cấu hình.
-- Chạy SAU 91_tuan_thu_ra_soat_tu_dong.sql.
-- =====================================================================

alter table tt_thanh_vien add column if not exists ngung boolean not null default false;
alter table tt_thanh_vien add column if not exists ngung_luc timestamptz null;
