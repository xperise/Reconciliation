-- =====================================================================
-- 79_tuan_thu_chinh_sach_quy_tac.sql — Chính sách sửa quy tắc (tab Quy tắc trong Chính sách phê duyệt)
--   • Mỗi chính sách: ai được sửa (phòng hoặc người cụ thể), quy tắc của phòng nào, khách nào (trống = tất cả),
--     hành động (thêm / sửa / xoá), và các cấp duyệt (0 đến 3).
--   • Không có chính sách khớp thì dùng quy định cũ (màn hình Quyền sửa và xoá quy tắc).
-- Chạy SAU 78_tuan_thu_nguoi_dung.sql.
-- =====================================================================

create table if not exists tt_chinh_sach_quy_tac (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references tt_to_chuc(id),
  ten             text not null,
  hop_dong_id     uuid null references tt_hop_dong(id) on delete cascade,
  nguoi_loai      text not null check (nguoi_loai in ('phong','nguoi')),
  nguoi_gia_tri   text not null,
  phong_quy_tac   text not null,
  hanh_dong       text[] not null check (hanh_dong <@ array['them','sua','xoa']::text[] and cardinality(hanh_dong) > 0),
  so_cap          int not null default 0 check (so_cap between 0 and 3),
  cap             jsonb not null default '[]'::jsonb,
  nguoi_tao       text null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists tt_chinh_sach_quy_tac_org_idx on tt_chinh_sach_quy_tac (org_id);
alter table tt_chinh_sach_quy_tac enable row level security;
drop policy if exists tt_chinh_sach_quy_tac_org on tt_chinh_sach_quy_tac;
create policy tt_chinh_sach_quy_tac_org on tt_chinh_sach_quy_tac for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
