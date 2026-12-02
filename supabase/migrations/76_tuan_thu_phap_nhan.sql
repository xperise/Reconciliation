-- =====================================================================
-- 76_tuan_thu_phap_nhan.sql — Pháp nhân của khách (chỉ để quản lý thông tin)
--   • Một khách = một hợp đồng = một corporate_id. Mọi quy tắc và bảng kê dùng chung cho khách.
--   • Pháp nhân chỉ là danh sách thông tin (tên, MST, địa chỉ, ghi chú). Không ảnh hưởng tính toán, không tạo lần chạy riêng.
-- Chạy SAU 75_tuan_thu_khoi_phuc_doc_treo.sql.
-- =====================================================================

create table if not exists tt_phap_nhan (
  id           bigserial primary key,
  org_id       uuid not null references tt_to_chuc(id),
  hop_dong_id  uuid not null references tt_hop_dong(id) on delete cascade,
  ten          text not null,
  mst          text null,
  dia_chi      text null,
  ghi_chu      text null,
  created_at   timestamptz not null default now()
);

create index if not exists tt_phap_nhan_hd_idx on tt_phap_nhan (hop_dong_id);
alter table tt_phap_nhan enable row level security;
drop policy if exists tt_phap_nhan_org on tt_phap_nhan;
create policy tt_phap_nhan_org on tt_phap_nhan for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
