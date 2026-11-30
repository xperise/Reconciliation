-- =====================================================================
-- 70_tuan_thu_de_xuat_agent_chung.sql — Đề xuất sửa skill agent dùng chung, admin duyệt
--   • tt_agent_chung_de_xuat: phòng được phân quyền đề xuất gửi nội dung mới; admin duyệt thì thành phiên bản mới.
-- Chạy SAU 69_tuan_thu_agent_chung.sql.
-- =====================================================================

create table if not exists tt_agent_chung_de_xuat (
  id              bigserial primary key,
  org_id          uuid not null references tt_to_chuc(id),
  ma              text not null,
  noi_dung_moi    text not null,
  ly_do           text not null,
  phong_ban       text not null,
  nguoi_email     text null,
  trang_thai      text not null default 'cho_duyet' check (trang_thai in ('cho_duyet','duyet','tu_choi')),
  ly_do_duyet     text null,
  nguoi_duyet     text null,
  luc             timestamptz not null default now(),
  duyet_luc       timestamptz null
);

create index if not exists tt_agent_chung_de_xuat_idx on tt_agent_chung_de_xuat (org_id, trang_thai, luc desc);
alter table tt_agent_chung_de_xuat enable row level security;
drop policy if exists tt_agent_chung_de_xuat_org on tt_agent_chung_de_xuat;
create policy tt_agent_chung_de_xuat_org on tt_agent_chung_de_xuat for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
