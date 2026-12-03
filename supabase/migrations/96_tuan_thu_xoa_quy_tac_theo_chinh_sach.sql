-- =====================================================================
-- 96 · Tuân thủ · Xoá quy tắc đã kích hoạt đi theo chính sách (chung chính sách với sửa)
--   • tt_de_xuat_quy_tac.hanh_dong: 'sua' (mặc định) | 'xoa' — đề xuất xoá chờ duyệt theo cấp như đề xuất sửa.
--   • ma_quy_tac: chụp mã quy tắc lúc đề xuất (quy tắc bị xoá vẫn đọc được lịch sử đề xuất).
--   • quy_tac_id: bỏ "not null", xoá quy tắc thì giữ đề xuất (set null) thay vì xoá kèm (cascade).
-- Chạy SAU 95_tuan_thu_tra_ve_luong_chung.sql.
-- =====================================================================

alter table tt_de_xuat_quy_tac add column if not exists hanh_dong text not null default 'sua';
alter table tt_de_xuat_quy_tac drop constraint if exists tt_de_xuat_quy_tac_hanh_dong_check;
alter table tt_de_xuat_quy_tac add constraint tt_de_xuat_quy_tac_hanh_dong_check check (hanh_dong in ('sua','xoa'));

alter table tt_de_xuat_quy_tac add column if not exists ma_quy_tac text null;
update tt_de_xuat_quy_tac d set ma_quy_tac = q.ma from tt_quy_tac q where q.id = d.quy_tac_id and d.ma_quy_tac is null;

alter table tt_de_xuat_quy_tac alter column quy_tac_id drop not null;
alter table tt_de_xuat_quy_tac drop constraint if exists tt_de_xuat_quy_tac_quy_tac_id_fkey;
alter table tt_de_xuat_quy_tac add constraint tt_de_xuat_quy_tac_quy_tac_id_fkey
  foreign key (quy_tac_id) references tt_quy_tac(id) on delete set null;
