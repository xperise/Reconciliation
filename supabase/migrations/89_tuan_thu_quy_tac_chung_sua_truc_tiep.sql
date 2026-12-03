-- =====================================================================
-- 89_tuan_thu_quy_tac_chung_sua_truc_tiep.sql — Quy tắc chung: người được sửa trực tiếp theo loại thay đổi (đặc tả A.6)
--   • tt_chinh_sach_quy_tac_chung.sua_truc_tiep: danh sách [{ loai: 'phong' | 'nguoi', gia_tri }].
--     Người khớp danh sách gửi thay đổi thì có hiệu lực ngay (không qua chuỗi duyệt), vẫn ghi phiên bản và nhật ký.
--     Vẫn chỉ trong phòng của mình (admin mọi phòng).
-- Chạy SAU 88_tuan_thu_quy_tac_chung.sql.
-- =====================================================================

alter table tt_chinh_sach_quy_tac_chung add column if not exists sua_truc_tiep jsonb not null default '[]'::jsonb;
