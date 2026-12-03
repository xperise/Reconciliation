-- =====================================================================
-- 94 · Tuân thủ · Thông tin chung + đối chiếu khi review hợp đồng mới (đặc tả A.7)
--   • tt_thong_tin_chung: giá trị dùng chung cho mọi hợp đồng (thông tin công ty mình: tên, MST, địa chỉ,
--     điện thoại, số tài khoản, ngân hàng; admin thêm được tham số dùng chung khác theo đường dẫn).
--   • tt_doi_chieu_chung: lựa chọn cho từng trường khác nhau của một hợp đồng: dùng giá trị chung /
--     giữ giá trị hợp đồng (riêng) / nhập giá trị khác. Không chặn kích hoạt; trường chưa chọn
--     giữ giá trị hợp đồng và được đánh dấu "chưa xử lý xung đột".
--   • tt_tham_so_nhat_ky.nguon thêm 'doi_chieu_chung'.
-- Chạy SAU 93_tuan_thu_quy_tac_chung_tra_ve.sql.
-- =====================================================================

create table if not exists tt_thong_tin_chung (
  org_id      uuid not null references tt_to_chuc(id),
  duong_dan   text not null,              -- vd. ben_ban.mst, tai_khoan.so
  ten         text not null,
  gia_tri     jsonb null,
  nguoi_sua   text null,
  updated_at  timestamptz not null default now(),
  primary key (org_id, duong_dan)
);

create table if not exists tt_doi_chieu_chung (
  org_id            uuid not null references tt_to_chuc(id),
  hop_dong_id       uuid not null references tt_hop_dong(id) on delete cascade,
  duong_dan         text not null,
  gia_tri_chung     jsonb null,
  gia_tri_hop_dong  jsonb null,
  chon              text not null check (chon in ('chung','rieng','khac')),
  gia_tri_chon      jsonb null,
  nguoi_email       text null,
  luc               timestamptz not null default now(),
  primary key (hop_dong_id, duong_dan)
);
create index if not exists tt_doi_chieu_chung_org_idx on tt_doi_chieu_chung (org_id);

do $$
declare t text;
begin
  foreach t in array array['tt_thong_tin_chung','tt_doi_chieu_chung'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org', t);
    execute format('create policy %I on %I for all to authenticated using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid())) with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))', t || '_org', t);
  end loop;
end $$;

alter table tt_tham_so_nhat_ky drop constraint if exists tt_tham_so_nhat_ky_nguon_check;
alter table tt_tham_so_nhat_ky add constraint tt_tham_so_nhat_ky_nguon_check
  check (nguon in ('agent','nguoi_sua','chap_nhan_agent','doi_chieu_chung'));
