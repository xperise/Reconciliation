-- =====================================================================
-- 85_tuan_thu_bo_quyen_quy_tac.sql — Bỏ quyền sửa quy tắc cũ (SQL 68)
--   • Sửa/xoá quy tắc đã kích hoạt: phòng sở hữu quy tắc hoặc admin được tự làm;
--     người khác đi qua chính sách phê duyệt (tab Chính sách phê duyệt).
--   • Xoá bảng tt_quyen_quy_tac. Mất dữ liệu cấu hình cũ là chấp nhận được (chưa dùng thật).
-- Chạy SAU 84_tuan_thu_chuoi_doi_tham_so.sql.
-- =====================================================================

drop table if exists tt_quyen_quy_tac;
