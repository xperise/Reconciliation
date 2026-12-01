-- =====================================================================
-- 72_tuan_thu_corporate_id.sql — Liên kết hợp đồng trên system t với corporate_id trên admin
--   • tt_hop_dong.corporate_id: ID công ty trên admin (tham số corporate_id của trang Corporate Detail).
--     Dùng để lọc dữ liệu statement của đúng khách. Để trống = chưa liên kết.
--   • Mỗi corporate_id chỉ liên kết với một hợp đồng trong một tổ chức.
--   • Additive. Chạy SAU 71_tuan_thu_ghim_agent_chung.sql.
-- =====================================================================

alter table tt_hop_dong add column if not exists corporate_id text null;

create unique index if not exists tt_hop_dong_corporate_id_uq
  on tt_hop_dong (org_id, corporate_id) where corporate_id is not null;
