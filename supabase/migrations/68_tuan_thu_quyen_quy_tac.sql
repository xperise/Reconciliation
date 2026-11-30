-- =====================================================================
-- 68_tuan_thu_quyen_quy_tac.sql — Quyền sửa/xoá quy tắc là cấu hình
--   • tt_quyen_quy_tac: theo từng phòng sở hữu quy tắc: được sửa, được xoá, được sửa trường nào,
--     sau kích hoạt thì tự do / qua đề xuất & duyệt / không cho, phòng khác được sửa không, admin có sửa tất cả không.
--   • Không có dòng = mặc định (phòng sở hữu sửa và xoá tự do sau kích hoạt; admin sửa tất cả).
--   • Additive. Chạy SAU 67_tuan_thu_de_xuat_tham_so.sql.
-- =====================================================================

create table if not exists tt_quyen_quy_tac (
  org_id          uuid not null references tt_to_chuc(id),
  phong_ban       text not null,
  cho_sua         boolean not null default true,
  cho_xoa         boolean not null default true,
  truong_sua      text[] not null default '{noi_dung,gia_tri,can_cu}',
  sau_kich_hoat   text not null default 'tu_do' check (sau_kich_hoat in ('tu_do','qua_duyet','khong')),
  phong_khac_sua  text[] not null default '{}',
  admin_tat_ca    boolean not null default true,
  primary key (org_id, phong_ban)
);

alter table tt_quyen_quy_tac enable row level security;
drop policy if exists tt_quyen_quy_tac_org on tt_quyen_quy_tac;
create policy tt_quyen_quy_tac_org on tt_quyen_quy_tac
  for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
