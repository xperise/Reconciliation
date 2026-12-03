-- =====================================================================
-- 90_tuan_thu_ghim_chuoi_lan_chay.sql — Ghim chuỗi duyệt bảng kê vào lần chạy lúc tạo
--   • tt_lan_chay.chuoi_duyet: danh sách bước duyệt (mặc định của tổ chức hoặc riêng của khách — SQL 87)
--     tại thời điểm tạo lần chạy. Đổi chính sách sau đó không ảnh hưởng lần chạy đang chờ.
--     Lần chạy tạo trước SQL 90 (chuoi_duyet trống) vẫn theo chuỗi hiện hành.
-- Chạy SAU 89_tuan_thu_quy_tac_chung_sua_truc_tiep.sql.
-- =====================================================================

alter table tt_lan_chay add column if not exists chuoi_duyet jsonb null;
