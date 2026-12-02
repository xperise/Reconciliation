-- =====================================================================
-- 84_tuan_thu_chuoi_doi_tham_so.sql — Đổi tham số duyệt theo cấp
--   • tt_quorum_loai.cap: các cấp duyệt của từng loại thay đổi (trống = đường cũ theo phòng).
--   • tt_sua_doi.cap_cho, tong_cap: cấp hiện tại và tổng cấp của đề xuất.
--   • tt_sua_doi_duyet: khoá chính đổi thành duyet_id; thêm cấp; một người chỉ đồng ý một lần ở mỗi cấp.
-- Dữ liệu đang có: cấp = 0 (đường cũ theo phòng). Chạy SAU 83_tuan_thu_chuoi_agent_chung.sql.
-- =====================================================================

alter table tt_quorum_loai add column if not exists cap jsonb not null default '[]'::jsonb;

alter table tt_sua_doi add column if not exists cap_cho int not null default 1;
alter table tt_sua_doi add column if not exists tong_cap int not null default 0;

alter table tt_sua_doi_duyet add column if not exists cap int not null default 0;
alter table tt_sua_doi_duyet add column if not exists duyet_id bigserial;
alter table tt_sua_doi_duyet drop constraint if exists tt_sua_doi_duyet_pkey;
alter table tt_sua_doi_duyet add primary key (duyet_id);

create unique index if not exists tt_sua_doi_duyet_chuoi_uq
  on tt_sua_doi_duyet (sua_doi_id, cap, nguoi) where cap > 0 and nguoi is not null;
