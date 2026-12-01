import { NextResponse } from "next/server";
import { fetchAll, guard, EDIT_ROLES, adminClient } from "@/lib/dashboard/server";
import type { BangKe, Customer, MobAgg, MobDay, SrcSum } from "@/lib/dashboard/types";
import { mobEffectivePlan } from "@/lib/dashboard/mobPlan";
import { masterInfo } from "@/lib/dashboard/masterSync";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Tiến độ gửi bảng kê lấy từ app Reconciliation (bảng tracking).
 *  Nối khách hàng của dashboard với nhóm đối soát theo thứ tự ưu tiên:
 *    1. cột "Mã nhóm đối soát" khai trong danh mục khách hàng
 *    2. mã pháp nhân trong bảng customers của Reconciliation
 *    3. mã nhóm (ma_he_thong) trùng luôn với mã KH
 *  Trả về map "maKH|kỳ" → ngày gửi gần nhất, ngày chốt, trạng thái. */
async function bangKeMap(customers: Customer[]): Promise<Record<string, BangKe>> {
  const out: Record<string, BangKe> = {};
  try {
    const sb = adminClient();
    const [tr, bg, cus] = await Promise.all([
      sb.from("tracking").select("ma_he_thong,ten_nhom,ky_doi_soat,ngay_gui_gan_nhat,ngay_chot,status"),
      sb.from("billing_groups").select("ma_he_thong"),
      sb.from("customers").select("code,ten_viet_tat,group_id"),
    ]);
    if (tr.error || !tr.data?.length) return out;
    const groups = new Set((bg.data || []).map((g: { ma_he_thong: string }) => g.ma_he_thong));
    // mã pháp nhân → mã nhóm, qua group_id
    const byGroupId = new Map<string, string>();
    const bgFull = await sb.from("billing_groups").select("id,ma_he_thong");
    (bgFull.data || []).forEach((g: { id: string; ma_he_thong: string }) => byGroupId.set(g.id, g.ma_he_thong));
    const codeToGroup = new Map<string, string>();
    (cus.data || []).forEach((c: { code: string | null; group_id: string }) => {
      const g = byGroupId.get(c.group_id);
      if (c.code && g) codeToGroup.set(c.code.trim().toUpperCase(), g);
    });
    // mã KH của dashboard → mã nhóm đối soát
    const khToGroup = new Map<string, string>();
    customers.forEach((c) => {
      const k = c.ma_kh;
      const khai = (c.ma_he_thong || "").trim();
      if (khai && groups.has(khai)) { khToGroup.set(k, khai); return; }
      const viaCode = codeToGroup.get(k.trim().toUpperCase());
      if (viaCode) { khToGroup.set(k, viaCode); return; }
      if (groups.has(k)) khToGroup.set(k, k);
    });
    const byGroupKy = new Map<string, { gui: string | null; chot: string | null; status: string | null; nhom: string }>();
    (tr.data as { ma_he_thong: string; ten_nhom: string; ky_doi_soat: string; ngay_gui_gan_nhat: string | null; ngay_chot: string | null; status: string }[])
      .forEach((t) => byGroupKy.set(`${t.ma_he_thong}|${t.ky_doi_soat}`, { gui: t.ngay_gui_gan_nhat, chot: t.ngay_chot, status: t.status, nhom: t.ten_nhom }));
    khToGroup.forEach((g, kh) => {
      byGroupKy.forEach((v, key) => {
        const [grp, ky] = key.split("|");
        if (grp === g) out[`${kh}|${ky}`] = v;
      });
    });
  } catch {
    // App Reconciliation chưa có bảng tracking hoặc không đọc được → bỏ qua,
    // dashboard vẫn chạy với ngày gửi bảng kê nhập tay.
  }
  return out;
}

/* --------------------------------------------------------------------------
   GMV Mobility cho Tổng quan: gộp giao dịch của tab Mobility (mob_state.data.tx) theo
   ngày × doanh nghiệp × đơn vị cung cấp. Cùng quy tắc làm sạch với dashboard XPAY:
   bỏ merchant test CYGNUS, gộp các mã hợp đồng trùng của cùng một doanh nghiệp.
   Giao dịch: [0 ngày, 1 mã GD, 2 mã DN, 3 4 số cuối thẻ, 4 số tiền, 5 –, 6 đơn vị cung cấp, 7 tên DN, …]
   -------------------------------------------------------------------------- */
const MOB_MERGE: Record<string, string> = { "26000055": "20000020", "26000034": "24000290", "26000041": "20006788", "26000029": "20006419", "000000000ML": "109839192" };
const MOB_UNK = "(Chưa rõ đơn vị)";
/** Loại chiết khấu khách (Master data MLX): mã hợp đồng → {loai_ck, % cũ}. Lỗi / chưa có bảng → {} (chiết khấu = 0) */
async function mlxCkMap(): Promise<Record<string, { r: string; p: number }>> {
  const out: Record<string, { r: string; p: number }> = {};
  try {
    for (let from = 0; from < 50000; from += 1000) {
      type R = { ma_hop_dong: string | null; loai_ck?: string | null; chiet_khau: number | null };
      let res = await adminClient().from("mlx_customers").select("ma_hop_dong, loai_ck, chiet_khau").range(from, from + 999) as { data: R[] | null; error: { message: string } | null };
      if (res.error && /loai_ck/.test(res.error.message)) res = await adminClient().from("mlx_customers").select("ma_hop_dong, chiet_khau").range(from, from + 999) as { data: R[] | null; error: { message: string } | null };
      const { data, error } = res;
      if (error || !data) break;
      for (const c of data as { ma_hop_dong: string | null; loai_ck?: string | null; chiet_khau: number | null }[]) { const k = String(c.ma_hop_dong || "").trim(); if (k) out[k] = { r: String(c.loai_ck || "").trim(), p: Number(c.chiet_khau) || 0 }; }
      if (data.length < 1000) break;
    }
  } catch { /* bỏ qua */ }
  return out;
}
async function mobAgg(): Promise<MobAgg | null> {
  try {
    const { data, error } = await adminClient().from("mob_state").select("tx:data->tx, merge:data->merge, plan:data->plan, updated_at").eq("id", "main").maybeSingle();
    if (error || !data) return null;
    const d = data as { tx: unknown; merge: unknown; plan: unknown; updated_at: string | null };
    const tx = Array.isArray(d.tx) ? (d.tx as unknown[][]) : [];
    const merge: Record<string, string> = { ...MOB_MERGE };
    if (d.merge && typeof d.merge === "object") for (const [a, b] of Object.entries(d.merge as Record<string, unknown>)) if (typeof b === "string" && a !== b) merge[a] = b;
    const by = new Map<string, MobDay>(), names: Record<string, string> = {}, units = new Set<string>();
    for (const t of tx) {
      const day = String(t[0] || ""), amt = Number(t[4]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isFinite(amt) || !amt) continue;
      if (/cygnus/i.test(String(t[6] || ""))) continue;
      let key = String(t[2] || "").trim();
      for (let i = 0; i < 3 && merge[key]; i++) key = merge[key];
      if (!key) continue;
      const u = String(t[6] || "").trim() || MOB_UNK;
      units.add(u);
      if (!names[key] && t[7]) names[key] = String(t[7]).replace(/^[A-Z0-9]{3,6}\s*-\s*/, "").trim();
      const k = `${day}|${key}|${u}`, r = by.get(k);
      const a7 = amt >= 700000 ? amt : 0;
      if (r) { r[3] += amt; r[4]++; r[5] = (r[5] || 0) + a7; } else by.set(k, [day, key, u, amt, 1, a7]);
    }
    return { rows: Array.from(by.values()), names, units: Array.from(units).sort(), updated_at: d.updated_at, plan: mobEffectivePlan(d.plan), ck: await mlxCkMap() };
  } catch {
    return null; // chưa có bảng mob_state → Tổng quan dùng số Mobility trong fin_gmv
  }
}

const HOAN_RE = /hủy|huỷ|cancel|hoàn|refund|void/i;
type HoanT = [string, string, string, string, number, number, number, number, number, number];
/** Một lần đọc fin_src_kh cho: (1) GMV theo chuyến đi (Trip ID); (2) dòng hoàn / hủy theo kỳ × khách × mảng × NCC.
 *  Dòng hoàn / hủy = GMV âm, hoặc trạng thái / ghi chú có "hủy", "hoàn". Cần migration 36 (kh_ma, ky_tinh, gia_von), 37 (trip_id), 72 (ghi_chu). */
async function khSum(): Promise<{ trips: [string, string, string, string, number, string][] | null; hoan: HoanT[] | null; ck: [string, string, string, number, string][] | null }> {
  try {
    const rows = await fetchAll<{ ky_tinh: string | null; kh_ma: string | null; trip_id: string | null; loai: string; ngay: string; ma_gd: string | null; so_ve: string | null; gmv: number; tong_tt: number | null; phi_dv: number | null; chiet_khau: number | null; trang_thai: string | null; ghi_chu?: string | null; gia_von?: number | null; ncc_ma?: string | null }>("fin_src_kh", "id");
    if (!rows.length) return { trips: null, hoan: null, ck: null };
    const co = (k: string) => k in rows[0];
    const giaGmv = (r: { gmv: number; tong_tt: number | null; phi_dv: number | null; chiet_khau: number | null }) =>
      r.tong_tt && !(Number(r.tong_tt) === 0 && Number(r.gmv) !== 0) ? Number(r.tong_tt) : Number(r.gmv) + Number(r.phi_dv || 0) - Number(r.chiet_khau || 0);
    let trips: [string, string, string, string, number, string][] | null = null;
    if (co("trip_id") && co("ky_tinh")) {
      const m = new Map<string, [string, string, string, string, number, string]>();
      rows.forEach((r) => {
        if (!r.ky_tinh || !r.kh_ma || r.loai === "transport") return;
        // không có Trip ID: mỗi booking coi như một chuyến
        const trip = r.trip_id || `BK:${r.ma_gd || r.so_ve || ""}`;
        const g = giaGmv(r);
        const k = [r.ky_tinh, r.kh_ma, trip, r.loai].join("|"), o = m.get(k);
        if (o) { o[4] += g; if (r.ngay < o[5]) o[5] = r.ngay; } else m.set(k, [r.ky_tinh, r.kh_ma, trip, r.loai, g, r.ngay]);
      });
      trips = Array.from(m.values());
    }
    let hoan: HoanT[] | null = null;
    if (co("ky_tinh") && co("gia_von")) {
      const hasGC = co("ghi_chu");
      const m = new Map<string, { ky: string; kh: string; loai: string; ncc: string; nAm: number; gAm: number; nDg: number; gDg: number; gv: number; nNull: number }>();
      rows.forEach((r) => {
        if (!r.ky_tinh || !r.kh_ma || r.loai === "transport") return;
        const g = giaGmv(r);
        const flag = Number(r.gmv) < 0 || HOAN_RE.test(`${r.trang_thai ?? ""} ${hasGC ? r.ghi_chu ?? "" : ""}`);
        if (!flag) return;
        const k = [r.ky_tinh, r.kh_ma, r.loai, r.ncc_ma || ""].join("|");
        const o = m.get(k) || { ky: r.ky_tinh, kh: r.kh_ma, loai: r.loai, ncc: r.ncc_ma || "", nAm: 0, gAm: 0, nDg: 0, gDg: 0, gv: 0, nNull: 0 };
        if (g < 0) { o.nAm++; o.gAm += g; } else { o.nDg++; o.gDg += g; }
        if (r.gia_von == null) o.nNull++; else o.gv += Number(r.gia_von);
        m.set(k, o);
      });
      hoan = Array.from(m.values()).map((o) => [o.ky, o.kh, o.loai, o.ncc, o.nAm, Math.round(o.gAm), o.nDg, Math.round(o.gDg), Math.round(o.gv), o.nNull]);
    }
    // chiết khấu khách hàng theo kỳ × ngày × khách (Travel, không Transportation)
    let ck: [string, string, string, number, string][] | null = null;
    if (co("ky_tinh") && co("kh_ma")) {
      const m = new Map<string, [string, string, string, number, string]>();
      rows.forEach((r) => {
        const c = Number(r.chiet_khau || 0);
        if (!c || !r.ky_tinh || !r.kh_ma || r.loai === "transport") return;
        const k = [r.ky_tinh, r.ngay, r.kh_ma, r.loai].join("|"), o = m.get(k);
        if (o) o[3] += c; else m.set(k, [r.ky_tinh, r.ngay, r.kh_ma, c, r.loai]);
      });
      ck = Array.from(m.values()).map((o) => [o[0], o[1], o[2], Math.round(o[3]), o[4]]);
    }
    return { trips, hoan, ck };
  } catch { return { trips: null, hoan: null, ck: null }; }
}

/** Tổng hợp file nguồn đã nạp — để xem độ phủ và phải trả NCC phát sinh theo đối soát */
async function srcSum(): Promise<SrcSum | null> {
  try {
    const [kh, ncc] = await Promise.all([
      fetchAll<{ loai: string; ky: string; ngay: string; gmv: number; tong_tt: number | null; uploaded_at: string }>("fin_src_kh", "id"),
      fetchAll<{ ncc: string | null; nganh: string | null; ky: string | null; khop: string | null; bang_ke: number | null; ledger: number | null; uploaded_at: string; file_name: string | null }>("fin_src_ncc", "id"),
    ]);
    const K = new Map<string, SrcSum["kh"][number]>();
    kh.forEach((r) => { const k = r.loai + "|" + r.ky, o = K.get(k) || { loai: r.loai, ky: r.ky, n: 0, gmv: 0, from: r.ngay, to: r.ngay, at: r.uploaded_at };
      o.n++; o.gmv += r.tong_tt && r.tong_tt !== 0 ? r.tong_tt : r.gmv; if (r.ngay < o.from) o.from = r.ngay; if (r.ngay > o.to) o.to = r.ngay; if (r.uploaded_at > o.at) o.at = r.uploaded_at; K.set(k, o); });
    const N = new Map<string, SrcSum["ncc"][number]>();
    ncc.forEach((r) => { const k = [r.ncc, r.ky, r.khop, r.file_name].join("|"), o = N.get(k) || { ncc: r.ncc, nganh: r.nganh, ky: r.ky, khop: r.khop, n: 0, bang_ke: 0, ledger: 0, at: r.uploaded_at, file: r.file_name || "" };
      o.n++; o.bang_ke += r.bang_ke || 0; o.ledger += r.ledger || 0; N.set(k, o); });
    return { kh: Array.from(K.values()), ncc: Array.from(N.values()) };
  } catch {
    return null; // chưa chạy migration 30
  }
}

export async function GET() {
  try {
    const g = await guard(false, "fin");
    if ("error" in g) return NextResponse.json({ error: g.error }, { status: g.status });
    const [params, customers, suppliers, staff, alloc, targets, gmv, ar, ap, cash, opex, contracts, uploads, snapshots, alertActions, arEdits, apEdits, manual] = await Promise.all([
      fetchAll<{ key: string; value: string | null }>("fin_params"),
      fetchAll<Customer>("fin_customers"), fetchAll("fin_suppliers"), fetchAll("fin_staff"), fetchAll("fin_pm_alloc"), fetchAll("fin_targets"),
      fetchAll("fin_gmv", "id"), fetchAll("fin_ar", "id"), fetchAll("fin_ap", "id"), fetchAll("fin_cash"), fetchAll("fin_opex"), fetchAll("fin_contracts"),
      fetchAll("fin_uploads", "id"), fetchAll("fin_snapshots"), fetchAll("fin_alert_actions"),
      fetchAll("fin_ar_edit"), fetchAll("fin_ap_edit"), fetchAll("fin_manual").catch(() => []),
    ]);
    const [bangKe, mob, src, md, kh] = await Promise.all([bangKeMap(customers), mobAgg(), srcSum(), masterInfo(customers), khSum()]);
    // PM phụ trách lấy theo Master Data (tab Xperise): pháp nhân → nhóm
    customers.forEach((c) => { const p = md.pm.get(c.ma_kh); if (p) c.pm = p; });
    const grp = md.grp, alias = md.alias;
    return NextResponse.json({
      params: Object.fromEntries(params.map((p) => [p.key, p.value ?? ""])),
      customers, suppliers, staff, alloc, targets, gmv, ar, ap, cash, opex, contracts,
      uploads: (uploads as { id: number }[]).slice(-30).reverse(), snapshots, alertActions,
      arEdits, apEdits, manual, bangKe, mob, src, grp, alias, trips: kh.trips, hoanhuy: kh.hoan, ckKh: kh.ck,
      me: { email: g.user.email, role: g.user.role, canEdit: EDIT_ROLES.includes(g.user.role) },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
