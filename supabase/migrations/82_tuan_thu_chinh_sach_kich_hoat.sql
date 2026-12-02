-- =====================================================================
-- 82_tuan_thu_chinh_sach_kich_hoat.sql — Ai được kích hoạt hợp đồng
--   • Mặc định (hop_dong_id trống) hoặc riêng từng khách. Khách riêng thắng mặc định.
--   • Không có chính sách thì dùng quyền kích hoạt cũ. Admin luôn kích hoạt được.
-- Chạy SAU 81_tuan_thu_de_xuat_gui_lai.sql.
-- =====================================================================

create table if not exists tt_chinh_sach_kich_hoat (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references tt_to_chuc(id),
  hop_dong_id   uuid null references tt_hop_dong(id) on delete cascade,
  nguoi_loai    text not null check (nguoi_loai in ('phong','nguoi')),
  nguoi_gia_tri text not null,
  created_at    timestamptz not null default now()
);
create index if not exists tt_chinh_sach_kich_hoat_org_idx on tt_chinh_sach_kich_hoat (org_id);
alter table tt_chinh_sach_kich_hoat enable row level security;
drop policy if exists tt_chinh_sach_kich_hoat_org on tt_chinh_sach_kich_hoat;
create policy tt_chinh_sach_kich_hoat_org on tt_chinh_sach_kich_hoat for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
