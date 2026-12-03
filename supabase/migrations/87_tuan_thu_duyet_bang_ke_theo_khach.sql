-- =====================================================================
-- 87_tuan_thu_duyet_bang_ke_theo_khach.sql — Duyệt bảng kê: chuỗi bước riêng theo khách
--   • tt_buoc_quy_trinh_khach: danh sách bước duyệt (tối đa 3 cấp) riêng cho một khách.
--     Có dòng thì thay chuỗi mặc định của tổ chức (tt_buoc_quy_trinh) cho mọi lần chạy của khách đó;
--     các role (phòng) vẫn lấy của tổ chức. Chuỗi riêng không hợp lệ thì app dùng chuỗi mặc định.
--   • buoc: mảng { key, thuTu, nhom, roleKey, mode, ketQua, nguoi, suaDoi, yeuCauDuyet, chayKhi }.
-- Chạy SAU 86_tuan_thu_doi_tham_so_theo_khach.sql.
-- =====================================================================

create table if not exists tt_buoc_quy_trinh_khach (
  org_id      uuid not null references tt_to_chuc(id),
  hop_dong_id uuid not null references tt_hop_dong(id) on delete cascade,
  buoc        jsonb not null default '[]'::jsonb,
  nguoi_luu   text null,
  updated_at  timestamptz not null default now(),
  primary key (org_id, hop_dong_id)
);
alter table tt_buoc_quy_trinh_khach enable row level security;
drop policy if exists tt_buoc_quy_trinh_khach_org on tt_buoc_quy_trinh_khach;
create policy tt_buoc_quy_trinh_khach_org on tt_buoc_quy_trinh_khach for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
