-- =====================================================================
-- 72_dashboard_ghi_chu.sql — Cột "Ghi chú" của bảng kê khách hàng (12/2026)
-- Chạy SAU 71 (migration của scope Tuân thủ đã có). Supabase → SQL Editor → Run. Chạy lại nhiều lần không sao.
-- Ghi chú (vd. "hoàn hủy", "đổi phòng") dùng để nhận diện dòng hoàn / hủy trên dashboard, mục "Hoàn hủy trong kỳ".
-- =====================================================================
alter table fin_src_kh add column if not exists ghi_chu text;
