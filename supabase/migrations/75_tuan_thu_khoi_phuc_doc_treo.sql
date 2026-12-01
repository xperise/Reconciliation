-- =====================================================================
-- 75_tuan_thu_khoi_phuc_doc_treo.sql — Hợp đồng đang "Agent đang đọc" quá lâu
--   • Đọc hợp đồng bị dừng giữa chừng (quá thời gian của máy chủ) không ghi được trạng thái lỗi,
--     nên hợp đồng bị kẹt ở "dang_doc". Chuyển các hợp đồng kẹt quá 10 phút sang "loi"
--     để người dùng bấm "Đọc lại".
-- Chạy SAU 74_tuan_thu_thu_lai_khoang.sql.
-- =====================================================================

update tt_hop_dong
   set trang_thai = 'loi',
       loi_doc = 'Đọc bị gián đoạn (quá thời gian). Bấm "Đọc lại" để đọc lại.'
 where trang_thai = 'dang_doc'
   and created_at < now() - interval '10 minutes';
