-- =====================================================================
-- 88_tuan_thu_quy_tac_chung.sql — Quy tắc chung cho mọi khách (đặc tả hợp nhất, Phần A)
--   • tt_quy_tac_chung: bộ quy tắc chung hiện hành, mỗi mã một dòng, có số phiên bản.
--   • tt_quy_tac_chung_lich_su: mỗi phiên bản đã áp dụng (để xem lại, so khác biệt).
--   • tt_de_xuat_quy_tac_chung (+ _duyet): đề xuất thêm / sửa / sửa nhỏ / bỏ quy tắc chung, duyệt theo cấp.
--     Ai cũng đề xuất được, nhưng chỉ trong phòng (scope) của mình; admin đề xuất cho mọi phòng.
--   • tt_chinh_sach_quy_tac_chung: theo loại thay đổi, cần duyệt hay không và các cấp (tối đa 3).
--     Chưa cấu hình loại nào thì cần admin duyệt.
--   • tt_quy_tac.chung_id / chung_phien_ban: quy tắc của khách kế thừa từ bản chung (nhãn "Chung vX").
--   • tt_quy_tac.canh_bao_chung: bản chung trùng / khác với quy tắc riêng của khách. Giữ bản riêng,
--     phòng sở hữu khi review chọn gộp vào bản chung hay giữ riêng (không tự chuyển).
-- Chạy SAU 87_tuan_thu_duyet_bang_ke_theo_khach.sql.
-- =====================================================================

create table if not exists tt_quy_tac_chung (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references tt_to_chuc(id),
  ma             text not null,
  phong_ban      text not null,
  nhom           text null,
  noi_dung       text not null,
  gia_tri        text null,
  can_cu         text null,
  cach_kiem      text not null default 'head_xem',
  muc_do         text not null default 'giai_trinh',
  phien_ban      int  not null default 1,
  nguoi_cap_nhat text null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (org_id, ma)
);

create table if not exists tt_quy_tac_chung_lich_su (
  id              bigserial primary key,
  org_id          uuid not null references tt_to_chuc(id),
  ma              text not null,
  phien_ban       int  not null,
  hanh_dong       text not null check (hanh_dong in ('them','sua','sua_nho','bo')),
  phong_ban       text not null,
  noi_dung        text null,
  gia_tri         text null,
  can_cu          text null,
  cach_kiem       text null,
  muc_do          text null,
  de_xuat_id      uuid null,
  nguoi           text null,
  ghi_chu         text null,
  luc             timestamptz not null default now()
);
create index if not exists tt_quy_tac_chung_lich_su_ma on tt_quy_tac_chung_lich_su (org_id, ma, phien_ban);

create table if not exists tt_de_xuat_quy_tac_chung (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references tt_to_chuc(id),
  loai              text not null check (loai in ('them','sua','sua_nho','bo')),
  ma                text not null,
  phong_ban         text not null,
  nhom              text null,
  noi_dung          text null,
  gia_tri           text null,
  can_cu            text null,
  cach_kiem         text null,
  muc_do            text null,
  ly_do             text null,
  tu_quy_tac_id     uuid null references tt_quy_tac(id) on delete set null,
  khach_co          jsonb not null default '[]'::jsonb,
  nguoi_de_xuat_id  uuid null,
  nguoi_de_xuat     text null,
  trang_thai        text not null default 'cho' check (trang_thai in ('cho','da_duyet','tu_choi')),
  chuoi             jsonb null,
  cap_cho           int not null default 1,
  tong_cap          int not null default 0,
  ly_do_quyet       text null,
  quyet_luc         timestamptz null,
  created_at        timestamptz not null default now()
);

create table if not exists tt_de_xuat_quy_tac_chung_duyet (
  id          bigserial primary key,
  org_id      uuid not null references tt_to_chuc(id),
  de_xuat_id  uuid not null references tt_de_xuat_quy_tac_chung(id) on delete cascade,
  cap         int  not null,
  nguoi_id    uuid null,
  nguoi_email text null,
  quyet_dinh  text not null check (quyet_dinh in ('dong_y','khong_dong_y')),
  y_kien      text null,
  luc         timestamptz not null default now(),
  unique (de_xuat_id, cap, nguoi_id)
);

create table if not exists tt_chinh_sach_quy_tac_chung (
  org_id      uuid not null references tt_to_chuc(id),
  loai        text not null check (loai in ('them','sua','sua_nho','bo')),
  can_duyet   boolean not null default true,
  cap         jsonb not null default '[]'::jsonb,
  nguoi_luu   text null,
  updated_at  timestamptz not null default now(),
  primary key (org_id, loai)
);

alter table tt_quy_tac add column if not exists chung_id        uuid null references tt_quy_tac_chung(id) on delete set null;
alter table tt_quy_tac add column if not exists chung_phien_ban int  null;
alter table tt_quy_tac add column if not exists canh_bao_chung  jsonb null;

do $$
declare t text;
begin
  foreach t in array array['tt_quy_tac_chung','tt_quy_tac_chung_lich_su','tt_de_xuat_quy_tac_chung','tt_de_xuat_quy_tac_chung_duyet','tt_chinh_sach_quy_tac_chung'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org', t);
    execute format('create policy %I on %I for all to authenticated using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid())) with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))', t || '_org', t);
  end loop;
end $$;
