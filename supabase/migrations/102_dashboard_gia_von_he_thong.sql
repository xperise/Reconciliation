-- Dashboard (Travel): giá vốn theo từng dòng bảng kê lấy từ hệ thống (statement API, trường cost_amount)
-- Đồng bộ "Lấy từ hệ thống" ghi vào đây; dựng lại GMV dùng làm giá vốn sau đối soát NCC, trước Performance Dashboard.
alter table fin_src_kh add column if not exists gia_von_ht numeric;  -- null = dòng nạp từ file / hệ thống chưa có giá vốn
