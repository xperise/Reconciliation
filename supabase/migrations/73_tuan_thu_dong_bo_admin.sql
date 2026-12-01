-- =====================================================================
-- 73_tuan_thu_dong_bo_admin.sql — Đồng bộ tự động từ admin và Beautiful
--   • tt_hop_dong.admin_dong_bo_luc: lúc lấy hợp đồng từ admin lần cuối.
--   • tt_statement_trang_thai: trạng thái lấy statement theo (khách, kỳ, dịch vụ):
--     du | thieu | dang_lay, kèm các khoảng ngày lỗi. Dùng để báo lỗi theo từng khách.
-- Chạy SAU 72_tuan_thu_corporate_id.sql.
-- =====================================================================

alter table tt_hop_dong add column if not exists admin_dong_bo_luc timestamptz null;

create table if not exists tt_statement_trang_thai (
  org_id        uuid not null references tt_to_chuc(id),
  hop_dong_id   uuid not null references tt_hop_dong(id) on delete cascade,
  ky            text not null check (ky ~ '^\d{4}-\d{2}$'),
  dich_vu       text not null check (dich_vu in ('hotel','flight','be','taxi')),
  trang_thai    text not null check (trang_thai in ('dang_lay','du','thieu')),
  khoang_loi    jsonb not null default '[]'::jsonb,
  loi_cuoi      text null,
  so_dong       int not null default 0,
  cap_nhat_luc  timestamptz not null default now(),
  primary key (org_id, hop_dong_id, ky, dich_vu)
);

alter table tt_statement_trang_thai enable row level security;
drop policy if exists tt_statement_trang_thai_org on tt_statement_trang_thai;
create policy tt_statement_trang_thai_org on tt_statement_trang_thai for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
