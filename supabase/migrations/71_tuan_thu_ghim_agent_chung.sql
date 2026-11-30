-- =====================================================================
-- 71_tuan_thu_ghim_agent_chung.sql — Ghi lại phiên bản agent dùng chung đã dùng
--   • tt_bo_quy_tac.agent_chung_phien_ban: {ma: phiên bản} agent đọc hợp đồng đã dùng khi lập bản nháp.
--   • tt_mau_bang_ke.agent_chung_phien_ban: {ma: phiên bản} agent ghép cột đã dùng khi upload mẫu.
--   • Additive. Dữ liệu cũ để trống.
-- Chạy SAU 70_tuan_thu_de_xuat_agent_chung.sql.
-- =====================================================================

alter table tt_bo_quy_tac add column if not exists agent_chung_phien_ban jsonb not null default '{}'::jsonb;
alter table tt_mau_bang_ke add column if not exists agent_chung_phien_ban jsonb not null default '{}'::jsonb;
