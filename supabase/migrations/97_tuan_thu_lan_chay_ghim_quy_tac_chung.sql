-- =====================================================================
-- 97 · Tuân thủ · Lần chạy ghim phiên bản quy tắc chung lúc tạo
--   tt_lan_chay.quy_tac_chung_ghim: [{ ma, chung_id, phien_ban }] — các quy tắc của khách đang kế thừa bộ chung
--   tại thời điểm tạo lần chạy. Để truy vết: bản chung đổi sau đó thì trang lần chạy cho thấy lần chạy
--   này được kiểm theo bản nào. Lần chạy tạo trước SQL 97 để trống.
-- Chạy SAU 96_tuan_thu_xoa_quy_tac_theo_chinh_sach.sql.
-- =====================================================================
alter table tt_lan_chay add column if not exists quy_tac_chung_ghim jsonb null;
