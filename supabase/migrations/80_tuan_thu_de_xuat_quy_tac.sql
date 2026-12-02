-- =====================================================================
-- 80_tuan_thu_de_xuat_quy_tac.sql — Đề xuất sửa quy tắc, duyệt theo cấp của chính sách
--   • tt_de_xuat_quy_tac: một đề xuất sửa một quy tắc (nội dung mới), theo chính sách đã chọn lúc tạo.
--   • tt_de_xuat_quy_tac_duyet: ai đã quyết định ở cấp nào (đồng ý, từ chối, trả về).
-- Chạy SAU 79_tuan_thu_chinh_sach_quy_tac.sql.
-- =====================================================================

create table if not exists tt_de_xuat_quy_tac (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references tt_to_chuc(id),
  quy_tac_id      uuid not null references tt_quy_tac(id) on delete cascade,
  hop_dong_id     uuid not null references tt_hop_dong(id) on delete cascade,
  nguoi_de_xuat   text not null,
  nguoi_de_xuat_id uuid null,
  noi_dung_moi    text not null,
  gia_tri_moi     text null,
  can_cu_moi      text null,
  chinh_sach_id   uuid null,
  cap_cho         int not null default 1,
  tong_cap        int not null default 0,
  trang_thai      text not null default 'cho_duyet' check (trang_thai in ('cho_duyet','da_duyet','tu_choi','tra_ve')),
  ly_do           text null,
  created_at      timestamptz not null default now(),
  quyet_luc       timestamptz null
);
create index if not exists tt_de_xuat_quy_tac_org_idx on tt_de_xuat_quy_tac (org_id, trang_thai);

create table if not exists tt_de_xuat_quy_tac_duyet (
  id            bigserial primary key,
  org_id        uuid not null references tt_to_chuc(id),
  de_xuat_id    uuid not null references tt_de_xuat_quy_tac(id) on delete cascade,
  cap           int not null,
  nguoi_duyet   text not null,
  quyet_dinh    text not null check (quyet_dinh in ('dong_y','tu_choi','tra_ve')),
  ly_do         text null,
  luc           timestamptz not null default now()
);
create index if not exists tt_de_xuat_quy_tac_duyet_idx on tt_de_xuat_quy_tac_duyet (de_xuat_id);

alter table tt_de_xuat_quy_tac enable row level security;
alter table tt_de_xuat_quy_tac_duyet enable row level security;
drop policy if exists tt_de_xuat_quy_tac_org on tt_de_xuat_quy_tac;
create policy tt_de_xuat_quy_tac_org on tt_de_xuat_quy_tac for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
drop policy if exists tt_de_xuat_quy_tac_duyet_org on tt_de_xuat_quy_tac_duyet;
create policy tt_de_xuat_quy_tac_duyet_org on tt_de_xuat_quy_tac_duyet for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
