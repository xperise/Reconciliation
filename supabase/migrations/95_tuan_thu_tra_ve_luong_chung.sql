-- =====================================================================
-- 95 · Tuân thủ · Trả về theo luồng chung cho mọi đề xuất duyệt theo cấp
--   Áp cho đề xuất sửa quy tắc (tt_de_xuat_quy_tac), sửa agent dùng chung (tt_agent_chung_de_xuat)
--   và đổi tham số (tt_sua_doi) — giống quy tắc chung (SQL 93):
--   • Trả về (bắt buộc lý do) về cấp cần duyệt liền trước (duyệt lại, vòng mới) hoặc về người đề xuất
--     (trạng thái 'tra_ve'; người đề xuất sửa rồi gửi lại từ cấp đầu).
--   • Không ai duyệt hai cấp liên tiếp (kiểm ở app).
-- Chạy SAU 94_tuan_thu_thong_tin_chung.sql.
-- =====================================================================

-- Ghi rõ trả về đi đâu
alter table tt_de_xuat_quy_tac_duyet add column if not exists tra_ve_den text null;  -- 'cap_truoc' | 'nguoi_de_xuat'
alter table tt_agent_chung_duyet     add column if not exists tra_ve_den text null;

-- Agent dùng chung: trạng thái trả về (trước đây trả về ghi không được vì thiếu trong check)
alter table tt_agent_chung_de_xuat drop constraint if exists tt_agent_chung_de_xuat_trang_thai_check;
alter table tt_agent_chung_de_xuat add constraint tt_agent_chung_de_xuat_trang_thai_check
  check (trang_thai in ('cho_duyet','duyet','tu_choi','tra_ve'));

-- Đổi tham số: vòng duyệt + trả về
alter table tt_sua_doi add column if not exists vong int not null default 1;
alter table tt_sua_doi drop constraint if exists tt_sua_doi_trang_thai_check;
alter table tt_sua_doi add constraint tt_sua_doi_trang_thai_check
  check (trang_thai in ('cho_duyet','hieu_luc','tu_choi','tra_ve'));
alter table tt_sua_doi_duyet add column if not exists vong int not null default 1;
alter table tt_sua_doi_duyet add column if not exists tra_ve_den text null;
alter table tt_sua_doi_duyet drop constraint if exists tt_sua_doi_duyet_quyet_dinh_check;
alter table tt_sua_doi_duyet add constraint tt_sua_doi_duyet_quyet_dinh_check
  check (quyet_dinh in ('dong_y','khong_dong_y','tra_ve'));
drop index if exists tt_sua_doi_duyet_chuoi_uq;
create unique index if not exists tt_sua_doi_duyet_chuoi_uq
  on tt_sua_doi_duyet (sua_doi_id, vong, cap, nguoi) where cap > 0 and nguoi is not null;
