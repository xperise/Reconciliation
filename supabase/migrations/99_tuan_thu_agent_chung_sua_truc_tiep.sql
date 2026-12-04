-- =====================================================================
-- 99 · Tuân thủ: người được sửa agent dùng chung trực tiếp, không cần duyệt.
--   • tt_agent_chung_chuoi.sua_truc_tiep: [{ loai: 'phong' | 'nguoi', gia_tri }] — phòng / người cụ thể sửa là
--     thành phiên bản mới ngay (vẫn ghi phiên bản, audit, báo admin). Trống = như cũ (chỉ admin sửa trực tiếp).
-- Additive, chạy lại được. Chạy SAU 98_tuan_thu_chuoi_toi_da_4_cap.sql.
-- =====================================================================

alter table tt_agent_chung_chuoi add column if not exists sua_truc_tiep jsonb not null default '[]'::jsonb;
