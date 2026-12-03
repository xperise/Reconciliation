-- =====================================================================
-- 91_tuan_thu_ra_soat_tu_dong.sql — Agent AI rà soát tự chạy cho lần chạy bảng kê
--   • tt_lan_chay.ra_soat_tu_dong_vong: vòng đã được tự rà soát. Dùng để nhận việc một lần cho mỗi vòng
--     (nhiều người mở cùng lúc không gọi AI trùng). Tải lại raw sang vòng mới thì tự rà soát lại.
-- Chạy SAU 90_tuan_thu_ghim_chuoi_lan_chay.sql.
-- =====================================================================

alter table tt_lan_chay add column if not exists ra_soat_tu_dong_vong int null;
