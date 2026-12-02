# Scope: Tuân thủ (Tuân thủ bảng kê)

Commit prefix: `Tuân thủ · …`

## File
- Lõi (thư mục này, chỉ chạy phía server): ~29 file `.ts` — xem `README.md` (một phần đã lỗi thời).
- UI: `src/app/(app)/tuan-thu/**` (agent, cau-hinh, ceo, chay/[id], hop-dong/moi, huong-dan, moi, quy-tac, sua-doi, thanh-vien, viec; `actions.ts`, `actions-agent.ts`)
- API: `src/app/api/tuan-thu/{doc-hop-dong,trich-hop-dong,tep}`, `src/app/api/cron/tuan-thu-tom-tat` (lịch trong `vercel.json`)
- Migration 38–71 (bảng `tt_*`). Migration mới: 72 trở đi.
- Test: `scripts/test-{may-trang-thai,tu-gui,bac-chiet-khau}.cjs` chạy bằng `node`; cần `typescript` cài ở `/tmp/node_modules`; `test-may-trang-thai` chạy từ trong `scripts/`; `test-tu-gui.cjs` đang hard-code đường dẫn `/home/claude/Reconciliation`.

## Logic nghiệp vụ
1. **Hợp đồng** (`tt_hop_dong`, gắn `group_id` → `billing_groups`):
   - `trich-hop-dong.ts`: đọc PDF, điền sẵn form thêm hợp đồng.
   - `doc-hop-dong.ts`: đọc chung → agent từng phòng → bản nháp quy tắc "chờ chốt". Tham số máy có phiên bản (`thamSoHieuLuc` trong `db.ts`); kích hoạt rồi mới dùng.
   - Tham số theo nhiều mốc: chiết khấu KS / vé theo bậc tổng tháng; phí vé theo nhóm hành trình (nội địa, ĐNÁ/ĐBÁ, quốc tế khác); không có bậc → tỷ lệ phẳng.
2. **Lần chạy** (`xu-ly.ts` `xuLyLanChay`): `raw.ts` đọc raw (ô gộp: chữ lấy ô đầu, tiền tính một lần) → `tinh.ts` tự sửa chiết khấu / phí / tổng + nhật ký từng ô → `kiem.ts` cảnh báo kèm số dòng raw → `bang-ke.ts` / `mau-bang-ke.ts` dựng theo mẫu khách → `bao-cao.ts`. Chế độ "đã format" (`bang-ke-doc.ts`) vá ô trên file kế toán tải lên.
3. **Duyệt** (`may-trang-thai.ts`, lõi thuần):
   - Trạng thái `cho_nhom_<k>`; đúng 2 nhóm thì giữ tên cũ `cho_ke_toan` / `cho_ceo`; kết thúc `da_gui`.
   - Bước có mode any / all / quorum, người duyệt cụ thể, `chayKhi` (luon / canh_bao_chan / vuot_nguong / ngoai_le), `yeuCauDuyet`. Hàm: `buocTiep`, `coTheDuyet`, `coTheKiemSoat`, `buocBoQua`, `quorumSuaDoiDat`.
   - `duocTuGui`: thay bước CEO khi khách bật tự gửi + đã kiểm định + không cảnh báo chặn + không ngoại lệ + tổng ≤ ngưỡng.
   - Bỏ qua cảnh báo / ô app tự sửa: bắt buộc lý do, ghi nhật ký + audit; cảnh báo chặn gửi không bỏ qua được.
   - `de-xuat.ts`: đề xuất cho từng bước bằng luật cố định (chưa dùng AI).
4. **Cấu hình** (`cau-hinh.ts`, `cau-hinh-db.ts`, `tt_role`, `tt_buoc_quy_trinh`): mặc định kế toán → demand/supply (chặn, trả về) → CEO; lỗi đọc → `CAU_HINH_MAC_DINH`.
- **Tổ chức & quyền:** `tt_to_chuc`, `tt_nguoi_to_chuc` (`toChucHienTai()` ở `to-chuc-server.ts`); `tt_thanh_vien.phong_ban` = role phòng; `tt_quyen` (quan_tri / kich_hoat / xem_bao_cao); `db.ts`: `nguoiTT`, `batBuoc`, `duocLam` (admin làm thay mọi phòng). Tệp ở `tuan-thu/<org>/…`. Mời thành viên `tt_loi_moi` (chỉ lưu băm mã).
- **Sửa đổi:** `tt_sua_doi`, `tt_sua_doi_duyet`; quorum theo bước (59) và theo loại (`tt_quorum_loai`, 60); loại không cần duyệt áp dụng ngay (65). Quyền sửa/xoá quy tắc theo cấu hình (`quyen-quy-tac.ts`, `tt_quyen_quy_tac`, 68). Nhật ký tham số `tt_tham_so_nhat_ky` (67).
- **Agent:** `agent.ts` (agent phòng, skill có phiên bản `tt_skill`, ghim vào lần chạy — 57); `agent-chung.ts` (ghep_cot / trich_hop_dong / doc_hop_dong trong `tt_agent_chung`, phiên bản 0 = mặc định trong mã; đề xuất sửa 70, ghim phiên bản 71); `cong-cu.ts` (công cụ đọc chạy ngay, công cụ thao tác chờ người xác nhận); `ai-provider.ts` (env `AI_PROVIDER` = openai | anthropic).
- **Khác:** thông báo chuông + email (`thong-bao.ts`); thư viện mẫu / hub (`tt_hub_mau`, 64); báo cáo CEO (`bao-cao-ceo.ts`, `tt_ban_tom_tat`); trang Việc của tôi gom việc chờ theo vai trò.

## Điểm chạm scope khác
- **xperise:** `sendMail` (`@/lib/google/gmail`), `tplBangKe`, `refSubject`, `periodFull`, `signedUrl`, `pushNotify` (`@/lib/notify`), `@/lib/audit`; đọc `billing_groups` (`email_l1`) và `profiles`; bucket `bang-ke` dùng chung (`BUCKET_TT`). Gửi bảng kê ở Tuân thủ **không** ghi `tracking` / `send_log`.
- Khung: nhánh `/tuan-thu` trong `src/app/(app)/{layout,shell}.tsx`, tab `tuanThu` trong `AppTabs.tsx`, `isTuanThuPath` trong `access.ts` (middleware cho qua, quyền kiểm ở trang).
- **Mobility:** `api/dashboard/mobility/ai` dùng `ai-provider.ts` — đổi chữ ký `goiMoHinh` phải giữ tương thích.

## Trạng thái
_Cập nhật: 01/12/2026 · migration mới nhất 74_
- **Lấy công ty & hợp đồng từ admin (đã đối chiếu bằng gọi thật lên production 01/12/2026):**
  - Biến môi trường production: `UTS_ACCOUNT_API_URL=https://api-prod.uts.network`, `UTS_CORPORATE_API_URL=https://api-corporate.uts.network/graphql/v1` (có gạch ngang; `apicorporate…` không tồn tại → "fetch failed"). Staging: `https://api-staging.uts.network`, `https://api-staging-corporate.uts.network/graphql/v1`. Tài khoản dịch vụ phải là admin của đúng môi trường.
  - Cấu trúc thật: `corporates(limit: Int!, last_id, search_value)` trả thẳng danh sách, trang sau dùng `last_id` = id dòng cuối; `corporate(corporate_id: String!)`. Trường: `id display_name company_name company_tax_code company_address company_email company_phone_number status corporate_contract { id effective_date monthly_limit files { url name } }`. Số hợp đồng = `corporate_contract.id`; `effective_date` là mili-giây; admin không có ngày ký (agent đọc từ PDF). Introspection bị chặn.
  - Trạng thái công ty: CREATED / APPROVED / CONFIRMED; công ty đang dùng ở CONFIRMED → lấy cả APPROVED và CONFIRMED (`TRANG_THAI_DA_DUYET`).
  - File PDF ở `files.uts.network`, tải không cần token. Lấy mọi file PDF của hợp đồng (hợp đồng + phụ lục).
  - Nút "Đồng bộ hợp đồng từ admin": tạo tối đa 10 nháp mỗi lượt (không đọc), trình duyệt gọi agent đọc từng hợp đồng. Cron đọc ngay trong giới hạn ~200 giây. Bỏ qua công ty trùng tên pháp nhân / số hợp đồng với hợp đồng chưa liên kết `corporate_id` (báo để liên kết tay).
  - Tạo hợp đồng từ admin: tải PDF trước, lưu file lỗi thì xoá hợp đồng vừa tạo (không để dòng kẹt "đang đọc").
  - Trang hợp đồng (bảng tham số máy) có cột "Thông tin từ Admin" (`cauHinhAdmin` trong `corporate-api.ts`, gọi khi hợp đồng có `corporate_id`): so được thì gắn Khớp / Lệch admin (số hợp đồng, bên mua theo MST, hạn mức tháng, kỳ đối soát D30 / D1530, chiết khấu theo mốc ↔ rebate của gói); admin không có thì ghi "Admin không có" (phí dịch vụ, tài khoản, bên bán, ngày ký, định mức phòng). Cuối bảng thêm mục chỉ có trên admin: hiệu lực, dịch vụ được dùng (`corporate_configuration(input: { corporate_id }) { usable_services }`), thưởng / phạt thanh toán, file hợp đồng. Lỗi admin chỉ hiện ở cột, không làm hỏng trang.
  - Cột "Sheet cấu hình" (`sheet-cau-hinh.ts`, Google Sheet "KPI + Statement", tab statement / rebate / transportation_rebate / statement_date, khoá theo `corporate_id`): so phí dịch vụ (vé nội địa đ/vé; khách sạn sheet tính % nên chỉ so khi một bên = 0), phí vé theo hành trình (nội địa, ĐNÁ/ĐBÁ, Âu/Úc/Mỹ/Canada), chiết khấu theo mốc tách khách sạn / vé (bỏ bậc 0%, mốc cuối ≥ 999.000.000 = "trở lên"); cuối bảng thêm VAT, dịch vụ xe, lịch bảng kê. Dòng bậc chỉ ghi tháng ở dòng đầu nhóm → điền xuống; nhiều nhóm thì lấy tháng mới nhất không sau tháng hiện tại. Cache 5 phút.
    - Đọc: có `TT_GOOGLE_SA_EMAIL` + `TT_GOOGLE_SA_KEY` (tài khoản dịch vụ được chia sẻ quyền xem) → Sheets API; không có → CSV công khai (`export?format=csv&gid=`; tab chưa có gid thì `gviz` theo tên). `TT_SHEET_CAU_HINH_ID`, `TT_SHEET_GID_<TAB>` ghi đè mặc định. gid mặc định: statement 310718339, rebate 1912953715, transportation_rebate 670707253, statement_date 1814608298.
  - Đồng bộ bảng kê từ Beautiful (`statement-map.ts`, đối chiếu dữ liệu thật 01/12/2026): khách sạn dùng thẳng tiền theo khách (`total_amount_vat_excluded`, `vat_amount`; KHÔNG dùng `vat_amout_per_traveler` vì sai), phí dịch vụ và chiết khấu ghi đúng số API (bước tự sửa đưa về hợp đồng và ghi nhật ký → thấy cấu hình sai), số hoá đơn `invNo` ("<Chưa cấp số>" = chưa có), người duyệt `trip_approver_full_names` → `approver_full_names`, thêm cột Nội địa/Quốc tế, ngày check-in/đi, chức danh, địa bàn, corporate_id. KT-08 so theo corporate_id khi dòng có mã, không thì so tên bỏ dấu (tên pháp nhân hoặc tên hiển thị). Bậc chiết khấu chọn bậc cao nhất có "từ" ≤ tổng (đúng cả mốc nối nhau và mốc "đến" bao gồm). Phí khách sạn 0 < x < 1 là tỷ lệ trên chưa VAT. Kiểm thử: `test-chia-booking`, `test-bac-chiet-khau`, `test-dung-khach`. Địa chỉ report: staging `https://gw-staging.uts.network/chat-bot` chạy; `https://gw.uts.network/chat-bot` trả 503 (chưa rõ địa chỉ production).
  - Kỳ bảng kê theo "Statement export mode" của từng khách trên admin: `corporate_export_configs(input: { corporate_id }) { service type }` (HOTEL / FLIGHT; BOOKING_DATE, CHECK_OUT_DATE, có thể CHECK_IN_DATE, DEPARTURE_DATE). Chưa cấu hình → mặc định khách sạn theo ngày trả phòng, vé theo ngày đặt (`NGAY_BANG_KE_MAC_DINH`). Đồng bộ gọi API riêng cho mỗi (dịch vụ, loại ngày) đang có khách dùng (`checkout_date_*`, `departure_date_*`…), khách chỉ nhận dữ liệu đúng loại ngày của mình; khoảng lỗi lưu kèm `loai_ngay`. Raw có cột "Ngày tính kỳ" / "Cách tính kỳ" để DM-01 so đúng ngày. Không đọc được admin thì dừng đồng bộ (không đoán). Kiểm thử: `test-ngay-bang-ke`. 01/12/2026: 17 khách KS theo trả phòng, 1 theo ngày đặt, 30 chưa cấu hình.
  - Quy trình A, giai đoạn 1 (CHỈ XEM TRƯỚC, không ghi gì): `ke-hoach-cau-hinh.ts` (hàm thuần `lapKeHoach`) lập kế hoạch cấu hình Admin + Sheet từ tham số đã chốt; trang hợp đồng có khối "Cấu hình Admin và Sheet"; `GET /api/tuan-thu/ke-hoach-cau-hinh?hd=` tải Excel (`ke-hoach-excel.ts`) đúng tiêu đề + công thức 4 tab sheet để dán vào BẢN SAO sheet. Quy tắc: chỉ thêm vào chỗ trống, khác thì "Xung đột" không ghi đè; mục hợp đồng không quy định → mặc định khi trống, có thì giữ nguyên. Kiểm thử: `test-ke-hoach`.
    - Gói đối soát mặc định dùng chung: DIAMOND (2VhNaziNbzLIwmTZsXnX7esNF72, D1530) 658 khách, GOLD (2VhNXmlQkTbOC5z4hRhEYqaehH3, D30) 172 khách (01/12/2026); chỉ 24 khách có gói riêng (`belongs_to` = corporate_id). Rebate riêng phải tạo gói riêng rồi gán, KHÔNG sửa gói dùng chung.
    - Sheet: phí là giá ĐÃ GỒM VAT (cột chưa VAT = phí / (1 + VAT)); tham số hợp đồng chưa VAT → nhân (1 + VAT), lệch số chẵn nghìn ≤ 2đ thì làm tròn. Cột corporate_id là công thức tra `corporate_name` trong tab extract_corporates; dòng mới chỉ cần đúng tên hiển thị.
    - Giai đoạn 2 (chưa làm): ghi thật vào Admin staging + bản sao sheet, chụp giá trị cũ để hoàn tác, đọc lại xác nhận; production cần cờ bật riêng.
  - `danhSachCongTyAdmin` / `HopDongAdmin` dùng chung với MLX (`src/lib/mlx/admin-sync.ts`): giữ các trường `ten`, `mst`, `dia_chi`, `ten_hien_thi`.
- Mới trước đó: agent dùng chung có skill + phiên bản, đề xuất sửa / duyệt, ghim phiên bản vào bản nháp HĐ và mẫu bảng kê (69–71); quyền sửa/xoá quy tắc theo cấu hình (68); tham số trước kích hoạt (67).
- Còn dở / nợ:
  - `README.md` ghi "chưa có bảng Supabase"; đầu `cau-hinh.ts`, `to-chuc.ts` ghi "chưa nối" — lỗi thời.
  - `to-chuc-server.ts`: phải bỏ dự phòng org mặc định trước khi mở tổ chức thứ hai.
  - `de-xuat.ts`: chưa có agent AI cho đề xuất.
  - `test-tu-gui.cjs`, `test-may-trang-thai.cjs` hard-code đường dẫn (lỗi khi chạy ở máy khác); các script test cần `/tmp/node_modules/typescript`; chưa có lệnh test trong `package.json`.
  - `package-lock.json` lệch `package.json` (thiếu exceljs) nên `npm ci` lỗi; dùng `npm install`.
