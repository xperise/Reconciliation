-- =====================================================================
-- 98 · Tuân thủ: chuỗi duyệt của mọi chính sách tối đa 4 cấp (trước là 3).
--   • tt_chinh_sach_quy_tac.so_cap: 0–4.
--   • tt_lan_chay.buoc: nhận trạng thái chờ cho_nhom_<k> (chuỗi duyệt bảng kê không đúng hai cấp dùng tên này;
--     ràng buộc gốc ở SQL 38 chỉ có cho_ke_toan / cho_ceo nên chuỗi 3–4 cấp bị chặn khi chuyển bước).
--   Các chuỗi khác (đổi tham số, agent chung, quy tắc chung, bảng kê) lưu dạng jsonb, không có ràng buộc số cấp.
-- Additive, chạy lại được. Chạy SAU 97_tuan_thu_lan_chay_ghim_quy_tac_chung.sql.
-- =====================================================================

alter table tt_chinh_sach_quy_tac drop constraint if exists tt_chinh_sach_quy_tac_so_cap_check;
alter table tt_chinh_sach_quy_tac add constraint tt_chinh_sach_quy_tac_so_cap_check check (so_cap between 0 and 4);

alter table tt_lan_chay drop constraint if exists tt_lan_chay_buoc_check;
alter table tt_lan_chay add constraint tt_lan_chay_buoc_check
  check (buoc in ('cho_ke_toan', 'cho_scope', 'cho_ceo', 'da_gui', 'huy') or buoc ~ '^cho_nhom_[0-9]+$') not valid;
