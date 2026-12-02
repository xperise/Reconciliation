-- =====================================================================
-- 78_tuan_thu_nguoi_dung.sql — Người dùng trong Tuân thủ: chức vụ và vai trò hệ thống
--   • tt_thanh_vien.chuc_vu: chức vụ (chỉ để hiển thị và chọn người duyệt cấp cao; không cấp quyền).
--   • tt_thanh_vien.vai_tro: Người dùng | Admin | Kế toán (quyền làm việc trong Tuân thủ).
--   • tt_chuc_vu: danh sách chức vụ của tổ chức (tạo mới khi nhập chức vụ chưa có).
-- Chạy SAU 77_tuan_thu_doi_ma_khach.sql.
-- =====================================================================

alter table tt_thanh_vien add column if not exists chuc_vu text null;
alter table tt_thanh_vien add column if not exists vai_tro text not null default 'user';
alter table tt_thanh_vien drop constraint if exists tt_thanh_vien_vai_tro_check;
alter table tt_thanh_vien add constraint tt_thanh_vien_vai_tro_check check (vai_tro in ('user','admin','ke_toan'));

create table if not exists tt_chuc_vu (
  org_id uuid not null references tt_to_chuc(id),
  ten    text not null,
  primary key (org_id, ten)
);

alter table tt_chuc_vu enable row level security;
drop policy if exists tt_chuc_vu_org on tt_chuc_vu;
create policy tt_chuc_vu_org on tt_chuc_vu for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
