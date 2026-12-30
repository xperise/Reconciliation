# Scope: Mobility dashboard (XPAY)

Commit prefix: `Mobility · …`

## File
- App iframe: `public/dashboard/mobility.html` (~4.400 dòng; dòng 117 là base64 ~800KB của Action 7 ngày — grep nhớ lọc dòng dài), `mcc.html`, `lo-trinh-ky-hop-dong.html`
- Khung: `src/components/dashboard/MobilityFrame.tsx`, `MobCostConfig.tsx`
- Lib: `src/lib/dashboard/mobility.ts` (docPath, quyền), `mobPlan.ts`, `cards.ts`, `mobTaxi.ts` (Card Core / Uts MCP), `utsMcp.ts` (client MCP dùng chung với Travel), `mobExport.ts` (đọc / lọc bản xuất, kiểm khoá)
- API: `src/app/api/dashboard/mobility/{state,db,import,cards,ai,taxi,export,mlx-sync,mlx-rename,mlx-reconcile}`; cron `src/app/api/cron/mobility-taxi`; `src/app/api/admin/mob-card-key`
- `src/components/mlx/MobilitySync.tsx` (nằm trong thư mục MLX nhưng thuộc scope này)
- Migration 19, 21

## Logic nghiệp vụ
- **Lưu trữ**
  - `mob_state`: 1 dòng `'main'` JSON (`params, plan, tx, merge, drv…`), có `version` chống ghi đè (PUT lệch version → 409).
  - `mob_db`: tài liệu theo path — `crm/bNN` (khách chia 32 bucket theo `bucketOf`), `cfg/main`, `ref/tep|cv|w7`. Ghi qua RPC `mob_db_update` (merge sâu, `null` = xoá khoá).
  - `mob_company`, `mob_card`: số thẻ/pantoken mã hoá AES-256-GCM bằng env `MOB_CARD_KEY` (`cards.ts`). Chỉ Quản trị/Kế toán xem đầy đủ, mọi lần xem đều ghi nhật ký.
- **Cầu nối:** cuối `mobility.html` có shim thay `window.claude` (db/artifact/cards/downloads) bằng gọi `/api/dashboard/mobility/*`.
- **Tab:** Tổng quan, Top 300, MCC → XPAY, Tiến độ khách hàng, Tiến độ ký HĐ, Tiến độ Active XPAY, Action 7 ngày, Tệp khách hàng mục tiêu, Cập nhật số liệu. Lộ trình 60 tỷ (`zoom`) và `kyhd` đã ẩn, link cũ về `ov`.
- **Lấy giao dịch từ hệ thống** — nguồn ưu tiên **Uts MCP** `mobility_statement` khi có env `UTS_MCP_URL` (+ `UTS_MCP_TOKEN`, Bearer): GMV = `amount` (thực thu sau hoàn), ngày = `booking_date` (ngày tiền về); MCP không có mã tài xế và tên in trên thẻ → `boSungCardCore` lấy Card Core cùng khoảng ngày, ghép theo mã giao dịch hoặc biển số + tiền + ngày, điền Mã NV / tên thẻ và gắn mã Card Core (`capture_external_ref`) để bỏ trùng với dữ liệu cũ (không ghép được thì tài xế tính theo biển số); số giao dịch thử `ride_ref_tail` (phần sau `_`), `ride_ref`, `provider_ref`, `ride_id`. MCP lỗi hoặc không khớp số giao dịch → tự lùi về Card Core (ghi chú vào kết quả). Nguồn dự phòng: (Card Core `GET /ops/reports/transactions?product_type=taxi_trip`, env `UTS_CARD_CORE_API_URL`, token phiên dịch vụ `src/lib/uts/admin-session`; tên công ty tra Corporate API theo `corporate_id`). Lấy từ 2 ngày trước giao dịch cuối đến hôm nay. "Số giao dịch" = trường Card Core trùng nhiều nhất với giao dịch đã có (lưu `S.taxiIdField`); có dữ liệu ngày cũ mà khớp < 50% thì dừng, không nhập.
  - **Tự động:** cron `api/cron/mobility-taxi` 6h sáng VN (23:00 UTC, `vercel.json`) gọi `dongBoTaxi()` (`mobTaxi.ts`) ghi thẳng `mob_state` (khoá version, đụng thì đọc lại). Luật lọc + gán mã (`boGanMa`) **chép từ `preview()`/`companyKey()` của `mobility.html`** — đổi một bên phải sửa bên kia. Công ty chưa khớp → mã tạm `XPAY-…`, trang tự gộp theo tên khi mở hoặc gộp tay. Không có giao dịch mới thì không ghi. Trạng thái lần chạy ở `S.taxiSync`, hiện ở đầu tab Cập nhật số liệu. `?from=&to=` để lấy bù.
  - **Tay:** nút "Lấy từ hệ thống" (`taxi/route.ts`) → đi chung `preview()` → `save()` với upload file.
- **KPI** (`computeActuals`): GMV, chuyến, thẻ, DN từ `S.tx`, bỏ khách thanh lý (LIQ). DN/thẻ active 30N = số không trùng có giao dịch trong 30 ngày; thẻ/DN = cards30 ÷ cos30.
- **Lộ trình 26/10 → 31/12** (khối `RM`): 3.000 DN, 3 thẻ/DN, 797.680 đ/chuyến, GMV T12 = 60 tỷ; hệ số T7 0,25, CN 0,10. RM ghi đè `S.plan`.
- **Ký HĐ:** lũy kế từ `KY0 = 2026-10-26`; ký trước mốc / không có ngày ký thì không tính. Target theo PIC ở `kyhd.picT`. PIC đã nghỉ = chưa phân công.
- **Phí nền tảng:** % nhập ở hồ sơ khách; phí ước tính = GMV × %. Lọc khách có/không phí ở Nhập liệu và Tổng quan.
- **Hỏi AI** (`ai/route.ts`): server chỉ gọi model qua `goiMoHinh` (dùng chung `src/lib/uts/ai-provider`). Công cụ (`tim_khach, xem_khach, loc_khach, hoi_chon, de_xuat_ghi, tong_quan`) chạy trong trình duyệt trên dữ liệu đang xem. Ghi chỉ là đề xuất; mốc làm đổi KPI (đồng ý ký, ký PL/HĐ, khởi tạo XPAY) phải người dùng xác nhận.
- **Bản xuất cho hệ thống khác** (KPI Hub…): `mobility.html` (khối `expRun`) tự lưu danh sách khách đã tính (đúng như dashboard hiện, gồm `goi_y`, `viec_can_lam`) vào `mob_db` `export/meta` + `export/c<stamp>~<i>` (gzip + base64, phần ≤ 700 KB). Chỉ ghi khi DBST/CARDST = ok, nội dung đổi (sig), không ghi từ tab mở hôm trước / bảng kê cũ hơn (`sv` = version `mob_state`, shim đặt `window.__MOBVER`), bản do trang mở sau ghi thì chỉ đè khi cũ > 10 phút. Không xuất số thẻ, pantoken, SĐT, email người liên hệ.
  - Cổng `GET|POST /api/dashboard/mobility/export` (chỉ đọc): `Authorization: Bearer <MOBILITY_EXPORT_KEY>` (env Vercel, nhiều khoá cách dấu phẩy, mỗi khoá ≥ 24 ký tự). `?ma=` (khớp cả mã đã gộp `ma_khac`), `?pic=` (`_none` = chưa phân công), `limit/offset`; POST `{ma: [...]}`. Middleware bỏ qua đường này (matcher), mọi kiểm tra nằm ở khoá.
- **Bắt buộc:** sửa `mobility.html` → tăng `MOBILITY_BUILD` trong `MobilityFrame.tsx` (dạng `YYYYMMDD` + chữ). `mcc.html` / `lo-trinh` có số phiên bản riêng khai trong `mobility.html`.

## Điểm chạm scope khác
- **Travel/Tổng quan:** `src/app/api/dashboard/data/route.ts` đọc `mob_state.tx/merge/plan`; `src/lib/dashboard/ops.ts` (`mobCfg`: giá vốn = GMV × (1 − %CK NCC)). `mobPlan.ts` **chép nguyên khối RM** từ `mobility.html` → đổi lộ trình phải sửa cả hai.
- **Tổng quan · Điều hành:** dòng "Chiết khấu khách hàng" của cột Mobility = rule CK ở `mlx_customers` (đọc trong `api/dashboard/data`) áp trên GMV XPAY theo tháng; Net revenue Mobility trừ khoản này.
- **MLX:** `mlx_customers.ma_hop_dong` = mã khách Mobility. `mlx-sync` (cập nhật tên/MST/địa chỉ, tạo mới), `mlx-rename` (đổi mã, 409 nếu trùng), `mlx-reconcile` (khớp MST rồi tên, mặc định dry-run). Lỗi đồng bộ không được chặn việc ghi Mobility.
- **Mã chung `src/lib/uts/`** (trước thuộc Tuân thủ, đã gỡ 17/12/2026): `mobTaxi.ts` import `tokenAdmin` (`admin-session.ts`) và `danhSachCongTyAdmin` (`corporate-api.ts`) — chỉ dùng, không sửa. Cần env `UTS_ACCOUNT_API_URL`, `UTS_ADMIN_SERVICE_EMAIL/PASSWORD`, `UTS_CORPORATE_API_URL`.
- **KPI Hub** (app riêng, repo khác): đọc một chiều qua `/api/dashboard/mobility/export` bằng khoá; đổi tên/kiểu trường trong `expRows` là đổi hợp đồng dữ liệu với KPI Hub → tăng `EXP_VER` và báo bên KPI Hub.
- **xperise (middleware):** thêm `api/dashboard/mobility/export` vào danh sách bỏ qua của `matcher` trong `src/middleware.ts`.
- **Khung app:** postMessage `xpay-today` → chuông (`src/app/(app)/bell.tsx`); `xpay-route` / `xpay-go` → `src/app/(app)/dashboard/[[...slug]]/page.tsx`. Quyền phần Mobility: `dbM` trong `src/lib/access.ts`.

## Trạng thái
_Cập nhật: 30/12/2026 · build `20261230f`_
- Mới 30/12:
  - **Phạm vi xem theo người** (`src/lib/dashboard/mobScope.ts`, chặn ở máy chủ): ngoài nhóm xem tất cả (Long, Vân, anh Dương dannyho@, anh Khải khaivo@; thêm qua `cfg/main.xemTatCa` hoặc env `MOBILITY_ALL_EMAILS`), người đăng nhập chỉ nhận khách mình là PIC chính / BD / CS (khớp email ở Danh sách PIC `cfg/main.team`). `state` GET lọc tx/customers/book/crm0/cs/alias, PUT 403; `db` chỉ đọc crm của mình + cfg, chỉ `update` crm của mình; `cards` lọc theo khách, không nạp / sửa thẻ. Trang hiện dải báo phạm vi, ẩn tab MCC → XPAY và Cập nhật số liệu.
  - **Việc critical hôm nay** ở Dashboard tiến độ: trang chọn ≤ 60 khách giảm GMV 30 ngày / giảm thẻ active (`issuesOf`, `critCands`), `ai-crit/route.ts` cho AI viết 10–20 việc + hạn, lưu `mob_db` `aicrit/<băm email>-<ngày>[-<PIC>]`. Lịch `api/cron/mobility-crit` 6h45 VN (23:45 UTC) tính tín hiệu ở máy chủ (`src/lib/dashboard/mobCrit.ts`, luật chép từ `issuesOf`) và lưu bản cho cả đội + từng PIC `aicrit/auto-<ngày>-<all|PIC>`; GET lấy bản người đó tự bấm, không có thì bản tự chạy. Claude bật thinking. AI lỗi → trang hiện 15 khách tự tính (`critFallback`). Khoá OpenAI trên Vercel hết hạn 30/12 → cần đổi khoá (nên `AI_PROVIDER=anthropic`).
  - **Hồ sơ khách tab "Tổng quan khách"** (`portView`): vấn đề tự phát hiện, việc cần làm (crm `tk`, hạn Critical 2 / High 5 / Normal 7 ngày), chi tiêu 6 tháng, meeting (crm `mtg`, nhập từ artifact Hub Khách Meeting), lịch sử. Bảng **Thẻ phát sinh doanh thu** (`cardFlow`, `cardFlowCard`): từng thẻ (4 số cuối `t[3]`, tên chủ thẻ khớp `CARDD`) theo tháng / tuần, so 30 ngày với 30 ngày trước, tách mất do thẻ ngừng / thẻ đi ít / bù từ thẻ tăng. **Người liên hệ = Phân tích doanh nghiệp (Buying influences)** (`ctBody`, `ctTable`): crm `ct.<id>` thêm `vt` (qd / td / sd / hlv — `tt` cũ đọc là hlv), `pb`, `nv`, `the`, `ah` H/M/L, `tt` G/T/EK/OC, `td` −5…+5, `cbR` + `cb` cờ báo động, `win`, `dg`, `cs` phân vai chăm sóc; bảng tổng quan theo mẫu, hiện ở tab Tổng quan khách + Nhập liệu + Hồ sơ doanh nghiệp.
- Trước đó: bản xuất + cổng API có khoá cho KPI Hub (đẩy 28/12, viết 07/12); sửa lỗi mở hồ sơ bằng link `?kh=` (28/12); PIC BD / PIC CS (nhiều người, trường `bd`/`cs` trong crm) + Status gần nhất (`stt` {t,d,src,by}) — hiện ở danh sách Nhập liệu, đầu hồ sơ khách, sửa trong Phân công; lọc Người phụ trách gồm cả BD/CS (28/12); cron tự lấy + lưu giao dịch taxi từ Card Core mỗi ngày 6h (20/12); nút "Lấy từ hệ thống" (17/12). Env `UTS_CARD_CORE_API_URL` đã đặt trên Vercel. **Chưa xác nhận với API thật** (quyền tài khoản dịch vụ trên Card Core, trường số giao dịch) — xem dòng trạng thái ở tab Cập nhật số liệu sau lần chạy đầu.
- Trước đó: đồng bộ Mobility → MLX + đổi mã + đối chiếu (28/11); Hỏi AI, tab MCC → XPAY (26/11); Top 300 (25/11); phí nền tảng (24/11).
- Còn dở / nợ:
  - `api/admin/mob-card-key` là trang **TẠM** — xoá sau khi đã lưu khoá.
  - Tab Lộ trình 60 tỷ, Lộ trình ký HĐ chỉ ẩn, code vẫn còn. "Dashboard pattern di chuyển" (Tiến độ khách hàng, view `pat`) tạm ẩn 30/12, code vẫn còn.
  - Số liệu nền hard-code: `ACT0` (T10), `XPNS`, `KPIA`, `MERGE0` trong `MobilitySync.tsx`.
  - Khối RM trùng giữa `mobPlan.ts` và `mobility.html`.
  - `mlx-reconcile` là route chạy một lần, chưa có chỗ gọi trong UI.
