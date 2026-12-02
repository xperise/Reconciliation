-- =====================================================================
-- 77_tuan_thu_doi_ma_khach.sql — Cho phép đổi mã khách, giữ lịch sử mã cũ
--   • tt_hop_dong.ma_khach_cu: danh sách các mã khách đã dùng trước đó (để tra cứu, không dùng để tính toán).
-- Chạy SAU 76_tuan_thu_phap_nhan.sql.
-- =====================================================================

alter table tt_hop_dong add column if not exists ma_khach_cu text[] not null default '{}';
