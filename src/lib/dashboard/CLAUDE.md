# Scope: Travel dashboard (Tổng quan · Điều hành · Travel & SaaS · Công nợ)

Commit prefix: `Dashboard · …`

## File
- Trang: `src/app/(app)/dashboard/[[...slug]]/page.tsx`, `dashboard.css`, `ops.css`
- Lib (thư mục này): `calc, ops, overview, views, insight, charts, alias, masterSync, sources, parse, spec, exportTs, routes, util, types, server`
- API `src/app/api/dashboard/`: `nguon` (nạp nguồn + dựng lại GMV/phải trả — lõi), `data`, `nhap` (nhập tay), `congno`, `upload`, `xuat`, `snapshot`, `alert`, `me`
- `src/components/dashboard/{DataTab,SourceUpload}.tsx`, `public/dashboard/templates/*.xlsx`
- Migration 14–18, 22, 30–32, 35–37, 72, 102 (bảng `fin_*`, `fin_src_kh`, `fin_src_ncc`)
- **Không thuộc scope này:** `mobility.ts`, `mobPlan.ts`, `cards.ts`, `api/dashboard/mobility/**` (scope Mobility).
- **Dùng chung với Mobility:** `server.ts` (`guard`, `adminClient`), `calc.ts`, `ops.ts` (`mobCfg`), `routes.ts`, `util.ts`, `types.ts` — giữ tương thích khi sửa.

## Logic nghiệp vụ
- **Đồng bộ từ hệ thống** (`uts.ts`, từ 17/12/2026): bảng kê Hotel / Flight lấy tự động từ API report statement (cùng nguồn MCP Uts `hotel_statement` / `flight_statement`) theo ngày đặt — cron `api/cron/dashboard-uts` 7h sáng (0:00 UTC) (7 ngày gần nhất), nút "Lấy từ hệ thống" ở tab Dữ liệu (`api/dashboard/uts`, chọn khoảng ≤ 62 ngày). Dựng cột như file statement bằng `statement-map.ts` của Tuân thủ + "Email người đặt", đọc bằng `readKhRows` → `ghiKh` (thay theo mã + ngày, như nạp file) → `rebuild`. Ngày lấy lỗi giữ số cũ. Nhật ký `fin_uploads`: ghi dòng "— đang chạy" lúc bắt đầu, cập nhật khi xong / "— LỖI"; tab Dữ liệu hiện lần lấy gần nhất cạnh nút (đang chạy > 10 phút = bị cắt). Log Vercel có tiền tố `[dashboard-uts]`. Biến: `UTS_CHATBOT_API_URL`, `UTS_ACCOUNT_API_URL`, `UTS_ADMIN_SERVICE_EMAIL/_PASSWORD`. Giá vốn từng dòng: trường `cost_amount` của statement (từ 23/12/2026) → `fin_src_kh.gia_von_ht` (migration 102; chưa chạy thì ghi không có cột, báo "cần chạy 102"). Statement không có tên NCC → NCC vẫn lấy từ Performance Dashboard nếu có tải. `ghiKh` + `rebuild` nằm ở `rebuild.ts` (chuyển từ `api/dashboard/nguon`).
- **Uts MCP** (29/12/2026, sửa từ chat Mobility theo yêu cầu): có env `UTS_MCP_URL` (+ `UTS_MCP_TOKEN`) thì `layStatement` lấy `hotel_statement` / `flight_statement` qua MCP (`utsMcp.ts`, từng ngày đặt, 500 dòng/trang; cùng trường như API report, có `cost_amount` = giá vốn) thay API report; không có env thì dùng API như cũ. Cron 29/12 qua API báo HTTP 403 mọi ngày. Env đã đặt trên production 29/12; nhật ký ghi `qua: MCP | API report`, hiện ở dòng "Lần lấy gần nhất".
- **Công nợ phải thu từ Google Drive** (`congNoDrive.ts`, 29/12/2026): cron `api/cron/dashboard-congno` 22h30 giờ VN (15:30 UTC) tải file GOC_CONG_NO trên Drive (`DASH_CONG_NO_FILE_ID`, mặc định `16OXh0CTb57Fn53S2cMUy_IS52FmawRfH`; Excel thì tải thẳng, Google Sheet thì xuất .xlsx) bằng tài khoản dịch vụ (`GOOGLE_SA_EMAIL/KEY` hoặc `TT_GOOGLE_SA_EMAIL/KEY`, file phải chia sẻ quyền xem cho email đó) → `readSource` (như tải tay) → `ghiDm` → `ghiAr` (lô theo khách) → `rebuild`. File chưa đổi (`modifiedTime`) thì bỏ qua; nút "Lấy công nợ ngay" (`api/dashboard/congno-drive`) luôn ghi. Nhật ký `fin_uploads` "Công nợ phải thu từ Google Drive". `ghiDm` / `ghiAr` chuyển từ `api/dashboard/nguon` sang `rebuild.ts`.
- **Nguồn** (`sources.ts` nhận diện theo dòng tiêu đề, không theo tên file): bảng kê KH hotel/flight; đối soát NCC (cột "Bảng kê" = số NCC tính, "Ledger" = số trên bảng kê KH); sổ phải thu (CNO PTHU + danh mục KHACH HANG); Performance Dashboard `.csv` (giá NCC hệ thống). B1 và Be đã bỏ (dựng lại sẽ xoá dòng cũ).
- **GMV** = Tổng thành tiền; thiếu hoặc = 0 mà Thành tiền ≠ 0 → Thành tiền + phí DV − chiết khấu (`gmvOf`).
  - Hiển thị: tổng hợp Travel & SaaS (Điều hành, Tổng hợp) hiện **GMV có chiết khấu** = GMV + dòng "Chiết khấu khách hàng" (`gmvShow`, trường `ckT` của fin_gmv.chiet_khau). Tab Hotel / Flight giữ GMV trừ chiết khấu (`ckT` = 0). Kỳ nào fin_gmv chưa có chiet_khau (chưa dựng lại) thì `facts()` lấy thẳng từ `fin_src_kh` (`ckKh` của `data/route.ts`). Bảng Kết quả bán hàng (Tổng hợp / Hotel / Flight) có cột **Chiết khấu** = `ckB` (chiết khấu bảng kê theo mảng; tab Hotel/Flight chỉ cột này, GMV không cộng). Net revenue và margin không đổi.
- **Giá vốn**, ưu tiên: đối soát NCC → (B1) → giá vốn statement hệ thống (`gia_von_ht`) khi khác giá bán → Performance Dashboard → giá vốn statement bằng giá bán (có thể hệ thống chưa có giá NCC). Booking có cả statement lẫn Performance: Performance chỉ cấp NCC, phải trả tính theo statement. Nguồn hiện "Giá vốn hệ thống (statement)".
  - Đối soát chỉ nối khi tên khách khớp bảng kê.
  - Giá hệ thống quy theo Thành tiền bảng kê ÷ giá bán khi tỷ lệ < 98%; dòng hoàn → giá vốn âm.
  - Booking có dòng bán + hoàn cộng ~0 → giá vốn = 0.
- **Net revenue** = GMV đã có giá vốn − giá vốn − **chiết khấu khách hàng** (`ops.ts`). Chiết khấu chỉ có ở Mobility: `data/route.ts` đọc `mlx_customers.loai_ck / chiet_khau` theo mã HĐ; `facts()` tính bằng `computeDiscount` của MLX trên GMV XPAY của khách trong tháng (SGS dùng tổng chuyến ≥ 700k, cột 6 của `MobDay`), chia về ngày = lũy kế đến ngày − đến hôm trước. Dòng "Chiết khấu khách hàng" ở Điều hành.
- **GMV dự phóng hết tháng** (chỉ kỳ đang chạy, `projGmv` ở `ops.ts`): GMV tới ngày d × (GMV cả tháng trước ÷ GMV tháng trước tới ngày d); tháng trước không có / < 10% cả tháng → GMV ÷ d × số ngày. Dòng ở Điều hành (Hai mảng kinh doanh), cột ở Kết quả bán hàng (Tổng hợp / Hotel / Flight); tiêu đề có tooltip công thức.
- **Phải thu Travel** = GMV bảng kê theo khách × kỳ; đã thu / ngày thu / hoá đơn / đến hạn lấy theo sổ phải thu.
- **Phải trả:** mỗi NCC × kỳ một dòng `fin_ap` (`so_ct` = "DS <kỳ>"); NCC chưa có đối soát → ước tính theo giá hệ thống ("UT <kỳ>"). Đến hạn = cuối kỳ + payment term. Đã trả nhập ở `fin_ap_edit`.
- **Kỳ** `T{MM}.{YYYY}` theo ngày giao dịch trên bảng kê; dòng huỷ/hoàn/đổi ở kỳ sau quy về kỳ của giao dịch đầu tiên của booking.
- **Gộp NCC** (`alias.ts`): `XPERISE_MANUAL` = XPERISE, `XPERISE:<mã>`, khách sạn lẻ; `HNH_MANUAL` = Hồng Ngọc Hà. NCC hotel theo cột Booking source (agoda/agoda_ta → AGODA, vn_travel → VN_TRAVEL).
- **Trùng & nạp lại:** bảng kê thay theo mã + ngày giao dịch; trùng giữa bản xuất (ngày × khách × khách sạn × tiền) giữ bản nạp sau; đối soát chỉ bỏ dòng trùng hệt, nạp lại đúng file thì thay file đó; giá hệ thống theo booking, file mới nhất; sổ phải thu thay theo hoá đơn, lô 500 dòng.
- **Nhận khách:** tên gọi khác ở Master Data (mặc định Sao Thủy = Masterise / Techcombank) → bỏ phiếu theo số hoá đơn → tên miền email người đặt. Tên là MST → hiện tên đầy đủ pháp nhân. Hiển thị gộp theo nhóm đối soát (`grpKey`); công nợ kế toán vẫn theo pháp nhân.
- **Đơn vị:** hiển thị mặc định triệu VND (`util.ts`); DB lưu VND nguyên.

## Điểm chạm scope khác
- **xperise / Master Data:** `masterSync.ts` đọc/ghi `billing_groups`, `customers` (PM, tên khác; thêm khách Travel còn thiếu). `data/route.ts` đọc tracking gửi bảng kê. Migration 33, 34 thuộc xperise.
- **Mã chung `src/lib/uts/`** (trước thuộc Tuân thủ, đã gỡ 17/12/2026): `uts.ts` dùng (chỉ đọc) `statement-loc.ts` (`layKhoang`, `chiaKhoang`, `thuLai`), `admin-session.ts` (`tokenAdmin`), `statement-map.ts` (`khachSanSangRaw`, `veSangRaw`) — đổi chữ ký / tên cột ở đó phải giữ tương thích.
- **Mobility:** `data/route.ts` đọc `mob_state` và gọi `mobEffectivePlan` (`mobPlan.ts`); trang `page.tsx` nhúng `MobilityFrame`. Quyền `dbAll / dbTs / dbM` ở `src/lib/access.ts`.

## Trạng thái
_Cập nhật: 29/12/2026_
- Mới: NCC hotel theo Booking source; sửa 504 khi nạp sổ phải thu; tab Accommodation / Flight; Trip ID; hoàn hủy trong kỳ (cột Ghi chú bảng kê, migration 72; card ở Tổng hợp / Hotel / Flight, tác động margin = phí hủy − tiền hoàn − giá vốn; ở tab Travel & SaaS card nằm ngay dưới Kết quả bán hàng, chú thích định nghĩa Tiền hoàn / Phí hủy / Giá vốn).
- Migration 36 (kết quả nối), 37 (Trip ID), 72 (Ghi chú) và 102 (giá vốn hệ thống) phải chạy tay trên môi trường.
- Còn thiếu từ hệ thống: tên NCC theo booking (phải trả "UT" và chiều NCC vẫn cần Performance Dashboard).
- Còn dở / nợ:
  - Tab Dòng tiền đang ẩn.
  - Phải trả "UT" chỉ là ước tính.
  - Phần quản trị cũ trong `calc.ts` / `views.ts` (hoa hồng, PM, partnership) song song với giao diện mới `ops.ts` / `overview.ts`.
  - Nhánh `feat/ap-uoc-tinh`, `fix/ncc-khach-khop`, `fix/masterise-bang-ke-trung` đã merge — xoá được; `dashboard-quan-tri` là bản đầu, lỗi thời.
