# CLAUDE.md — Reconciliation (Đối soát bảng kê · xperise)

## Stack
- Next.js 14 (App Router, TypeScript) · React 18 · Tailwind
- Supabase (Postgres + Auth + RLS + Storage) · Gmail API · OpenAI/Anthropic (`src/lib/uts/ai-provider.ts`) · Vercel
- Excel: `exceljs`, `xlsx`, `jszip`
- Migration chạy **tay** trên Supabase SQL Editor theo số thứ tự: `supabase/01–07*.sql` rồi `supabase/migrations/NN_*.sql` (mới nhất: 102). Migration mới lấy số kế tiếp.
- Kiểm tra bằng `npx tsc --noEmit`, `npm run build` và `npm test` (chạy mọi `scripts/test-*.cjs`, hiện là test của `src/lib/uts`).
- Mã, giao diện, commit đều viết **tiếng Việt**.

## Bản đồ scope → thư mục

| Scope | Thư mục chính | CLAUDE.md của scope |
|---|---|---|
| **Mobility dashboard** (XPAY) | `public/dashboard/mobility.html`, `mcc.html`, `lo-trinh-ky-hop-dong.html` · `src/app/api/dashboard/mobility/**` · `src/lib/dashboard/{mobility,mobPlan,cards}.ts` · `src/components/dashboard/{MobilityFrame,MobCostConfig}.tsx` · `src/components/mlx/MobilitySync.tsx` · migration 19, 21 | `src/app/api/dashboard/mobility/CLAUDE.md` |
| **Travel dashboard** (Tổng quan · Điều hành · Travel & SaaS · Công nợ) | `src/lib/dashboard/**` (trừ file Mobility ở trên) · `src/app/(app)/dashboard/**` · `src/app/api/dashboard/*` (trừ `mobility/`) · `src/components/dashboard/{DataTab,SourceUpload}.tsx` · `public/dashboard/templates/` · migration 14–18, 22, 30–32, 35–37 | `src/lib/dashboard/CLAUDE.md` |
| **MLX convert bảng kê** | `src/lib/mlx/**` · `src/components/mlx/**` (trừ `MobilitySync.tsx`) · `src/app/(app)/mlx/**` · migration 11, 12, 16_mlx, 26–28 | `src/lib/mlx/CLAUDE.md` |
| **xperise** (tab Xperise `/` + khung chung) | `src/app/(app)/` (page, layout, shell, bell, master-data, workflows, tracking, approvals, files, users, settings, audit, hstt) · `src/app/actions.ts` · `src/workflows/**` · `src/app/api/{cron/tick,workflows,google,admin}` · `src/lib/*.ts`, `src/lib/{google,supabase,uts}/` · `src/middleware.ts` · `src/components/*.tsx` · `supabase/01–07`, migration 13, 20, 33, 34 | `src/workflows/CLAUDE.md` |

Ngoài 4 scope (chỉ sửa khi được giao rõ): **Workstream** (`public/workstream/`, `/workstream`, SQL 29 — đã gỡ khỏi website: ẩn tab, `tabAccess().workstream` luôn `false` nên middleware chặn mọi đường `/workstream`; mã vẫn giữ để bật lại) và **Hướng dẫn** (`/huong-dan`, `src/components/guide`, `src/lib/guide`, `src/app/api/guides`, SQL 23–25).

**Tuân thủ** (Tuân thủ bảng kê) **đã gỡ khỏi hệ thống ngày 17/12/2026**: xoá mã (`src/lib/tuan-thu`, `src/app/(app)/tuan-thu`, `src/app/api/tuan-thu`, cron `tuan-thu-tom-tat`, `statement-sync`, `khach-tu-admin`), bỏ tab; middleware chuyển `/tuan-thu/*` về trang chủ. Bảng `tt_*` (migration 38–101) vẫn nằm trong DB, không còn mã nào đọc/ghi. Muốn lấy lại mã: `git show 31bee1a:<đường dẫn>` (commit cuối còn Tuân thủ). Thiết kế workflow mới: `docs/THIET-KE-WORKFLOW.md`.

**Mã dùng chung `src/lib/uts/`** (tách từ Tuân thủ, chủ sở hữu: xperise): `ai-provider` (Mobility AI), `admin-session` + `corporate-api` (Mobility, MLX), `statement-loc` + `statement-map` + `raw` + `types` (Travel `uts.ts`). Sửa phải giữ chữ ký hàm, báo scope đang dùng.

**Trước khi làm một scope, đọc CLAUDE.md của scope đó.**

## Quy tắc làm việc
0. **Mỗi scope một chat riêng.** Câu đầu của chat nêu scope (vd. "Scope: MLX"). Chat chỉ làm scope đó cho tới hết; chưa nêu scope thì hỏi trước khi sửa. Vì nhiều chat chạy song song trên cùng repo:
   - Mọi chat dùng chung một repo GitHub và cùng nhánh `main` (Vercel deploy từ `main`). Chạy `git pull --rebase origin main` trước khi bắt đầu và ngay trước khi push. Commit nhỏ, push sớm. Không `push --force` lên `main`.
   - Rebase bị xung đột ở file của scope khác → dừng lại và báo, không tự sửa giùm.
   - Không sửa file dùng chung (mục 2) nếu chưa được đồng ý; nếu buộc phải sửa, ghi rõ trong commit để chat của scope chủ sở hữu biết.
   - Mục **Trạng thái** trong CLAUDE.md của scope là cách để chat khác biết scope này đang ở đâu, nên phải giữ cập nhật.
1. **Chỉ sửa file trong scope được giao.** Cần sửa file ngoài scope → dừng lại, nói rõ file nào và vì sao, chờ đồng ý.
2. **File dùng chung** — chủ sở hữu:
   - `src/lib/dashboard/{server,calc,ops,routes,util,types}.ts`, `src/app/(app)/dashboard/[[...slug]]/page.tsx`: của Travel; Mobility chỉ được sửa đúng phần Mobility trong đó.
   - `src/lib/access.ts`, `src/middleware.ts`, `src/app/(app)/{layout,shell}.tsx`, `src/components/AppTabs.tsx`, `src/lib/{audit,notify,storage,period}.ts`, `src/lib/google/*`, `src/lib/supabase/*`: của xperise; scope khác chỉ thêm nhánh/quyền cho chính mình, không đổi hành vi chung.
   - Bảng Master Data `billing_groups` / `customers`: của xperise; scope khác đọc được, ghi chỉ qua đường đồng bộ đã có.
3. **Đồng bộ dữ liệu giữa các scope:** được làm trọn trong **một** scope — scope sở hữu dữ liệu nguồn (vd. Mobility → MLX làm từ Mobility). Sửa phía scope đích ở mức tối thiểu để nhận dữ liệu, ghi rõ ở commit, và cập nhật mục "Điểm chạm" ở CLAUDE.md của **cả hai** scope.
4. Đổi schema → thêm file migration mới (không sửa migration đã có); code phải chịu được khi migration chưa chạy (báo "cần chạy SQL NN").
5. Xong việc → cập nhật mục **Trạng thái** trong CLAUDE.md của scope.

## Commit
Prefix theo scope, dấu `·` rồi mô tả tiếng Việt:

| Scope | Prefix |
|---|---|
| Mobility dashboard | `Mobility · …` |
| Travel dashboard | `Dashboard · …` |
| MLX convert bảng kê | `MLX · …` |
| xperise | `Xperise · …` |
| Đồng bộ giữa scope | `<Nguồn> → <Đích> · …` (vd. `Mobility → MLX · …`) |
| Chỉ tài liệu/CLAUDE.md | `Docs · …` |

Mỗi commit chỉ thuộc một scope. Nêu migration cần chạy trong message (vd. "cần chạy 72_…sql").
