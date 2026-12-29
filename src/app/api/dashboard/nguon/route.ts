import { NextResponse } from "next/server";
import { adminClient, guard, fetchAll } from "@/lib/dashboard/server";
import type { KhRow, NccRow, ArRow, DmRow } from "@/lib/dashboard/sources";
import { rebuild, ghiKh, ghiDm, ghiAr } from "@/lib/dashboard/rebuild";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* Nạp file nguồn (bảng kê khách hàng, đối soát NCC, sổ công nợ phải thu) — xem supabase/migrations/30_dashboard_nguon.sql.
   Thứ tự client gửi: công nợ phải thu → bảng kê khách hàng → đối soát NCC → rebuild.
     kh      { loai, rows }               thay các giao dịch (mã giao dịch / số vé) có trong file, giữ phần còn lại
     ncc     { fileKey, fileName, rows }  thay các booking (mã booking / số vé) có trong file, giữ phần còn lại
     dm      { rows }                     danh mục khách: cập nhật tên, payment term; khách mới vào nhóm N1
     ar      { rows }                     thay các hóa đơn (khách + số hóa đơn) có trong file, giữ phần còn lại
     rebuild {}                           dựng lại GMV & giá vốn theo ngày vào fin_gmv (nguon 'bk') */
type Body =
  | { action: "kh"; loai: "hotel" | "flight" | "transport"; kys: string[]; rows: KhRow[]; first: boolean; fileName?: string; cty?: string }
  | { action: "ncc"; fileKey: string; fileName?: string; rows: NccRow[]; first: boolean }
  | { action: "dm"; rows: DmRow[] }
  | { action: "ar"; kys: string[]; rows: ArRow[]; first: boolean }
  | { action: "rebuild" }
  | { action: "guibk"; rows: { ma_kh: string; ky: string }[] };

const KY = /^T\d{2}\.\d{4}$/;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const chk = (e: { message: string } | null, what: string) => { if (e) throw new Error(`${what}: ${e.message}`); };
const missing = (m: string) => /fin_src_|column .*(ngay|gmv_co_gv|nguon)|does not exist|schema cache/i.test(m);

export async function POST(req: Request) {
  try {
    const g = await guard(true, "fin");
    if ("error" in g) return fail(g.error, g.status);
    const b = (await req.json()) as Body;
    const sb = adminClient();
    const now = new Date().toISOString();

    if (b.action === "kh") {
      if (!["hotel", "flight", "transport"].includes(b.loai)) return fail("Loại bảng kê không hợp lệ");
      return NextResponse.json({ ok: true, ...(await ghiKh(sb, b.loai, b.rows || [], b.fileName || null, now)) });
    }

    if (b.action === "ncc") {
      if (!b.fileKey) return fail("Thiếu tên file đối soát");
      // Nạp lại: chỉ thay các booking có trong file mới (cùng mã booking / số vé, cùng loại nguồn), từ bất kỳ file nào
      const rows = (b.rows || []).map((r) => ({ ...r, file_key: b.fileKey, file_name: b.fileName || null, uploaded_at: now }));
      const ht = rows.filter((r) => (r.khop || "").startsWith("HT:")), ds = rows.filter((r) => !(r.khop || "").startsWith("HT:"));
      let thay = 0;
      const del = async (list: typeof rows, laHt: boolean, col: "ma_booking" | "so_ve") => {
        const vals = Array.from(new Set(list.map((r) => (col === "ma_booking" ? r.ma_booking : r.ma_booking ? null : r.so_ve)).filter(Boolean) as string[]));
        for (let i = 0; i < vals.length; i += 200) {
          const part = vals.slice(i, i + 200);
          if (laHt) { const r = await sb.from("fin_src_ncc").delete({ count: "exact" }).like("khop", "HT:%").in(col, part); chk(r.error, "Thay booking cũ"); thay += r.count || 0; }
          else {
            const r1 = await sb.from("fin_src_ncc").delete({ count: "exact" }).not("khop", "like", "HT:%").in(col, part); chk(r1.error, "Thay booking cũ");
            const r2 = await sb.from("fin_src_ncc").delete({ count: "exact" }).is("khop", null).in(col, part); chk(r2.error, "Thay booking cũ");
            thay += (r1.count || 0) + (r2.count || 0);
          }
        }
      };
      // Giá NCC trên hệ thống: ảnh chụp cả booking → thay theo mã booking.
      // Đối soát NCC: một booking có thể có dòng tính tiền ở bảng kê NCC tháng này và dòng hoàn ở tháng sau —
      // chỉ bỏ dòng trùng hệt (cùng mã booking / số vé, ngày dịch vụ, số tiền NCC), dòng khác giữ nguyên
      await del(ht, true, "ma_booking");
      {
        // gom theo ngày dịch vụ để ít lượt gọi: trong cùng ngày, bỏ dòng của file khác có cùng mã booking và cùng số tiền NCC
        const g = new Map<string, { codes: Set<string>; amts: Set<number> }>();
        ds.forEach((r0) => { if (!r0.ma_booking || r0.bang_ke == null || !r0.ngay_dv) return; const o = g.get(r0.ngay_dv) || { codes: new Set<string>(), amts: new Set<number>() }; o.codes.add(r0.ma_booking); o.amts.add(r0.bang_ke); g.set(r0.ngay_dv, o); });
        for (const [ngay, o] of Array.from(g.entries())) {
          const r = await sb.from("fin_src_ncc").delete({ count: "exact" }).neq("file_key", b.fileKey).not("khop", "like", "HT:%").eq("ngay_dv", ngay).in("ma_booking", Array.from(o.codes)).in("bang_ke", Array.from(o.amts));
          chk(r.error, "Bỏ dòng đối soát trùng"); thay += r.count || 0;
        }
      }
      // nạp lại đúng file đối soát cũ (cùng tên kỳ): thay toàn bộ dòng cũ của file đó
      if (b.first) { const r = await sb.from("fin_src_ncc").delete({ count: "exact" }).eq("file_key", b.fileKey).not("khop", "like", "HT:%").lt("uploaded_at", now); chk(r.error, "Thay file đối soát cũ"); thay += r.count || 0; }
      if (rows.length) { const { error } = await sb.from("fin_src_ncc").insert(rows); chk(error, "Ghi đối soát NCC"); }
      return NextResponse.json({ ok: true, written: rows.length, thay });
    }

    if (b.action === "dm") return NextResponse.json({ ok: true, ...(await ghiDm(sb, b.rows || [], now)) });

    if (b.action === "ar") return NextResponse.json({ ok: true, ...(await ghiAr(sb, b.rows || [], now)) });

    if (b.action === "guibk") {
      // Đánh dấu đã gửi bảng kê ở mức kỳ — chỉ bật cờ, không ghi ngày gửi, không đụng các ô khác
      const rows = (b.rows || []).filter((r) => r.ma_kh && KY.test(r.ky))
        .map((r) => ({ ma_kh: r.ma_kh, ky: r.ky, so_ct: "", da_gui_bk: true, updated_by: g.user.email, updated_at: now }));
      for (let i = 0; i < rows.length; i += 500) { const { error } = await sb.from("fin_ar_edit").upsert(rows.slice(i, i + 500), { onConflict: "ma_kh,ky,so_ct" }); chk(error, "Ghi ngày gửi bảng kê"); }
      return NextResponse.json({ ok: true, written: rows.length });
    }
    if (b.action === "rebuild") return NextResponse.json(await rebuild(sb));
    return fail("Thao tác không hợp lệ");
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (/da_gui_bk/.test(m)) return fail("Chưa có cột đánh dấu đã gửi bảng kê — chạy supabase/migrations/32_dashboard_da_gui_bk.sql trong Supabase SQL Editor rồi bấm lại.", 500);
    if (/loai_check/.test(m)) return fail("Chưa mở loại bảng kê Be — chạy supabase/migrations/31_dashboard_be.sql trong Supabase SQL Editor rồi nạp lại.", 500);
    if (missing(m)) return fail("Chưa tạo bảng nạp file nguồn — chạy supabase/migrations/30_dashboard_nguon.sql trong Supabase SQL Editor rồi nạp lại. (" + m + ")", 500);
    return fail(m, 500);
  }
}

