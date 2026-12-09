// Số liệu bán hàng cho khách & trả nhà cung cấp — nguồn của tab Tổng quan › Điều hành và Travel & SaaS.
// Chỉ tính phần bán hàng (không có hoa hồng, lương, chi phí vận hành):
//
//   Net revenue = GMV − giá vốn
//   Margin      = Net revenue ÷ GMV   (profit margin, %)
//
// Nguồn:
//   · Travel & SaaS: bảng fin_gmv. Dòng có cột ngày thì xem được theo ngày; ngày nào chưa up số
//     thì lấy số của ngày có số gần nhất trước đó, cho tới khi được cập nhật.
//   · Mobility: giao dịch ở tab Mobility (dashboard XPAY). Giá vốn = GMV × (1 − % chiết khấu đơn vị
//     cung cấp), % cấu hình theo từng đơn vị ở tab Dữ liệu. Chưa có giao dịch thì dùng fin_gmv.
import type { DataSet } from "./types";
import { Ctx, num, SEG_DV, Seg, hasActual, laTong, onTimeByGroup, SEG_GROUPS, makeCtx, mergeEdits, segOfCustomer } from "./calc";
import type { ArRow } from "./types";
import { nccTen } from "./alias";
import { kyIdx, kyAdd, kyOfDate, kyEnd, addDays, todayIso, sum, ok } from "./util";
import { computeDiscount, parseRule } from "@/lib/mlx/discount";

export type Mode = "ky" | "ngay";
export type Dim = "dv" | "kh" | "ncc";
/** Một dòng phát sinh đã chuẩn hoá. ngay = null khi nguồn chỉ có số cả tháng. */
/** gmvC = phần GMV đã có giá vốn (bảng kê chưa nối được đối soát NCC thì chưa có giá vốn) */
export interface Fact { seg: Seg; ky: string; ngay: string | null; kh: string; ncc: string; dv: string; gmv: number; gv: number; gmvC: number; /** chiết khấu của dòng Travel (chỉ tổng hợp Travel & SaaS, không tab Hotel/Flight) — GMV hiển thị = gmv + ckT */ ckT?: number; /** chiết khấu khách hàng trên bảng kê Travel (cả tab Hotel/Flight) — cột Chiết khấu ở Kết quả bán hàng */ ckB?: number; /** chiết khấu khách hàng (Mobility, theo loại CK ở Master data MLX) */ ck?: number }
/** nr (Net revenue) = GMV đã có giá vốn − giá vốn − chiết khấu khách hàng */
export interface Sum { gmv: number; gv: number; gmvC: number; nr: number; kh: number; ck?: number; ckT?: number; ckB?: number }
export const ZERO: Sum = { gmv: 0, gv: 0, gmvC: 0, nr: 0, kh: 0 };
/** Margin = Net revenue ÷ GMV — tính trên phần GMV đã có giá vốn */
export const mgOf = (s: { gmvC: number; nr: number }) => (s.gmvC ? s.nr / s.gmvC : null);
/** Tỷ lệ GMV đã có giá vốn */
export const covOf = (s: { gmv: number; gmvC: number }) => (s.gmv ? s.gmvC / s.gmv : null);
/** GMV có chiết khấu (trước chiết khấu) = GMV đang trừ chiết khấu + chiết khấu Travel. Net revenue không đổi: GMV có CK − CK − giá vốn */
export const gmvShow = (s: { gmv: number; ckT?: number }) => s.gmv + (s.ckT || 0);

/* ---------------- Cấu hình giá vốn Mobility ---------------- */
export const CFG_KY = "CFG";
export const MOB_DEFAULT_UNIT = "*";
export const MOB_DEFAULT_RATE = 0.1;
/** % chiết khấu đơn vị cung cấp trả lại theo đơn vị (fin_manual nhom 'cfg', khoa 'mob_ck|<đơn vị>'; '*' = mặc định) */
export function mobCfg(D: DataSet) {
  const unit = new Map<string, number>();
  (D.manual || []).forEach((x) => { if (x.nhom === "cfg" && x.ky === CFG_KY && x.gia_tri != null && x.khoa.startsWith("mob_ck|")) unit.set(x.khoa.slice(7), Number(x.gia_tri)); });
  const def = unit.get(MOB_DEFAULT_UNIT) ?? MOB_DEFAULT_RATE;
  return { unit, def, rate: (u: string) => unit.get(u) ?? def };
}

/* ---------------- Dựng các dòng phát sinh ---------------- */
const SVC_NAME: Record<string, string> = { Hotel: "Hotel", Flight: "Flight", Transportation: "Transportation (Be)", "SaaS Travel": "SaaS", "SaaS Mobility": "SaaS Mobility", "F&B": "F&B", Mobility: "Mobility" };
export interface Facts {
  all: Fact[]; mobTab: boolean; mobUpdated: string | null;
  /** mảng có số theo ngày */
  daily: Record<Seg, boolean>;
  /** các ngày có số của từng mảng, tăng dần */
  days: Record<Seg, string[]>;
  /** ngày có số gần nhất (không vượt hôm nay) */
  lastDay: string | null;
  names: Map<string, string>;
  byDay: Map<string, Fact[]>;
  /** khóa nhóm (G:…) → các mã KH (pháp nhân) trong nhóm */
  members: Map<string, string[]>;
}
/** Khóa hiển thị của một khách Travel: nhóm đối soát nếu Master Data có, không thì chính mã KH */
export const grpKey = (D: DataSet, ma: string) => D.grp?.[ma]?.k || ma;
/** Tên / nhóm KH / PM của một khóa hiển thị (nhóm hoặc pháp nhân) */
export function custInfo(C: Ctx, k: string): { ten: string; nhom: string; pm: string } {
  const F = facts(C), ms = F.members.get(k);
  if (!ms) { const c = C.cust.get(k); return { ten: F.names.get(k) || c?.ten_viet_tat || c?.ten_kh || k, nhom: c?.nhom || "", pm: c?.pm || "" }; }
  const g = C.D.grp?.[ms[0]];
  const pms = ms.map((m) => C.cust.get(m)?.pm).filter(Boolean) as string[];
  const pm = g?.pm || pms.sort((a, b) => pms.filter((x) => x === b).length - pms.filter((x) => x === a).length)[0] || "";
  return { ten: F.names.get(k) || k, nhom: C.cust.get(ms[0])?.nhom || "N1", pm };
}
const cache = new WeakMap<Ctx, Facts>();
export function facts(C: Ctx): Facts {
  const hit = cache.get(C);
  if (hit) return hit;
  const D = C.D, cfg = mobCfg(D);
  const all: Fact[] = [];
  const names = new Map<string, string>();
  D.customers.forEach((c) => names.set(c.ma_kh, c.ten_viet_tat || c.ten_kh));
  const members = new Map<string, string[]>();
  Object.entries(D.grp || {}).forEach(([ma, g]) => {
    const ten = /^\d{8,14}(-\d{3})?$/.test(g.ten.trim()) ? D.customers.find((c) => c.ma_kh === ma)?.ten_kh || g.ten : g.ten;
    if (!names.has(g.k) || /^\d/.test(names.get(g.k) || "")) names.set(g.k, ten);
    const a = members.get(g.k) || []; a.push(ma); members.set(g.k, a);
  });
  const mob = D.mob && D.mob.rows.length ? D.mob : null;
  D.gmv.forEach((r) => {
    const seg: Seg | null = SEG_DV.ts.includes(r.dich_vu) ? "ts" : SEG_DV.m.includes(r.dich_vu) ? "m" : null;
    if (!seg) return;
    // Mobility lấy từ tab Mobility; riêng SaaS Mobility vẫn ở fin_gmv
    if (seg === "m" && mob && r.dich_vu === "Mobility") return;
    const ngay = r.ngay && /^\d{4}-\d{2}-\d{2}$/.test(r.ngay) ? r.ngay : null;
    const gmvC = r.gmv_co_gv == null ? r.gmv : Number(r.gmv_co_gv);
    const ckR = seg === "ts" ? Number((r as { chiet_khau?: number | null }).chiet_khau || 0) : 0;
    all.push({ seg, ky: ngay ? kyOfDate(ngay) : r.ky, ngay, kh: seg === "ts" ? grpKey(D, r.ma_kh) : r.ma_kh, ncc: r.ma_ncc || "", dv: SVC_NAME[r.dich_vu] || r.dich_vu, gmv: r.gmv, gv: r.gia_von, gmvC, ckT: seg === "ts" && !D.dvOnly ? ckR : 0, ckB: ckR });
  });
  // Chiết khấu Travel: kỳ nào fin_gmv chưa có chiet_khau (chưa dựng lại) thì lấy thẳng từ bảng kê đã nạp (fin_src_kh)
  //  Tab Hotel / Flight (dvOnly): chỉ lấy chiết khấu của mảng đó, chỉ vào cột Chiết khấu (ckB), GMV giữ nguyên.
  if (D.ckKh && D.ckKh.length) {
    const coSan = new Set(all.filter((f) => f.seg === "ts" && f.ckB).map((f) => f.ky));
    const idx = new Map<string, Fact>();
    const put = (k: string, f: Fact) => { if (!idx.has(k)) idx.set(k, f); };
    all.forEach((f) => { if (f.seg !== "ts") return; put(`${f.ky}|${f.ngay || ""}|${f.kh}|${f.dv}`, f); put(`${f.ky}||${f.kh}|${f.dv}`, f); });
    D.ckKh.forEach(([ky, ngay, ma, c, loai]) => {
      const dv = loai === "flight" ? "Flight" : "Hotel";
      if (coSan.has(ky) || !c || (D.dvOnly && D.dvOnly !== dv)) return;
      const kh = grpKey(D, ma), nd = ngay && /^\d{4}-\d{2}-\d{2}$/.test(ngay) && kyOfDate(ngay) === ky ? ngay : null;
      const dvT = SVC_NAME[dv] || dv;
      const f = idx.get(`${ky}|${nd || ""}|${kh}|${dvT}`) || idx.get(`${ky}||${kh}|${dvT}`);
      const t = D.dvOnly ? 0 : c;
      if (f) { f.ckB = (f.ckB || 0) + c; f.ckT = (f.ckT || 0) + t; }
      else all.push({ seg: "ts", ky, ngay: nd, kh, ncc: "", dv: dvT, gmv: 0, gv: 0, gmvC: 0, ckT: t, ckB: c });
    });
  }
  if (mob) {
    Object.entries(mob.names).forEach(([k, n]) => { if (!names.has(k)) names.set(k, n); });
    // Chiết khấu khách hàng (Mobility): công thức theo loại CK ở Master data MLX (CK 4 / CK 5 lũy tiến, CK đặc biệt x%, SGS),
    // tính trên GMV XPAY của khách trong tháng; chưa có loại CK → % cũ. Chia về từng ngày = chiết khấu lũy kế đến ngày đó − đến hôm trước.
    const CK = mob.ck || {}, run = new Map<string, { t: number; t7: number; ck: number }>();
    const ckOf = (key: string, t: number, t7: number) => { const c = CK[key]; if (!c) return 0; const rule = parseRule(c.r);
      if (rule?.kind === "SGS") { const ck1 = Math.round(t7 * 0.02); return Math.round(ck1 + (t - ck1) * 0.085); }   // giống computeDiscount (SGS) — chỉ có tổng chuyến ≥ 700k
      if (rule?.kind === "UNKNOWN") return 0;
      return computeDiscount([t], rule, c.p).discount; };
    [...mob.rows].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).forEach(([d, key, u, g, , g7]) => {
      const ky = kyOfDate(d), rk = `${key}|${ky}`, o = run.get(rk) || { t: 0, t7: 0, ck: 0 };
      o.t += g; o.t7 += g7 || 0; const tot = ckOf(key, o.t, o.t7), ck = tot - o.ck; o.ck = tot; run.set(rk, o);
      all.push({ seg: "m", ky, ngay: d, kh: key, ncc: u, dv: "Mobility", gmv: g, gv: g * (1 - cfg.rate(u)), gmvC: g, ck });
    });
  }
  const byDay = new Map<string, Fact[]>();
  all.forEach((f) => { if (!f.ngay) return; const k = `${f.seg}|${f.ngay}`; const a = byDay.get(k) || []; a.push(f); byDay.set(k, a); });
  const dset = (seg: Seg) => Array.from(new Set(all.filter((f) => f.seg === seg && f.ngay).map((f) => f.ngay as string))).sort();
  const days = { ts: dset("ts"), m: dset("m") };
  const today = todayIso();
  const lastDay = [...days.ts, ...days.m].filter((d) => d <= today).sort().slice(-1)[0] || null;
  const out: Facts = { members, all, mobTab: !!mob, mobUpdated: D.mob?.updated_at ?? null, daily: { ts: days.ts.length > 0, m: days.m.length > 0 }, days, lastDay, names, byDay };
  cache.set(C, out);
  return out;
}
/** Kỳ có số thực tế (file GMV hoặc giao dịch Mobility) */
export function hasAnyActual(C: Ctx, ky: string): boolean {
  return hasActual(C, ky) || facts(C).all.some((f) => f.ky === ky && f.gmv);
}

/** Số phát sinh của một mảng trong một ngày.
 *  Travel & SaaS: ngày SAU ngày cuối cùng đã up số → lấy số của ngày có số gần nhất (from = ngày lấy số);
 *  ngày nằm trong khoảng đã up mà không có giao dịch là 0.
 *  Mobility: giao dịch thật, ngày không có giao dịch là 0. */
export function dayFacts(C: Ctx, seg: Seg, day: string): { fs: Fact[]; from: string | null } {
  const F = facts(C);
  const own = F.byDay.get(`${seg}|${day}`);
  if (own) return { fs: own, from: day };
  if (seg !== "ts") return { fs: [], from: null };
  const ds = F.days.ts;
  if (!ds.length || day <= ds[ds.length - 1]) return { fs: [], from: day };
  let lo = 0, hi = ds.length - 1, best = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (ds[mid] < day) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  if (best < 0) return { fs: [], from: null };
  return { fs: F.byDay.get(`ts|${ds[best]}`) || [], from: ds[best] };
}

export function sumOf(fs: Fact[]): Sum {
  const gmv = sum(fs, (f) => f.gmv), gv = sum(fs, (f) => f.gv), gmvC = sum(fs, (f) => f.gmvC);
  const kh = new Set(fs.filter((f) => f.gmv > 0 && !laTong(f.kh)).map((f) => f.kh)).size;
  const ck = sum(fs, (f) => f.ck || 0);
  const ckT = sum(fs, (f) => f.ckT || 0), ckB = sum(fs, (f) => f.ckB || 0);
  return { gmv, gv, gmvC, nr: gmvC - gv - ck, kh, ck, ckT, ckB };
}
const add = (a: Sum, b: Sum): Sum => ({ gmv: a.gmv + b.gmv, gv: a.gv + b.gv, gmvC: a.gmvC + b.gmvC, nr: a.nr + b.nr, kh: a.kh + b.kh, ck: (a.ck || 0) + (b.ck || 0), ckT: (a.ckT || 0) + (b.ckT || 0), ckB: (a.ckB || 0) + (b.ckB || 0) });
const scale = (s: Sum, k: number): Sum => ({ gmv: s.gmv * k, gv: s.gv * k, gmvC: s.gmvC * k, nr: s.nr * k, kh: s.kh * k, ck: (s.ck || 0) * k, ckT: (s.ckT || 0) * k, ckB: (s.ckB || 0) * k });

/* ---------------- Cửa sổ thời gian ---------------- */
export interface Win {
  mode: Mode; ky: string; ngay: string;
  curL: string; prevL: string; avgL: string;
  /** kỳ đang chạy: so với cùng số ngày của kỳ trước */
  cutDom: number | null;
  /** chế độ ngày: ngày hôm qua và 7 ngày trước ngày đang xem */
  yday: string; last7: string[];
}
const dom = (d: string) => Number(d.slice(8, 10));
export function makeWin(C: Ctx, mode: Mode, ky: string, ngay?: string): Win {
  const F = facts(C);
  const day = ngay || F.lastDay || todayIso();
  const yday = addDays(day, -1), last7 = Array.from({ length: 7 }, (_, i) => addDays(day, -7 + i));
  if (mode === "ngay") return { mode, ky: kyOfDate(day), ngay: day, curL: "hôm nay", prevL: "hôm qua", avgL: "TB 7 ngày", cutDom: null, yday, last7 };
  // Kỳ đang chạy (ngày có số gần nhất chưa tới cuối kỳ): so cùng số ngày với kỳ trước
  const lastIn = F.all.reduce<string | null>((m, f) => (f.ky === ky && f.ngay && (!m || f.ngay > m) ? f.ngay : m), null);
  const running = !!lastIn && lastIn < kyEnd(ky) && kyOfDate(todayIso()) === ky;
  const cutDom = running ? dom(lastIn as string) : null;
  const p = kyAdd(ky, -1);
  return { mode, ky, ngay: day, curL: running ? `${ky} tới ${(lastIn as string).slice(8, 10)}/${(lastIn as string).slice(5, 7)}` : ky,
    prevL: running ? `cùng kỳ ${p}` : `kỳ ${p}`, avgL: "", cutDom, yday, last7 };
}

/** Các dòng của một mảng trong cửa sổ: cur = hiện tại, prev = kỳ trước / hôm qua, avg = 7 ngày (chưa chia) */
export function windowFacts(C: Ctx, W: Win, seg: Seg, which: "cur" | "prev" | "avg"): Fact[] {
  const F = facts(C);
  if (W.mode === "ngay") {
    const ds = which === "cur" ? [W.ngay] : which === "prev" ? [W.yday] : W.last7;
    return ds.flatMap((d) => dayFacts(C, seg, d).fs);
  }
  if (which === "avg") return [];
  const k = which === "cur" ? W.ky : kyAdd(W.ky, -1);
  return F.all.filter((f) => f.seg === seg && f.ky === k && (which === "cur" || W.cutDom == null || !f.ngay || dom(f.ngay) <= W.cutDom));
}
/** TB 7 ngày: tiền chia 7; số khách = trung bình số khách phát sinh mỗi ngày */
function avgSum(C: Ctx, W: Win, seg: Seg): Sum {
  let s = ZERO;
  W.last7.forEach((d) => { s = add(s, sumOf(dayFacts(C, seg, d).fs)); });
  return scale(s, 1 / 7);
}

/* ---------------- Kế hoạch ---------------- */
export interface Plan { gmv: number; nr: number; kh: number }
/** Tỷ lệ chiết khấu NCC Mobility bình quân theo cơ cấu đơn vị đã phát sinh trong kỳ (chưa có thì lấy mặc định) */
function mobRate(C: Ctx, ky: string): number {
  const cfg = mobCfg(C.D), fs = facts(C).all.filter((f) => f.seg === "m" && f.dv === "Mobility" && f.ky === ky && f.gmv > 0);
  const g = sum(fs, (f) => f.gmv);
  return g ? sum(fs, (f) => f.gmv - f.gv) / g : cfg.def;
}
/** Kế hoạch Mobility lấy theo tab Mobility (kế hoạch ngày đã thay theo lộ trình). day: chỉ một ngày; không có: cả kỳ.
 *  GMV = tổng kế hoạch các ngày; khách active = DN active 30 ngày kế hoạch ở ngày cuối kỳ. Không có kế hoạch tab → null */
function mobTabPlan(C: Ctx, ky: string, day?: string): { gmv: number; kh: number } | null {
  const P = C.D.mob?.plan;
  if (!P || !P.length) return null;
  const ds = P.filter(([d]) => (day ? d === day : kyOfDate(d) === ky));
  if (!ds.length) return null;
  return { gmv: sum(ds, (p) => p[1]), kh: ds[ds.length - 1][2] };
}
export function planOf(C: Ctx, seg: Seg | null, ky: string, day?: string): Plan {
  const D = C.D, T = D.targets.find((t) => t.ky === ky);
  const mp = seg !== "ts" ? mobTabPlan(C, ky, day) : null;
  if (!T && !mp) return { gmv: 0, nr: 0, kh: 0 };
  const nd = day ? daysIn(ky) : 1;
  if (!T) { const m: Plan = { gmv: mp!.gmv, nr: mp!.gmv * mobRate(C, ky), kh: day ? 0 : mp!.kh }; return m; }
  const n = (v: number | null | undefined) => Number(v || 0), tm = (k: string) => num(D, k);
  // tab một mảng: kế hoạch GMV & Net revenue của riêng mảng đó (kế hoạch số khách không tách theo mảng)
  if (D.dvOnly && seg !== "m") {
    const g = D.dvOnly === "Hotel" ? n(T.gmv_hotel) : n(T.gmv_flight), mg = tm(D.dvOnly === "Hotel" ? "target_margin_hotel" : "target_margin_flight");
    const nd2 = day ? daysIn(ky) : 1;
    return { gmv: g / nd2, nr: (g * mg) / nd2, kh: 0 };
  }
  const ts: Plan = { gmv: n(T.gmv_hotel) + n(T.gmv_flight) + n(T.gmv_saas_t) + n(T.gmv_fnb),
    nr: n(T.gmv_hotel) * tm("target_margin_hotel") + n(T.gmv_flight) * tm("target_margin_flight") + n(T.gmv_saas_t) * tm("target_margin_saas") + n(T.gmv_fnb) * tm("target_margin_fnb"),
    kh: n(T.kh_n1) };
  // Mobility: kế hoạch tab Mobility nếu có; SaaS Mobility vẫn theo kế hoạch trong file
  const mobG = mp ? mp.gmv : (n(T.gmv_n2) + n(T.gmv_n3) + n(T.gmv_n4) + n(T.gmv_n5)) / nd;
  const saasM = n(T.gmv_saas_m) / nd;
  const m: Plan = { gmv: mobG + saasM, nr: mobG * (mp ? mobRate(C, ky) : tm("target_margin_mobility")) + saasM * tm("target_margin_saas"),
    kh: day ? 0 : mp ? mp.kh : n(T.kh_n2) + n(T.kh_n3) + n(T.kh_n4) + n(T.kh_n5) };
  const tsP: Plan = day ? { gmv: ts.gmv / nd, nr: ts.nr / nd, kh: 0 } : ts;
  if (seg === "ts") return tsP;
  if (seg === "m") return m;
  return { gmv: tsP.gmv + m.gmv, nr: tsP.nr + m.nr, kh: tsP.kh + m.kh };
}
export const daysIn = (ky: string) => Number(kyEnd(ky).slice(8, 10));

/* ---------------- GMV dự phóng hết kỳ (chỉ kỳ đang chạy) ----------------
   Theo đà so với cùng kỳ tháng trước: dự phóng = GMV kỳ này tới ngày d × (GMV cả tháng trước ÷ GMV tháng trước tới ngày d).
   Tháng trước không có số tới ngày d (hoặc quá ít, < 10% cả tháng) → bình quân ngày: GMV kỳ này ÷ d × số ngày của kỳ. */
export const PROJ_TIP = "GMV dự phóng hết tháng = GMV kỳ này tới ngày d × (GMV cả tháng trước ÷ GMV tháng trước tới ngày d) — giữ đà tăng/giảm so với cùng kỳ tháng trước. Tháng trước không có (hoặc quá ít) số tới ngày d thì = GMV kỳ này ÷ d × số ngày của tháng.";
export function projGmv(W: Win, cur: number, prevCut: number, prevFull: number): number | null {
  if (W.mode === "ngay" || W.cutDom == null) return null;
  if (prevCut > 0 && prevFull > 0 && prevCut >= prevFull * 0.1) return (cur * prevFull) / prevCut;
  return (cur / W.cutDom) * daysIn(W.ky);
}
/** Cửa sổ cả kỳ trước (không cắt theo ngày) — để lấy GMV cả tháng trước */
export const fullWin = (W: Win): Win => ({ ...W, cutDom: null });

/* ---------------- Một khối số liệu: hiện tại + các mốc so sánh ---------------- */
export interface Block {
  cur: Sum; prev: Sum; avg: Sum | null; plan: Plan;
  /** chế độ ngày nhưng mảng chưa có số theo ngày */
  noDaily: boolean;
  /** Travel & SaaS chế độ ngày: ngày đang xem chưa up số, đang lấy số của ngày này */
  carried: string | null;
}
export function block(C: Ctx, W: Win, seg: Seg | null): Block {
  const F = facts(C);
  const segs: Seg[] = seg ? [seg] : ["ts", "m"];
  let cur = ZERO, prev = ZERO, avg: Sum | null = W.mode === "ngay" ? ZERO : null;
  segs.forEach((s) => {
    cur = add(cur, sumOf(windowFacts(C, W, s, "cur")));
    prev = add(prev, sumOf(windowFacts(C, W, s, "prev")));
    if (avg) avg = add(avg, avgSum(C, W, s));
  });
  // số khách gộp hai mảng: đếm khách không trùng
  if (!seg) {
    const kh = (w: "cur" | "prev") => new Set(segs.flatMap((s) => windowFacts(C, W, s, w)).filter((f) => f.gmv > 0 && !laTong(f.kh)).map((f) => f.kh)).size;
    cur = { ...cur, kh: kh("cur") }; prev = { ...prev, kh: kh("prev") };
  }
  // chế độ ngày: Travel & SaaS chia đều kế hoạch tháng; Mobility lấy đúng kế hoạch của ngày đó ở tab Mobility
  const plan = planOf(C, seg, W.ky, W.mode === "ngay" ? W.ngay : undefined);
  const noDaily = W.mode === "ngay" && !segs.some((s) => F.daily[s]);
  let carried: string | null = null;
  if (W.mode === "ngay" && segs.includes("ts") && F.daily.ts) { const d = dayFacts(C, "ts", W.ngay).from; if (d && d !== W.ngay) carried = d; }
  return { cur, prev, avg, plan, noDaily, carried };
}

/* ---------------- Chia theo mảng / khách / NCC ---------------- */
export interface DimRow { k: string; ten: string; sub: string; cur: Sum; cmp: Sum }
/** Khóa của một dòng phát sinh theo chiều chia */
export const dimKey = (f: Fact, dim: Dim) => (dim === "dv" ? f.dv : dim === "kh" ? f.kh : f.ncc || "—");
/** flt: chỉ lấy các dòng thỏa điều kiện (vd. chi tiết một khách theo NCC) */
export function byDim(C: Ctx, W: Win, seg: Seg, dim: Dim, flt?: (f: Fact) => boolean): DimRow[] {
  const F = facts(C), sup = new Map(C.D.suppliers.map((s) => [s.ma_ncc, s]));
  const keyOf = (f: Fact) => dimKey(f, dim);
  const g = new Map<string, { c: Fact[]; p: Fact[] }>();
  const put = (fs: Fact[], w: "c" | "p") => fs.forEach((f) => { if (flt && !flt(f)) return; const k = keyOf(f), o = g.get(k) || { c: [], p: [] }; o[w].push(f); g.set(k, o); });
  put(windowFacts(C, W, seg, "cur"), "c");
  put(windowFacts(C, W, seg, W.mode === "ngay" ? "avg" : "prev"), "p");
  const k7 = W.mode === "ngay" ? 1 / 7 : 1;
  return Array.from(g.entries()).map(([k, o]) => {
    const c = dim === "kh" ? custInfo(C, k) : null, s = sup.get(k);
    const ten = dim === "dv" ? k : dim === "kh" ? c!.ten : k === "—" ? "Chưa gán NCC" : nccTen(k, C.D.suppliers) || s?.ten_ncc || k;
    const nm = F.members.get(k)?.length || 0;
    const sub = dim === "kh" ? [c!.nhom, c!.pm ? "PM " + c!.pm : "", nm > 1 ? `${nm} pháp nhân` : ""].filter(Boolean).join(" · ") : dim === "ncc" ? s?.nganh || "" : "";
    const cmp = scale(sumOf(o.p), k7);
    if (W.mode === "ngay") cmp.kh = sumOf(o.p).kh / 7;
    return { k, ten, sub, cur: sumOf(o.c), cmp };
  }).sort((a, b) => b.cur.gmv - a.cur.gmv || b.cmp.gmv - a.cmp.gmv);
}
/** Giữ n dòng đầu, gộp phần còn lại thành một dòng */
export function topRest(rows: DimRow[], n: number, label = "Còn lại"): DimRow[] {
  if (rows.length <= n + 1) return rows;
  const rest = rows.slice(n);
  return [...rows.slice(0, n), { k: "__rest", ten: `${label} (${rest.length})`, sub: "", cur: rest.reduce((s, r) => add(s, r.cur), ZERO), cmp: rest.reduce((s, r) => add(s, r.cmp), ZERO) }];
}

/* ---------------- Cầu nối GMV theo khách (kỳ trước → kỳ này) ---------------- */
export type BrCat = "new" | "up" | "down" | "lost" | "same";
export interface FBridge { prev: number; cur: number; nw: number; up: number; down: number; lost: number; nNew: number; nUp: number; nDown: number; nLost: number;
  by: { k: string; a: number; b: number; d: number; n: number }[];
  /** từng khách: GMV kỳ trước (a), kỳ này (b), nhóm (PM / đơn vị), loại thay đổi */
  list: { k: string; a: number; b: number; d: number; grp: string; cat: BrCat }[] }
export function bridgeOf(C: Ctx, W: Win, seg: Seg, groupBy: (f: Fact) => string): FBridge {
  const per = (fs: Fact[]) => { const m = new Map<string, number>(); fs.forEach((f) => { if (!laTong(f.kh)) m.set(f.kh, (m.get(f.kh) || 0) + f.gmv); }); return m; };
  const cf = windowFacts(C, W, seg, "cur"), pf = windowFacts(C, W, seg, "prev");
  const cur = per(cf), prv = per(pf);
  const grp = new Map<string, string>();
  [...cf, ...pf].forEach((f) => { if (!grp.has(f.kh)) grp.set(f.kh, groupBy(f)); });
  const o: FBridge = { prev: 0, cur: 0, nw: 0, up: 0, down: 0, lost: 0, nNew: 0, nUp: 0, nDown: 0, nLost: 0, by: [], list: [] };
  const by = new Map<string, { k: string; a: number; b: number; d: number; n: number }>();
  new Set([...Array.from(cur.keys()), ...Array.from(prv.keys())]).forEach((k) => {
    const a = prv.get(k) || 0, b = cur.get(k) || 0, d = b - a;
    o.prev += a; o.cur += b;
    let cat: BrCat = "same";
    if (a <= 0 && b > 0) { o.nw += b; o.nNew++; cat = "new"; } else if (a > 0 && b <= 0) { o.lost += d; o.nLost++; cat = "lost"; }
    else if (d > 0) { o.up += d; o.nUp++; cat = "up"; } else if (d < 0) { o.down += d; o.nDown++; cat = "down"; }
    const gk = grp.get(k) || "—", x = by.get(gk) || { k: gk, a: 0, b: 0, d: 0, n: 0 };
    o.list.push({ k, a, b, d, grp: gk, cat });
    x.a += a; x.b += b; x.d += d; x.n += b > 0 ? 1 : 0; by.set(gk, x);
  });
  o.by = Array.from(by.values()).sort((x, y) => x.d - y.d);
  return o;
}

/* ---------------- Net revenue theo khách trong cửa sổ hiện tại ---------------- */
export function nrByCustomer(C: Ctx, W: Win, seg: Seg): { k: string; ten: string; sub: string; gmv: number; gmvC: number; nr: number }[] {
  const F = facts(C), m = new Map<string, { gmv: number; gmvC: number; nr: number }>();
  windowFacts(C, W, seg, "cur").forEach((f) => { if (laTong(f.kh)) return; const o = m.get(f.kh) || { gmv: 0, gmvC: 0, nr: 0 }; o.gmv += f.gmv; o.gmvC += f.gmvC; o.nr += f.gmvC - f.gv - (f.ck || 0); m.set(f.kh, o); });
  return Array.from(m.entries()).map(([k, o]) => { const c = seg === "ts" ? custInfo(C, k) : { ten: F.names.get(k) || k, nhom: C.cust.get(k)?.nhom || "", pm: C.cust.get(k)?.pm || "" }; return { k, ten: c.ten, sub: [c.nhom, c.pm ? "PM " + c.pm : ""].filter(Boolean).join(" · "), ...o }; })
    .sort((a, b) => b.nr - a.nr);
}

/* ---------------- Thu đúng hạn của một mảng (kỳ nợ gần nhất đã có khoản đến hạn) ---------------- */
export function onTimeSeg(C: Ctx, ky: string, seg: Seg | null): { rate: number | null; ky: string } {
  const gs = seg ? SEG_GROUPS[seg] : ["N1", "N2", "N3", "N4", "N5"];
  for (let i = 0; i < 4; i++) {
    const k = kyAdd(ky, -i), o = onTimeByGroup(C, k);
    const os = gs.map((g) => o[g]).filter((x) => x && ok(x.rate));
    const judged = sum(os, (x) => x.billed - x.notDue);
    if (judged > 0) return { rate: sum(os, (x) => x.onTime) / judged, ky: k };
  }
  return { rate: null, ky };
}

/* ---------------- Xuất hóa đơn & thu tiền theo tháng (phải thu) ---------------- */
export interface InvMonth { ky: string; inv: number; col: number; bal: number }
export interface InvCol { months: InvMonth[]; totInv: number; totCol: number; noDate: number; day: { inv: number; col: number; avgInv: number; avgCol: number } | null }
/** Ngày xuất hóa đơn: ngày hóa đơn → ngày gửi bảng kê → ngày đầu tháng sau kỳ nợ */
const invDate = (r: { ngay_hd: string | null; ngay_gui_bk: string | null; ky: string }) => r.ngay_hd || r.ngay_gui_bk || addDays(kyEnd(r.ky), 1);
/** Ngày thu: ngày thu đủ → ngày thu gần nhất */
const colDate = (r: { ngay_thu_du: string | null; ngay_thu_gan_nhat: string | null }) => r.ngay_thu_du || r.ngay_thu_gan_nhat || null;
export function invCol(C: Ctx, toKy: string, n = 6, W?: Win): InvCol {
  const rows = C.D.ar.filter((r) => r.so_tien > 0);
  const kys = Array.from({ length: n }, (_, i) => kyAdd(toKy, i - n + 1));
  const col = rows.map((r) => ({ d: colDate(r), v: Math.min(r.da_thu || 0, r.so_tien) })).filter((x) => x.v > 0);
  const noDate = sum(col.filter((x) => !x.d), (x) => x.v);
  const months = kys.map((k) => {
    const end = kyEnd(k);
    return {
      ky: k,
      inv: sum(rows.filter((r) => kyOfDate(invDate(r)) === k), (r) => r.so_tien),
      col: sum(col.filter((x) => x.d && kyOfDate(x.d) === k), (x) => x.v),
      bal: sum(rows.filter((r) => invDate(r) <= end), (r) => r.so_tien) - sum(col.filter((x) => x.d && x.d <= end), (x) => x.v),
    };
  });
  let day: InvCol["day"] = null;
  if (W && W.mode === "ngay") {
    const d = W.ngay, a = W.last7[0], y = W.yday;
    day = {
      inv: sum(rows.filter((r) => invDate(r) === d), (r) => r.so_tien), col: sum(col.filter((x) => x.d === d), (x) => x.v),
      avgInv: sum(rows.filter((r) => invDate(r) >= a && invDate(r) <= y), (r) => r.so_tien) / 7,
      avgCol: sum(col.filter((x) => x.d && x.d >= a && x.d <= y), (x) => x.v) / 7,
    };
  }
  return { months, totInv: sum(rows, (r) => r.so_tien), totCol: sum(col, (x) => x.v), noDate, day };
}

/** Kỳ gần nhất (không vượt tháng hiện tại) có số thực tế */
export function latestActualKy(C: Ctx): string | null {
  const now = kyIdx(kyOfDate(todayIso()));
  return C.periods.filter((p) => kyIdx(p) <= now && hasAnyActual(C, p)).slice(-1)[0] || null;
}

/* ---------------- Dựng ngữ cảnh cho dashboard ----------------
   Bọc makeCtx(mergeEdits(D)) với hai quy tắc thêm:
   1. Ngày gửi bảng kê luôn lấy theo bảng tổng (sửa ở mức kỳ), kể cả khi có số sửa riêng của một hóa đơn.
   2. Danh sách kỳ có thêm các tháng có giao dịch ở tab Mobility. */
export function dashCtx(D0: DataSet): Ctx {
  // tên viết tắt là mã số thuế (vd. 2500260507) thì hiển thị tên đầy đủ
  D0 = { ...D0, customers: D0.customers.map((c) => (c.ten_viet_tat && /^\d{8,14}(-\d{3})?$/.test(c.ten_viet_tat.trim()) ? { ...c, ten_viet_tat: null } : c)) };
  const D = mergeEdits(D0);
  const kyLevel = new Map(D0.arEdits.filter((e) => !e.so_ct && !e.tu_tao && !e.xoa && e.ngay_gui_bk).map((e) => [`${e.ma_kh}|${e.ky}`, e.ngay_gui_bk as string]));
  // 3. Kỳ đã đánh dấu "đã gửi bảng kê" (chưa có ngày gửi)
  const daGui = new Set(D0.arEdits.filter((e) => e.da_gui_bk && !e.xoa).map((e) => `${e.ma_kh}|${e.ky}`));
  const ar = kyLevel.size || daGui.size ? D.ar.map((r) => {
    const k = `${r.ma_kh}|${r.ky}`, g = kyLevel.get(k);
    const o = g && g !== r.ngay_gui_bk ? { ...r, ngay_gui_bk: g, nguonBK: "web" as const } : r;
    return daGui.has(k) ? { ...o, daGui: true } : o;
  }) : D.ar;
  const C = makeCtx({ ...D, ar: arTheoGmv(D0, { ...D, ar }) });
  const mobKys = Array.from(new Set((D0.mob?.rows || []).map((r) => kyOfDate(r[0]))));
  const periods = Array.from(new Set([...C.periods, ...mobKys])).filter((k) => ok(kyIdx(k))).sort((a, b) => kyIdx(a) - kyIdx(b));
  return { ...C, periods };
}

/* ---------------- Phải thu Travel theo GMV ----------------
   Với khách Travel & SaaS, ở các kỳ đã có bảng kê khách hàng (fin_gmv nguon 'bk'):
     · phải thu của khách × kỳ = GMV bảng kê (Tổng thành tiền) các mảng Travel & SaaS của kỳ đó;
     · đã thu, ngày thu, số hóa đơn, ngày hóa đơn, ngày đến hạn vẫn theo sổ công nợ phải thu.
   Có hóa đơn trong sổ: phải thu từng hóa đơn quy theo tỷ trọng để tổng bằng GMV.
   Chưa có hóa đơn (vd. kỳ chưa xuất): thêm một dòng phải thu, đến hạn = cuối kỳ + credit term.
   Kỳ có số phải thu sửa tay trên web thì giữ số sửa tay. Kỳ chưa có bảng kê thì giữ số trong sổ. */
function arTheoGmv(D0: DataSet, D: DataSet): ArRow[] {
  const bkKy = new Set(D.gmv.filter((r) => r.nguon === "bk").map((r) => r.ky));
  if (!bkKy.size) return D.ar;
  const isTs = (ma: string) => segOfCustomer(D, ma) === "ts";
  const gmv = new Map<string, number>();
  D.gmv.forEach((r) => { if (bkKy.has(r.ky) && SEG_DV.ts.includes(r.dich_vu) && isTs(r.ma_kh)) { const k = `${r.ma_kh}|${r.ky}`; gmv.set(k, (gmv.get(k) || 0) + r.gmv); } });
  const suaTien = new Set(D0.arEdits.filter((e) => e.so_tien != null && !e.xoa).map((e) => `${e.ma_kh}|${e.ky}`));
  const fileTot = new Map<string, number>();
  D.ar.forEach((r) => { const k = `${r.ma_kh}|${r.ky}`; if (gmv.has(k)) fileTot.set(k, (fileTot.get(k) || 0) + r.so_tien); });
  const out: ArRow[] = D.ar.map((r) => {
    const k = `${r.ma_kh}|${r.ky}`, g = gmv.get(k), t = fileTot.get(k);
    if (g == null || suaTien.has(k) || !t) return r;
    const so_tien = Math.round((r.so_tien * g) / t), da = r.da_thu || 0;
    return { ...r, so_tien, theoGmv: true, ngay_thu_du: da >= so_tien - 1 ? r.ngay_thu_du || r.ngay_thu_gan_nhat : null };
  });
  const cust = new Map(D.customers.map((c) => [c.ma_kh, c]));
  gmv.forEach((g, k) => {
    if (fileTot.get(k) || suaTien.has(k) || Math.abs(g) < 1) return;
    const [ma_kh, ky] = k.split("|");
    const term = Number(cust.get(ma_kh)?.credit_term ?? 0) || 0;
    out.push({ ma_kh, ky, so_ct: null, ngay_gui_bk: null, ngay_hd: null, ngay_den_han: addDays(kyEnd(ky), term), so_tien: Math.round(g), da_thu: 0, ngay_thu_du: null, ngay_thu_gan_nhat: null, theoGmv: true } as ArRow);
  });
  return out;
}

/* ---------------- Gộp công nợ phải thu theo nhóm (để hiển thị) ---------------- */
type ArC = { ma_kh: string; ten: string; g: string; pm: string; b: number[]; tot: number; od: number };
/** A.customers (theo pháp nhân) → theo nhóm Master Data; ma_kh của dòng gộp là khóa nhóm */
export function groupArCustomers(C: Ctx, list: ArC[]): ArC[] {
  const by = new Map<string, ArC & { n: number }>();
  list.forEach((c) => {
    const k = grpKey(C.D, c.ma_kh), info = k === c.ma_kh ? null : custInfo(C, k);
    const o = by.get(k) || { ma_kh: k, ten: info?.ten || c.ten, g: info?.nhom || c.g, pm: info?.pm || c.pm, b: [0, 0, 0, 0, 0], tot: 0, od: 0, n: 0 };
    c.b.forEach((x, i) => (o.b[i] += x)); o.tot += c.tot; o.od += c.od; o.n++;
    by.set(k, o);
  });
  return Array.from(by.values()).sort((a, b) => b.tot - a.tot);
}

/* ---------------- Chuyến đi (Trip ID): GMV thay đổi do số chuyến hay giá trị mỗi chuyến ----------------
   Một chuyến = một Trip ID trên bảng kê; hotel và flight cùng Trip ID là cùng chuyến. Không có Trip ID thì mỗi booking
   là một chuyến. Số chuyến chỉ đếm chuyến có GMV > 0 trong kỳ (chuyến chỉ có dòng hoàn không tính là chuyến).
     ΔGMV = (Số chuyến kỳ này − kỳ trước) × GMV/chuyến kỳ trước   ← do số chuyến
          + (GMV/chuyến kỳ này − kỳ trước) × Số chuyến kỳ này      ← do giá trị mỗi chuyến
   GMV/chuyến = GMV của mọi chuyến ÷ số chuyến có GMV > 0. */
export interface TripSide { n: number; gmv: number; avg: number; hotelOnly: number; flightOnly: number; both: number }
export interface TripRow { k: string; prev: TripSide; cur: TripSide; d: number; dN: number; dAvg: number }
function tripSide(list: { trip: string; loai: string; gmv: number }[]): TripSide {
  const by = new Map<string, { g: number; h: boolean; f: boolean }>();
  list.forEach((x) => { const o = by.get(x.trip) || { g: 0, h: false, f: false }; o.g += x.gmv; if (x.loai === "hotel") o.h = true; else o.f = true; by.set(x.trip, o); });
  const ts = Array.from(by.values()), pos = ts.filter((t) => t.g > 0);
  const gmv = sum(ts, (t) => t.g), n = pos.length;
  return { n, gmv, avg: n ? gmv / n : 0, hotelOnly: pos.filter((t) => t.h && !t.f).length, flightOnly: pos.filter((t) => t.f && !t.h).length, both: pos.filter((t) => t.h && t.f).length };
}
export function tripBridge(C: Ctx, W: Win): { total: TripRow; rows: TripRow[]; coTrip: boolean } | null {
  const T = C.D.trips;
  if (!T || !T.length) return null;
  const p = kyAdd(W.ky, -1);
  const cut = W.cutDom;
  const isTs = (ma: string) => !["N2", "N3", "N4", "N5"].includes(C.cust.get(ma)?.nhom || "");
  type X = { k: string; trip: string; loai: string; gmv: number };
  const cur: X[] = [], prev: X[] = [];
  T.forEach(([ky, ma, trip, loai, gmv, ngay]) => {
    if (!isTs(ma)) return;
    const x = { k: grpKey(C.D, ma), trip, loai, gmv };
    if (ky === W.ky) cur.push(x);
    else if (ky === p && (cut == null || Number(String(ngay).slice(8, 10)) <= cut)) prev.push(x);
  });
  const row = (k: string, a: X[], b: X[]): TripRow => {
    const P = tripSide(a), Q = tripSide(b);
    const dN = (Q.n - P.n) * P.avg, dAvg = (Q.avg - P.avg) * Q.n;
    return { k, prev: P, cur: Q, d: Q.gmv - P.gmv, dN, dAvg };
  };
  const keys = Array.from(new Set([...cur, ...prev].map((x) => x.k)));
  const rows = keys.map((k) => row(k, prev.filter((x) => x.k === k), cur.filter((x) => x.k === k))).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return { total: row("__all", prev, cur), rows, coTrip: T.some((t) => !t[2].startsWith("BK:")) };
}

/* ---------------- Ngữ cảnh một mảng (tab Accommodation / Flight) ---------------- */
const dvCache = new WeakMap<Ctx, Map<string, Ctx>>();
/** Ngữ cảnh chỉ gồm GMV / giá vốn / chuyến đi của một mảng; công nợ giữ nguyên */
export function dvCtx(C: Ctx, dv: "Hotel" | "Flight"): Ctx {
  const m = dvCache.get(C) || new Map<string, Ctx>();
  const hit = m.get(dv);
  if (hit) return hit;
  const loai = dv === "Hotel" ? "hotel" : "flight";
  const D = { ...C.D, dvOnly: dv, mob: null, gmv: C.D.gmv.filter((r) => r.dich_vu === dv), trips: C.D.trips ? C.D.trips.filter((t) => t[3] === loai) : C.D.trips, hoanhuy: C.D.hoanhuy ? C.D.hoanhuy.filter((h) => h[2] === loai) : C.D.hoanhuy };
  const out: Ctx = { ...C, D };
  m.set(dv, out); dvCache.set(C, m);
  return out;
}

/* ---------------- Hoàn hủy trong kỳ ----------------
   Dòng hoàn / hủy trên bảng kê: GMV âm (tiền hoàn cho khách) hoặc trạng thái / ghi chú có "hủy" / "hoàn", kể cả dòng
   hủy có phí (GMV dương) và dòng hủy hoàn hết (GMV 0). Chi phí hoàn hủy = tác động lên margin của các dòng này:
     tác động = GMV dòng hoàn/hủy − giá vốn gắn với các dòng đó   (âm = chi phí)
   Dòng chưa có giá vốn (chưa gán NCC) đếm riêng, không tính vào tác động. Chỉ khách Travel (không N2–N5). */
export interface HoanRow { k: string; n: number; tienHoan: number; phiHuy: number; gv: number; tacDong: number }
export interface HoanBlock {
  n: number; nAm: number; tienHoan: number; nDg: number; phiHuy: number; gv: number; tacDong: number; nNull: number;
  byKh: HoanRow[]; byNcc: HoanRow[];
}
export function hoanOf(C: Ctx, W: Win): HoanBlock | null {
  const H = C.D.hoanhuy;
  if (!H || !H.length) return null;
  const isTs = (ma: string) => !["N2", "N3", "N4", "N5"].includes(C.cust.get(ma)?.nhom || "");
  const b: HoanBlock = { n: 0, nAm: 0, tienHoan: 0, nDg: 0, phiHuy: 0, gv: 0, tacDong: 0, nNull: 0, byKh: [], byNcc: [] };
  const kh = new Map<string, HoanRow>(), ncc = new Map<string, HoanRow>();
  const add = (m: Map<string, HoanRow>, k: string, x: { nAm: number; gAm: number; nDg: number; gDg: number; gv: number; nNull: number }) => {
    const o = m.get(k) || { k, n: 0, tienHoan: 0, phiHuy: 0, gv: 0, tacDong: 0 };
    o.n += x.nAm + x.nDg; o.tienHoan += -x.gAm; o.phiHuy += x.gDg; o.gv += x.gv; o.tacDong += x.gAm + x.gDg - x.gv;
    m.set(k, o);
  };
  H.forEach(([ky, ma, , nccKey, nAm, gAm, nDg, gDg, gv, nNull]) => {
    if (ky !== W.ky || !isTs(ma)) return;
    b.nAm += nAm; b.tienHoan += -gAm; b.nDg += nDg; b.phiHuy += gDg; b.gv += gv; b.nNull += nNull;
    const x = { nAm, gAm, nDg, gDg, gv, nNull };
    add(kh, grpKey(C.D, ma), x);
    add(ncc, nccKey || "—", x);
  });
  b.n = b.nAm + b.nDg; b.tacDong = b.phiHuy - b.tienHoan - b.gv;
  b.byKh = Array.from(kh.values()).sort((x, y) => x.tacDong - y.tacDong);
  b.byNcc = Array.from(ncc.values()).sort((x, y) => x.tacDong - y.tacDong);
  return b;
}
