-- =====================================================================
-- 81_tuan_thu_de_xuat_gui_lai.sql — Gửi lại đề xuất sau khi bị trả về
--   • vong: lần gửi thứ mấy của đề xuất. Quyết định của vòng cũ không được tính cho vòng mới.
-- Chạy SAU 80_tuan_thu_de_xuat_quy_tac.sql.
-- =====================================================================

alter table tt_de_xuat_quy_tac add column if not exists vong int not null default 1;
alter table tt_de_xuat_quy_tac_duyet add column if not exists vong int not null default 1;
