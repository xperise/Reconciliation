-- =====================================================================
-- 83_tuan_thu_chuoi_agent_chung.sql — Duyệt đề xuất sửa agent dùng chung theo cấp
--   • tt_agent_chung_chuoi: các cấp duyệt của từng agent (không có dòng = admin duyệt như cũ).
--   • tt_agent_chung_de_xuat: thêm cap_cho, tong_cap, vong (cùng cách với đề xuất quy tắc).
--   • tt_agent_chung_duyet: ai đã quyết định ở cấp nào của vòng nào.
-- Chạy SAU 82_tuan_thu_chinh_sach_kich_hoat.sql.
-- =====================================================================

create table if not exists tt_agent_chung_chuoi (
  org_id uuid not null references tt_to_chuc(id),
  ma     text not null,
  cap    jsonb not null default '[]'::jsonb,
  primary key (org_id, ma)
);
alter table tt_agent_chung_chuoi enable row level security;
drop policy if exists tt_agent_chung_chuoi_org on tt_agent_chung_chuoi;
create policy tt_agent_chung_chuoi_org on tt_agent_chung_chuoi for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));

alter table tt_agent_chung_de_xuat add column if not exists cap_cho int not null default 1;
alter table tt_agent_chung_de_xuat add column if not exists tong_cap int not null default 0;
alter table tt_agent_chung_de_xuat add column if not exists vong int not null default 1;

create table if not exists tt_agent_chung_duyet (
  id          bigserial primary key,
  org_id      uuid not null references tt_to_chuc(id),
  de_xuat_id  bigint not null references tt_agent_chung_de_xuat(id) on delete cascade,
  cap         int not null,
  vong        int not null default 1,
  nguoi_duyet text not null,
  quyet_dinh  text not null check (quyet_dinh in ('dong_y','tu_choi','tra_ve')),
  ly_do       text null,
  luc         timestamptz not null default now()
);
create index if not exists tt_agent_chung_duyet_idx on tt_agent_chung_duyet (de_xuat_id);
alter table tt_agent_chung_duyet enable row level security;
drop policy if exists tt_agent_chung_duyet_org on tt_agent_chung_duyet;
create policy tt_agent_chung_duyet_org on tt_agent_chung_duyet for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
