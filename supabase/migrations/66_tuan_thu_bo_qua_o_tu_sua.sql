-- =====================================================================
-- 66_tuan_thu_bo_qua_o_tu_sua.sql — Bỏ qua xác nhận ô app tự sửa
--   • tt_thay_doi.bo_qua*: kế toán bỏ qua xác nhận một ô (hoặc tất cả) kèm lý do.
--     Ô đã bỏ qua không còn chặn duyệt. Số trong ô giữ nguyên như app đã sửa.
--   • Additive. Mặc định false → hành vi không đổi.
-- Chạy SAU 65_tuan_thu_bo_qua_va_sua_truc_tiep.sql.
-- =====================================================================

alter table tt_thay_doi add column if not exists bo_qua boolean not null default false;
alter table tt_thay_doi add column if not exists bo_qua_ly_do text null;
alter table tt_thay_doi add column if not exists bo_qua_boi uuid null;
alter table tt_thay_doi add column if not exists bo_qua_luc timestamptz null;
