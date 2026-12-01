-- =====================================================================
-- 74_tuan_thu_thu_lai_khoang.sql — Thử lại khoảng ngày lỗi và ghim agent chung theo lần chạy
--   • tt_statement_khoang: dữ liệu đã lọc theo từng khách cho từng khoảng ngày (để làm lại lần chạy
--     mà không gọi lại toàn bộ kỳ). Chỉ lưu dòng của khách đã liên kết.
--   • tt_lan_chay.agent_chung_phien_ban: phiên bản agent dùng chung tại lúc tạo lần chạy.
-- Chạy SAU 73_tuan_thu_dong_bo_admin.sql.
-- =====================================================================

create table if not exists tt_statement_khoang (
  org_id       uuid not null references tt_to_chuc(id),
  hop_dong_id  uuid not null references tt_hop_dong(id) on delete cascade,
  ky           text not null,
  dich_vu      text not null check (dich_vu in ('hotel','flight','be','taxi')),
  tu           bigint not null,
  den          bigint not null,
  so_dong      int not null default 0,
  dong         jsonb not null default '[]'::jsonb,
  luc          timestamptz not null default now(),
  primary key (org_id, hop_dong_id, ky, dich_vu, tu)
);

alter table tt_statement_khoang enable row level security;
drop policy if exists tt_statement_khoang_org on tt_statement_khoang;
create policy tt_statement_khoang_org on tt_statement_khoang for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));

alter table tt_lan_chay add column if not exists agent_chung_phien_ban jsonb not null default '{}'::jsonb;
