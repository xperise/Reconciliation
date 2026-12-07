-- =====================================================================
-- 101_tuan_thu_ai_dat_cau_hinh.sql — Ai được bấm "Đặt lên Beautiful" / "Đặt lên Admin"
--   • tt_chinh_sach_dat_cau_hinh: theo nơi (beautiful | admin), mặc định (hop_dong_id trống) hoặc riêng từng khách
--     (khách riêng thắng mặc định); người được bấm là một phòng hoặc một người. Admin luôn bấm được.
--     Không có chính sách nào cho nơi đó → chỉ admin và người có quyền quản trị.
--   • tt_cau_hinh_nhat_ky.loai nhận thêm 'day_admin' (mỗi lần ghi lên admin: các lệnh đã gửi, kết quả / lỗi, giá trị cũ).
--   • Không bắt buộc đã có tt_to_chuc (SQL 50): org_id không khoá ngoại; RLS tạo khi có tt_nguoi_to_chuc (SQL 51).
--   • Additive. Chạy SAU 100_tuan_thu_cau_hinh_beautiful.sql.
-- =====================================================================

create table if not exists tt_chinh_sach_dat_cau_hinh (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null,
  noi           text not null check (noi in ('beautiful','admin')),
  hop_dong_id   uuid null references tt_hop_dong(id) on delete cascade,
  nguoi_loai    text not null check (nguoi_loai in ('phong','nguoi')),
  nguoi_gia_tri text not null,
  created_at    timestamptz not null default now()
);
create index if not exists tt_chinh_sach_dat_cau_hinh_org_idx on tt_chinh_sach_dat_cau_hinh (org_id, noi);
alter table tt_chinh_sach_dat_cau_hinh enable row level security;
-- Chính sách RLS theo tổ chức chỉ tạo khi đã có tt_nguoi_to_chuc (SQL 51); app ghi bằng service role nên không phụ thuộc.
do $$ begin
  if to_regclass('public.tt_nguoi_to_chuc') is not null then
    execute 'drop policy if exists tt_chinh_sach_dat_cau_hinh_org on tt_chinh_sach_dat_cau_hinh';
    execute 'create policy tt_chinh_sach_dat_cau_hinh_org on tt_chinh_sach_dat_cau_hinh for all to authenticated
      using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
      with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))';
  end if;
end $$;

alter table tt_cau_hinh_nhat_ky drop constraint if exists tt_cau_hinh_nhat_ky_loai_check;
alter table tt_cau_hinh_nhat_ky add constraint tt_cau_hinh_nhat_ky_loai_check check (loai in ('sua','bo_sua','day_beautiful','day_admin'));
