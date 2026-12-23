# Scope: MLX convert bảng kê

Commit prefix: `MLX · …`

## File
- Lib (thư mục này): `parseRaw, parseBe, config, normalize, matching, aliases, dupes, loaiCk, discount, buildStatement, download, history, masterData, phanLoai, supabase, types`
- UI: `src/components/mlx/{ConverterView,MasterDataGrid,CustomerPicker,HistoryView,MlxNav}.tsx`, `mlx.module.css`
- Trang: `src/app/(app)/mlx/{layout,page}.tsx`, `master-data/`, `lich-su/`
- Migration 11, 12, 16_mlx, 26, 27, 28
- **Không thuộc scope này:** `src/components/mlx/MobilitySync.tsx` (scope Mobility).

## Logic nghiệp vụ
- **Đầu vào** (`parseRaw.ts`), 3 nguồn `XPAY | CMS | BE`:
  - XPAY: file raw, tiêu đề cột ở dòng đầu; cột nhận theo `COLUMNS` (A→O) trong `config.ts`.
  - CMS: bảng kê đã format; đọc tên, mã, MST, địa chỉ, kỳ ("Từ 26/.. Đến 25/..") ở phần đầu file.
  - File master (XPAY có cột "Công ty"): tách theo công ty, bỏ giao dịch Cygnus, kỳ 26 → 25 theo ngày đi thực tế, loại dòng 0đ.
  - Be (`parseBe.ts`): bảng 34 cột song ngữ; gộp dòng cùng Session ID (cước + phụ phí); bỏ dòng REFUND 0đ.
- **Khớp khách** (`matching.ts`): MST → mã HĐ / mã KH / tên viết tắt → tên đầy đủ → khớp một phần (≥ 6 ký tự). Chọn tay được nhớ vào `mlx_alias` (`aliases.ts`). Dòng chưa khớp có thể tạo khách mới ngay.
- **Khách trùng** (`dupes.ts`): gom theo mã HĐ / mã KH / tên chuẩn hoá; nhóm trùng chắc chắn gộp thành 1 bảng kê / khách. Tên trùng chỉ cảnh báo, không chặn lưu.
- **Chiết khấu:**
  - `loaiCk.ts`: nạp bảng phân loại từ file THOP_AR02 vào `mlx_loai_ck`; tra theo mã HĐ → SO_HD_CU → MST (chỉ khi MST có đúng 1 HĐ). `loai_ck` trên master data khách ưu tiên hơn bảng phân loại.
  - `discount.ts`: tính trên tổng cả 3 nguồn — CK4 / CK5 lũy tiến; CK đặc biệt x% phẳng; SGS (cuốc ≥ 700k: 2%, còn lại 8,5%). Chưa có loại CK → 0%.
- **Xuất** (`buildStatement.ts`): sheet "mã - tên" — dòng 1–3 pháp nhân (`ISSUER`), 4–7 tiêu đề / kỳ / khách / địa chỉ (gộp B→M), dòng 9 tiêu đề cột, dữ liệu từ dòng 10, rồi dòng Tổng, bảng tổng hợp (VAT 8%), chữ ký; thêm sheet "Chiết khấu" diễn giải. Tên file `maHD_tên.xlsx`; nhiều file → `Bang_ke_MLX_*.zip` (`download.ts`).
- **Lịch sử / chống trùng** (`history.ts`): SHA-256 từng file raw; `findRelated` tra hash theo **lô 100** (gửi cả trăm hash một URL sẽ lỗi Bad Request) + bản cùng kỳ. `saveStatement` lưu bucket `mlx-bang-ke` + bảng `mlx_statements`, "thay bản cũ" thì xoá bản cũ. Trang Lịch sử đọc view `mlx_statement_periods`.
- **Master data:** lưu qua RPC `mlx_luu_master_data`, chỉ gửi dòng đã đổi / bỏ.
- **Phân loại Travel / Mobility** (`phanLoai.ts`): Mobility = có trong danh sách Tiến độ khách hàng (đọc bằng `loadMobility()` của `MobilitySync.tsx`), ghép mã HĐ → MST duy nhất → tên chuẩn hoá duy nhất; còn lại Travel. Chỉ hiển thị, không lưu DB. Nút "Xuất khách Mobility": khách đã ghép + khách Mobility chưa có trong master data, cột Email nhận hóa đơn để trống ở cuối.
- Bảng: `mlx_customers`, `mlx_statements`, `mlx_loai_ck`, `mlx_alias`; bucket `mlx-bang-ke`.

## Điểm chạm scope khác
- **Mobility → MLX** (do scope Mobility làm): khoá `mlx_customers.ma_hop_dong` = mã khách Mobility; route `src/app/api/dashboard/mobility/{mlx-sync,mlx-rename,mlx-reconcile}` (`mlx-reconcile` dùng `nameKey` từ `dupes.ts`). Đổi cấu trúc `mlx_customers` hoặc `nameKey` → báo scope Mobility.
- **Đọc Mobility (chỉ đọc):** `MasterDataGrid` gọi `loadMobility()` (`MobilitySync.tsx`, scope Mobility) → cần quyền `dbM`; thiếu quyền thì chỉ báo "chưa phân loại được".
- **Quyền tab:** `mlx` / `xem_mlx` trong `src/lib/access.ts`, `src/middleware.ts`, `AppTabs.tsx` (xperise).

## Trạng thái
_Cập nhật: 23/12/2026_
- Mới: cột Loại (Travel/Mobility), lọc theo loại, nút Xuất khách Mobility (có cột Email nhận hóa đơn) ở Master data (23/12).
- Trước đó: tra lịch sử theo lô 100 hash (sửa nút Xác nhận bị khoá do Bad Request).
- Còn dở / nợ:
  - Lib vẫn tự báo "chạy SQL xx" khi thiếu bảng — migration có thể chưa áp ở mọi môi trường.
  - `supabase.ts` nên chuyển sang helper Supabase chung (`src/lib/supabase/*`).
  - Bảng chỉ vẽ 200–300 dòng đầu cho đỡ chậm.
  - Trùng mã khách phải gộp thủ công.
