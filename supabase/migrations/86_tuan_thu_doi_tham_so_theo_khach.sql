-- =====================================================================
-- 86_tuan_thu_doi_tham_so_theo_khach.sql — Đổi tham số: chuỗi duyệt riêng theo khách
--   • tt_quorum_loai_khach: với một khách và một loại thay đổi, đặt riêng "cần duyệt" và các cấp
--     (tối đa 3). Có dòng riêng thì thắng cấu hình mặc định của loại (tt_quorum_loai).
--   • tt_sua_doi.chuoi: chuỗi cấp ghim lúc tạo đề xuất; đổi chính sách sau đó không ảnh hưởng
--     đề xuất đang chờ. Đề xuất cũ (chuoi trống) vẫn đọc chuỗi mặc định của loại.
-- Chạy SAU 85_tuan_thu_bo_quyen_quy_tac.sql.
-- =====================================================================

create table if not exists tt_quorum_loai_khach (
  org_id      uuid not null references tt_to_chuc(id),
  hop_dong_id uuid not null references tt_hop_dong(id) on delete cascade,
  loai        text not null,
  can_duyet   boolean not null default true,
  cap         jsonb not null default '[]'::jsonb,
  nguoi_luu   text null,
  updated_at  timestamptz not null default now(),
  primary key (org_id, hop_dong_id, loai)
);
alter table tt_quorum_loai_khach enable row level security;
drop policy if exists tt_quorum_loai_khach_org on tt_quorum_loai_khach;
create policy tt_quorum_loai_khach_org on tt_quorum_loai_khach for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));

alter table tt_sua_doi add column if not exists chuoi jsonb null;
