-- =====================================================================
-- 100_tuan_thu_cau_hinh_beautiful.sql — Cấu hình Admin và Beautiful: sửa tay cột "Sẽ đặt" và nhật ký đẩy cấu hình
--   • tt_cau_hinh_sua: giá trị người sửa trực tiếp ở cột "Sẽ đặt" (mỗi hợp đồng, mỗi dòng một giá trị).
--     Có dòng ở đây thì kế hoạch dùng giá trị này thay cho giá trị tính từ tham số máy.
--   • tt_cau_hinh_nhat_ky: ai sửa / bỏ sửa dòng nào (giá trị cũ, mới, lý do), ai đẩy cấu hình lên Beautiful
--     (payload gửi đi, kết quả hoặc lỗi trả về).
--   • Không bắt buộc đã có tt_to_chuc (SQL 50): org_id không khoá ngoại; RLS tạo khi có tt_nguoi_to_chuc (SQL 51).
--   • Additive. Chạy SAU 99_tuan_thu_agent_chung_sua_truc_tiep.sql.
-- =====================================================================

create table if not exists tt_cau_hinh_sua (
  org_id      uuid not null,
  hop_dong_id uuid not null references tt_hop_dong(id) on delete cascade,
  khoa        text not null,
  gia_tri     jsonb not null,
  ly_do       text null,
  nguoi_email text null,
  luc         timestamptz not null default now(),
  primary key (hop_dong_id, khoa)
);

create table if not exists tt_cau_hinh_nhat_ky (
  id          bigserial primary key,
  org_id      uuid not null,
  hop_dong_id uuid not null references tt_hop_dong(id) on delete cascade,
  loai        text not null check (loai in ('sua','bo_sua','day_beautiful')),
  khoa        text null,
  gia_tri_cu  jsonb null,
  gia_tri_moi jsonb null,
  ket_qua     jsonb null,
  thanh_cong  boolean null,
  ly_do       text null,
  nguoi_email text null,
  luc         timestamptz not null default now()
);
create index if not exists tt_cau_hinh_nhat_ky_hd_idx on tt_cau_hinh_nhat_ky (hop_dong_id, luc desc);

alter table tt_cau_hinh_sua enable row level security;
-- Chính sách RLS theo tổ chức chỉ tạo khi đã có tt_nguoi_to_chuc (SQL 51); app ghi bằng service role nên không phụ thuộc.
do $$ begin
  if to_regclass('public.tt_nguoi_to_chuc') is not null then
    execute 'drop policy if exists tt_cau_hinh_sua_org on tt_cau_hinh_sua';
    execute 'create policy tt_cau_hinh_sua_org on tt_cau_hinh_sua for all to authenticated
      using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
      with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))';
  end if;
end $$;

alter table tt_cau_hinh_nhat_ky enable row level security;
-- Chính sách RLS theo tổ chức chỉ tạo khi đã có tt_nguoi_to_chuc (SQL 51); app ghi bằng service role nên không phụ thuộc.
do $$ begin
  if to_regclass('public.tt_nguoi_to_chuc') is not null then
    execute 'drop policy if exists tt_cau_hinh_nhat_ky_org on tt_cau_hinh_nhat_ky';
    execute 'create policy tt_cau_hinh_nhat_ky_org on tt_cau_hinh_nhat_ky for all to authenticated
      using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
      with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))';
  end if;
end $$;
