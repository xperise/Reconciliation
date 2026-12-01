# Scope: Mobility dashboard (XPAY)

Commit prefix: `Mobility · …`

## File
- App iframe: `public/dashboard/mobility.html` (~4.400 dòng; dòng 117 là base64 ~800KB của Action 7 ngày — grep nhớ lọc dòng dài), `mcc.html`, `lo-trinh-ky-hop-dong.html`
- Khung: `src/components/dashboard/MobilityFrame.tsx`, `MobCostConfig.tsx`
- Lib: `src/lib/dashboard/mobility.ts` (docPath, quyền), `mobPlan.ts`, `cards.ts`
- API: `src/app/api/dashboard/mobility/{state,db,import,cards,ai,mlx-sync,mlx-rename,mlx-reconcile}`; `src/app/api/admin/mob-card-key`
- `src/components/mlx/MobilitySync.tsx` (nằm trong thư mục MLX nhưng thuộc scope này)
- Migration 19, 21

## Logic nghiệp vụ
- **Lưu trữ**
  - `mob_state`: 1 dòng `'main'` JSON (`params, plan, tx, merge, drv…`), có `version` chống ghi đè (PUT lệch version → 409).
  - `mob_db`: tài liệu theo path — `crm/bNN` (khách chia 32 bucket theo `bucketOf`), `cfg/main`, `ref/tep|cv|w7`. Ghi qua RPC `mob_db_update` (merge sâu, `null` = xoá khoá).
  - `mob_company`, `mob_card`: số thẻ/pantoken mã hoá AES-256-GCM bằng env `MOB_CARD_KEY` (`cards.ts`). Chỉ Quản trị/Kế toán xem đầy đủ, mọi lần xem đều ghi nhật ký.
- **Cầu nối:** cuối `mobility.html` có shim thay `window.claude` (db/artifact/cards/downloads) bằng gọi `/api/dashboard/mobility/*`.
- **Tab:** Tổng quan, Top 300, MCC → XPAY, Tiến độ khách hàng, Tiến độ ký HĐ, Tiến độ Active XPAY, Action 7 ngày, Tệp khách hàng mục tiêu, Cập nhật số liệu. Lộ trình 60 tỷ (`zoom`) và `kyhd` đã ẩn, link cũ về `ov`.
- **KPI** (`computeActuals`): GMV, chuyến, thẻ, DN từ `S.tx`, bỏ khách thanh lý (LIQ). DN/thẻ active 30N = số không trùng có giao dịch trong 30 ngày; thẻ/DN = cards30 ÷ cos30.
- **Lộ trình 26/10 → 31/12** (khối `RM`): 3.000 DN, 3 thẻ/DN, 797.680 đ/chuyến, GMV T12 = 60 tỷ; hệ số T7 0,25, CN 0,10. RM ghi đè `S.plan`.
- **Ký HĐ:** lũy kế từ `KY0 = 2026-10-26`; ký trước mốc / không có ngày ký thì không tính. Target theo PIC ở `kyhd.picT`. PIC đã nghỉ = chưa phân công.
- **Phí nền tảng:** % nhập ở hồ sơ khách; phí ước tính = GMV × %. Lọc khách có/không phí ở Nhập liệu và Tổng quan.
- **Hỏi AI** (`ai/route.ts`): server chỉ gọi model qua `goiMoHinh` (dùng chung `src/lib/tuan-thu/ai-provider`). Công cụ (`tim_khach, xem_khach, loc_khach, hoi_chon, de_xuat_ghi, tong_quan`) chạy trong trình duyệt trên dữ liệu đang xem. Ghi chỉ là đề xuất; mốc làm đổi KPI (đồng ý ký, ký PL/HĐ, khởi tạo XPAY) phải người dùng xác nhận.
- **Bắt buộc:** sửa `mobility.html` → tăng `MOBILITY_BUILD` trong `MobilityFrame.tsx` (dạng `YYYYMMDD` + chữ). `mcc.html` / `lo-trinh` có số phiên bản riêng khai trong `mobility.html`.

## Điểm chạm scope khác
- **Travel/Tổng quan:** `src/app/api/dashboard/data/route.ts` đọc `mob_state.tx/merge/plan`; `src/lib/dashboard/ops.ts` (`mobCfg`: giá vốn = GMV × (1 − %CK NCC)). `mobPlan.ts` **chép nguyên khối RM** từ `mobility.html` → đổi lộ trình phải sửa cả hai.
- **Tổng quan · Điều hành:** dòng "Chiết khấu khách hàng" của cột Mobility = rule CK ở `mlx_customers` (đọc trong `api/dashboard/data`) áp trên GMV XPAY theo tháng; Net revenue Mobility trừ khoản này.
- **MLX:** `mlx_customers.ma_hop_dong` = mã khách Mobility. `mlx-sync` (cập nhật tên/MST/địa chỉ, tạo mới), `mlx-rename` (đổi mã, 409 nếu trùng), `mlx-reconcile` (khớp MST rồi tên, mặc định dry-run). Lỗi đồng bộ không được chặn việc ghi Mobility.
- **Khung app:** postMessage `xpay-today` → chuông (`src/app/(app)/bell.tsx`); `xpay-route` / `xpay-go` → `src/app/(app)/dashboard/[[...slug]]/page.tsx`. Quyền phần Mobility: `dbM` trong `src/lib/access.ts`.

## Trạng thái
_Cập nhật: 30/11/2026 · build `20261126d`_
- Mới: đồng bộ Mobility → MLX + đổi mã + đối chiếu (28/11); Hỏi AI, tab MCC → XPAY (26/11); Top 300 (25/11); phí nền tảng (24/11).
- Còn dở / nợ:
  - `api/admin/mob-card-key` là trang **TẠM** — xoá sau khi đã lưu khoá.
  - Tab Lộ trình 60 tỷ, Lộ trình ký HĐ chỉ ẩn, code vẫn còn.
  - Số liệu nền hard-code: `ACT0` (T10), `XPNS`, `KPIA`, `MERGE0` trong `MobilitySync.tsx`.
  - Khối RM trùng giữa `mobPlan.ts` và `mobility.html`.
  - `mlx-reconcile` là route chạy một lần, chưa có chỗ gọi trong UI.
