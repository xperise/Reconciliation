# Scope: xperise (tab Xperise `/` + khung chung)

Commit prefix: `Xperise · …`

File này đặt ở `src/workflows/` vì scope không có một thư mục riêng; nó áp cho toàn bộ danh sách file dưới đây.

## File
- Trang `src/app/(app)/`: `page.tsx` (Tổng quan), `layout.tsx`, `shell.tsx`, `bell.tsx`, `master-data/`, `workflows/`, `tracking/`, `approvals/`, `files/`, `users/`, `settings/`, `audit/`, `hstt/`
- `src/app/actions.ts` (server actions chung, ~1.500 dòng)
- `src/workflows/`: `runner.ts`, `wf1-gui-bang-ke`, `wf2-nhan-phan-hoi`, `wf3-gui-tep`, `wf4-theo-doi-han`
- API: `src/app/api/cron/tick`, `api/workflows/run`, `api/google/{authorize,callback}`, `api/admin/env-check`
- Lib: `src/lib/{period,storage,notify,email-templates,audit,access,metrics,mail-log,types}.ts`, `src/lib/google/*`, `src/lib/supabase/*`
- `src/middleware.ts`, `src/components/{PageHeader,SlaRail,StatusBadge,AppTabs,WorkstreamFrame}.tsx`
- SQL `supabase/01–07*.sql`, migration 13, 20, 33, 34

## Logic nghiệp vụ
- **Kỳ đối soát** (`period.ts`): `T[MM].[YYYY]`, mang tên tháng của **dữ liệu**, không phải tháng gửi. `periodForSchedule('thang_nay' | 'thang_truoc')`. `isDueToday`: khai ngày 30/31 mà tháng ngắn hơn → đến hạn ngày cuối tháng. `periodInWords` dùng trong mọi thư gửi khách.
- **Lịch gửi** (`billing_schedules`): mỗi nhóm tối đa 6 đợt (ngày gửi, kỳ lấy dữ liệu, nhãn phạm vi, SLA riêng). `dot` có trong tracking, statement_files, send_log.
- **Lô tệp:** cùng khách + kỳ + đợt + loại tải lên một lượt → 1 lô (`statement_files.batch_id`), chung số bản, chung 1 email. 3 loại: Bảng kê · Bảng kê chỉnh sửa · Hồ sơ thanh toán. Nhận `.xlsx .xls .docx .doc .pdf .zip`, ≤ 50 MB.
- **Workflow** (lịch ở `workflow_schedules`, `runner.isDue` daily / interval; tắt sẵn):
  - WF1 08:00: gửi bảng kê cho lịch tới hạn hôm nay.
  - WF2 mỗi phút: đọc thread Gmail, AI phân loại phản hồi → chờ kế toán duyệt trên web.
  - WF3 mỗi 5 phút: gửi lại lô chưa gửi được (`guiLoChoKhach` dùng chung với nút "Gửi ngay").
  - WF4 08:30: nhắc khách leo thang L1 → L2 → L3, nhắc nội bộ D+1 / D+2.
  - Trạng thái theo enum `tracking_status` (01_schema.sql).
- **Cron:** `/api/cron/tick` (kiểm `CRON_SECRET`) gọi từ cron-job.org mỗi phút — `vercel.json` không khai tick (gói Hobby). Trang Workflow cảnh báo đỏ khi workflow bật mà > 10 phút không chạy.
- **Gmail** (`google/gmail.ts`): `sendMail`, `readThread` (nối thread bằng In-Reply-To / References), `ourAddress`. Hộp thư kết nối không được trùng email đóng vai khách khi test.
- **Vai trò & RLS:** `user_role` = admin / ke_toan / pm / high_level; `current_role_name()`, `is_admin()` (02_rls.sql). Workflow dùng service role (bỏ qua RLS). Tài khoản chỉ do admin cấp.
- **Quyền tab** (`access.ts` `tabAccess`): `profiles.xem_xperise / xem_mlx / xem_dashboard (+ xem_db_all/ts/m) / xem_huongdan / sua_huongdan / xem_workstream`; cột chưa có → mặc định an toàn (xem comment trong file). `trangChu` chọn trang đầu theo quyền.
- **Master Data:** `billing_groups` = nhóm đối soát, `customers` = pháp nhân; `pm` (33), `customers.ten_khac` (34).

## Điểm chạm scope khác
- Master Data được đọc bởi Travel (`src/lib/dashboard/masterSync.ts` — có ghi khách Travel còn thiếu), MLX (`src/lib/mlx/{masterData,matching}.ts`), Tuân thủ (`hop-dong/moi`, `actions.ts`, `agent.ts`, `cong-cu.ts`, `xu-ly.ts`). Đổi cột `billing_groups` / `customers` → kiểm cả ba.
- Lib chung (`gmail`, `notify`, `audit`, `storage`, `period`, `email-templates`) được Tuân thủ gọi — giữ chữ ký hàm.
- Khung (`layout`, `shell`, `AppTabs`, `middleware`, `access`) có nhánh cho từng tab; scope khác được thêm nhánh của mình.
- Workstream và Hướng dẫn **không** thuộc scope này (xem CLAUDE.md gốc).

## Trạng thái
_Cập nhật: 30/11/2026_
- Ổn định; thay đổi gần đây chủ yếu nằm ở scope khác. Commit riêng gần nhất: trang kiểm tra biến môi trường `/api/admin/env-check`.
- Còn dở / nợ:
  - `README.md` mô tả cài đặt cũ (01–07), chưa liệt kê migration 11–71.
  - `src/app/actions.ts` lớn, gom actions của nhiều phần.
