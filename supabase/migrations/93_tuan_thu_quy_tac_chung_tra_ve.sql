-- =====================================================================
-- 93 · Tuân thủ · Quy tắc chung: Trả về + vòng duyệt
--   • Người duyệt trả về (bắt buộc lý do): về cấp cần duyệt liền trước (cấp đó duyệt lại, sang vòng mới)
--     hoặc về người đề xuất (trang_thai 'tra_ve'; người đề xuất sửa rồi gửi lại từ cấp đầu, vòng mới).
--   • Quyết định ghi theo vòng; một người quyết định một lần mỗi cấp mỗi vòng.
--   • Không ai duyệt hai cấp liên tiếp (kiểm ở app).
-- Chạy SAU 92_tuan_thu_nguoi_ngung.sql.
-- =====================================================================

alter table tt_de_xuat_quy_tac_chung add column if not exists vong int not null default 1;
alter table tt_de_xuat_quy_tac_chung drop constraint if exists tt_de_xuat_quy_tac_chung_trang_thai_check;
alter table tt_de_xuat_quy_tac_chung add constraint tt_de_xuat_quy_tac_chung_trang_thai_check
  check (trang_thai in ('cho','da_duyet','tu_choi','tra_ve'));

alter table tt_de_xuat_quy_tac_chung_duyet add column if not exists vong int not null default 1;
alter table tt_de_xuat_quy_tac_chung_duyet add column if not exists tra_ve_den text null; -- 'cap_truoc' | 'nguoi_de_xuat'
alter table tt_de_xuat_quy_tac_chung_duyet drop constraint if exists tt_de_xuat_quy_tac_chung_duyet_quyet_dinh_check;
alter table tt_de_xuat_quy_tac_chung_duyet add constraint tt_de_xuat_quy_tac_chung_duyet_quyet_dinh_check
  check (quyet_dinh in ('dong_y','khong_dong_y','tra_ve'));
alter table tt_de_xuat_quy_tac_chung_duyet drop constraint if exists tt_de_xuat_quy_tac_chung_duyet_de_xuat_id_cap_nguoi_id_key;
create unique index if not exists tt_de_xuat_quy_tac_chung_duyet_vong_uq
  on tt_de_xuat_quy_tac_chung_duyet (de_xuat_id, vong, cap, nguoi_id);
