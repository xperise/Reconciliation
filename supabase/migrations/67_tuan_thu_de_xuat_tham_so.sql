-- =====================================================================
-- 67_tuan_thu_de_xuat_tham_so.sql — Agent đề xuất tham số vào bản nháp, sửa từng dòng
--   • tt_bo_quy_tac.de_xuat_agent: tham số agent đọc từ hợp đồng (để so với bản nháp đang sửa).
--   • tt_tham_so_nhat_ky: mọi thay đổi tham số bản nháp (agent đề xuất, người sửa, chấp nhận):
--     đường dẫn, giá trị cũ, giá trị mới, người, lý do (không bắt buộc), thời điểm.
--   • Additive. Chạy SAU 66_tuan_thu_bo_qua_o_tu_sua.sql.
-- =====================================================================

alter table tt_bo_quy_tac add column if not exists de_xuat_agent jsonb null;

create table if not exists tt_tham_so_nhat_ky (
  id          bigserial primary key,
  org_id      uuid not null references tt_to_chuc(id),
  hop_dong_id uuid not null references tt_hop_dong(id) on delete cascade,
  duong_dan   text not null,
  gia_tri_cu  jsonb null,
  gia_tri_moi jsonb null,
  nguon       text not null check (nguon in ('agent','nguoi_sua','chap_nhan_agent')),
  ly_do       text null,
  nguoi_email text null,
  luc         timestamptz not null default now()
);

create index if not exists tt_tham_so_nhat_ky_hd_idx on tt_tham_so_nhat_ky (hop_dong_id, luc desc);
alter table tt_tham_so_nhat_ky enable row level security;
drop policy if exists tt_tham_so_nhat_ky_org on tt_tham_so_nhat_ky;
create policy tt_tham_so_nhat_ky_org on tt_tham_so_nhat_ky
  for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
