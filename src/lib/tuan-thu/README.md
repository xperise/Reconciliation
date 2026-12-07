# Tuân thủ bảng kê — lõi xử lý

Chỉ chạy phía máy chủ (dùng exceljs và Buffer). Dữ liệu ở các bảng `tt_*` trên Supabase (migration 38 trở đi), giao diện ở `src/app/(app)/tuan-thu/**`. Tài liệu đầy đủ, trạng thái và việc còn dở: `CLAUDE.md` cùng thư mục.

## Xử lý bảng kê
- `types.ts`: kiểu dữ liệu dùng chung
- `raw.ts`: đọc file raw khách sạn / vé máy bay; ô gộp: chữ lấy theo ô đầu, tiền chỉ tính một lần
- `tinh.ts`: tự sửa chiết khấu, phí, tổng theo quy tắc, ghi nhật ký từng ô bị sửa; khoảng kỳ; tổng hợp
- `kiem.ts`, `kiem-logic.ts`: chạy quy tắc tự động, trả cảnh báo kèm số dòng raw
- `bang-ke.ts`, `mau-bang-ke.ts`, `bang-ke-doc.ts`, `mau-ai.ts`: dựng bảng kê theo mẫu chuẩn hoặc mẫu riêng của khách; vá bảng kê đã format
- `bao-cao.ts`: báo cáo kiểm tra cho kế toán và CEO
- `xu-ly.ts`: `xuLyLanChay` nối các bước trên cho một lần chạy
- `vcb.ts`: tham số mẫu VCB (dữ liệu thử ban đầu)

Luồng: docRaw(ks) + docRaw(vmb) → tuSua(dong, ts) → kiemTra(...) → taoBangKe(...) + taoBaoCao(...)

## Hợp đồng và đồng bộ
- `trich-hop-dong.ts`, `doc-hop-dong.ts`: đọc PDF hợp đồng, agent từng phòng ra bản nháp quy tắc và tham số
- `corporate-api.ts`, `admin-session.ts`, `khach-tu-admin.ts`: lấy công ty và hợp đồng từ admin
- `statement-sync.ts`, `statement-map.ts`, `statement-loc.ts`: lấy statement từ Beautiful, chia theo khách
- `beautiful-api.ts` / `beautiful-kieu.ts`: điều khoản doanh nghiệp trên Beautiful (kỳ & hoá đơn, phí, chiết khấu; đọc + thêm phiên bản)
- `ke-hoach-cau-hinh.ts` (thuần), `ke-hoach-server.ts`: Quy trình A — cấu hình Admin và Beautiful (Hiện tại / Sẽ đặt, sửa tay có log, đặt lên Beautiful / Admin)
- `quyen-dat-cau-hinh.ts`: ai được bấm Đặt lên Beautiful / Admin (chính sách SQL 101)

## Duyệt và chính sách
- `cau-hinh.ts`, `cau-hinh-db.ts`: chuỗi bước duyệt bảng kê (mặc định của tổ chức, riêng theo khách — SQL 87)
- `may-trang-thai.ts`: máy trạng thái lần chạy (lõi thuần)
- `de-xuat.ts`: đề xuất từng bước theo luật cố định, ghép kết luận agent AI rà soát
- `duyet-cap.ts`, `chinh-sach-quy-tac.ts`, `chuoi-tham-so.ts`: duyệt theo cấp (đề xuất sửa quy tắc, đổi tham số riêng theo khách — SQL 86); `chinh-sach-quy-tac.ts` còn có cảnh báo khi lưu và thử nghiệm chính sách (`canhBaoChinhSach`, `chinhSachKhop`)
- `lich-su.ts`: lịch sử thay đổi của hợp đồng (so trước / sau)
- `quy-tac-chung.ts`: quy tắc chung cho mọi khách (SQL 88): so nội dung, kế thừa khi đọc hợp đồng mới, áp bản chung mới, gợi ý nâng lên chung; trả về / không duyệt hai cấp liên tiếp (`capCanDuyetTruoc`, `xetCapLienTiep`, SQL 93)
- `thong-tin-chung.ts`: thông tin chung và đối chiếu từng trường khi review hợp đồng mới (SQL 94)
- `chuyen-viec.ts` (thuần), `chuyen-viec-db.ts`, `nguoi-ngung.ts`: người đã nghỉ — ngưng, việc về admin, chuyển việc (SQL 92); thành viên tổ chức và admin đọc một lần mỗi lượt dựng trang (React `cache`)
- `ghim-lan-chay.ts`: ghim chuỗi duyệt, skill từng phòng, phiên bản quy tắc chung vào lần chạy lúc tạo (tải tay và đồng bộ tự động; SQL 90 / 57 / 97)
- `xoa-quy-tac.ts`: xoá quy tắc + chặn khi còn lần chạy chưa gửi (dùng cho xoá thẳng và đề xuất xoá đã duyệt; SQL 96)
- `dia-chi-app.ts`: địa chỉ gốc cho đường dẫn trong email (`NEXT_PUBLIC_APP_URL` hoặc request), `ghiLoiEmail`
- `loai-thay-doi.ts`: loại thay đổi tham số mặc định, `damBaoLoaiThayDoi` (tạo cho tổ chức chưa có)
- `quy-tac-tham-so.ts`: thuần — mô tả chữ của nhóm tham số (chiết khấu / phí / hạn mức / tài khoản) từ tham số máy
- `nguoi-kich-hoat.ts`: `nguoiNhanKichHoat` — phòng / người được kích hoạt hợp đồng (để báo khi đọc xong)
- `muc-sua-doi.ts`: thuần — các mục đề xuất sửa đổi sau kích hoạt (thay cho chọn quy tắc), giá trị đang áp dụng
- `so-cap.ts` (thuần): `SO_CAP_TOI_DA` = 4 cấp cho mọi chuỗi chính sách, `nemLoiGhi` (báo cần SQL 98)
- `duyet-luong.ts`: tiện ích luồng duyệt theo cấp dùng chung (đề xuất sửa quy tắc, agent dùng chung, đổi tham số; SQL 95) — `xetNguoiDuyetCap`, `chenCoDuPhong`, `idTheoEmail` / `mapIdTheoEmail` (nhớ email → id trong lượt dựng trang)
- Dữ liệu Việc của tôi (phía UI, chỉ chạy server, đọc gộp): `de-xuat-quy-tac/du-lieu.ts`, `quy-tac-chung/du-lieu.ts` + `bang-de-xuat.tsx`, `agent/du-lieu.ts` (`deXuatAgentChoToi`, `dsDeXuatAgent`), `sua-doi/du-lieu.ts` + `bang-viec.tsx`

## Agent, tổ chức, thông báo
- `agent.ts`, `agent-chung.ts`, `cong-cu.ts`, `ai-provider.ts`: agent phòng, agent dùng chung, công cụ, nhà cung cấp AI
- `to-chuc.ts`, `to-chuc-server.ts`, `db.ts`, `loi-moi.ts`: tổ chức, người dùng, quyền, lời mời
- `thong-bao.ts`, `bao-cao-ceo.ts`, `dinh-kem.ts`: chuông, email, báo cáo CEO

## Kiểm thử
Chạy hết: `npm test` (`scripts/test-tat-ca.cjs`, cần `npm ci`). Chạy lẻ: `node scripts/test-<tên>.cjs`.
