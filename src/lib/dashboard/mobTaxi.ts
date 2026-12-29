import { tokenAdmin, xoaTokenAdmin } from "@/lib/uts/admin-session";
import { adminClient } from "@/lib/dashboard/server";
import { danhSachCongTyAdmin } from "@/lib/uts/corporate-api";
import { mcpBat, layHet } from "@/lib/dashboard/utsMcp";

/**
 * Giao dịch taxi XPAY lấy thẳng từ Card Core (thay cho upload bảng kê Excel mỗi ngày).
 * Nguồn: tài liệu "API dùng trong 4 trang Statement" — trang /statement/taxi:
 *   GET {UTS_CARD_CORE_API_URL}/ops/reports/transactions?product_type=taxi_trip&from&to&cursor&limit
 *   from/to ISO 8601 theo captured_at; trả { corporate, data: Row[], next_cursor }; số tiền dạng chuỗi.
 * Token: phiên dịch vụ admin (giống Tuân thủ), gửi thẳng trong Authorization, không có Bearer.
 * Tên công ty: Card Core chỉ trả corporate_id → tra tên ở Corporate API (UTS_CORPORATE_API_URL).
 */
export const CARD_CORE_ENV = "UTS_CARD_CORE_API_URL";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v).trim());

let tenCache: { at: number; map: Record<string, string> } | null = null;
async function tenCongTy(): Promise<Record<string, string>> {
  if (tenCache && Date.now() - tenCache.at < 3600_000) return tenCache.map;
  const map: Record<string, string> = {};
  for (const c of await danhSachCongTyAdmin("")) if (c.corporate_id) map[c.corporate_id] = c.ten || c.ten_hien_thi || "";
  tenCache = { at: Date.now(), map };
  return map;
}

/** dd/mm/yyyy HH:MM:SS theo giờ Việt Nam (đúng dạng cột "Ngày giao dịch" của file Excel) */
function vnTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  const d = new Date(t + 7 * 3600e3), p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}
const dmy = (ymd: string) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd.split("-").reverse().join("/") : ymd);

async function goi(url: string): Promise<{ data: Row[]; next_cursor?: string | null; corporate?: Row | null }> {
  for (let lan = 0; lan < 2; lan++) {
    const token = await tokenAdmin();
    const r = await fetch(url, { headers: { Authorization: token }, signal: AbortSignal.timeout(30_000), cache: "no-store" });
    if (r.status === 401 && lan === 0) { xoaTokenAdmin(); continue; }
    if (!r.ok) throw new Error(`Card Core trả HTTP ${r.status}${r.status === 401 || r.status === 403 ? " (tài khoản dịch vụ chưa có quyền xem giao dịch thẻ)" : ""}`);
    return (await r.json()) as { data: Row[]; next_cursor?: string | null };
  }
  throw new Error("Card Core từ chối token");
}

/** Mã có thể là "Số giao dịch" của file Excel — trình duyệt tự chọn trường khớp với dữ liệu cũ. */
export const ID_FIELDS = ["capture_external_ref", "external_ref", "auth_external_ref", "booking_ref", "capture_id"] as const;

/**
 * Lấy mọi giao dịch taxi có captured_at trong [from, to] (YYYY-MM-DD, giờ VN, trọn ngày),
 * đổi sang đúng tên cột file Excel để dashboard xử lý chung một đường với upload tay.
 */
export async function layGiaoDichTaxi(from: string, to: string) {
  const base = process.env[CARD_CORE_ENV];
  if (!base) throw new Error(`Chưa cấu hình ${CARD_CORE_ENV} (địa chỉ Card Core) trên Vercel.`);
  const q0 = new URLSearchParams({ product_type: "taxi_trip", from: `${from}T00:00:00+07:00`, to: `${to}T23:59:59.999+07:00`, limit: "200" });
  const raw: Row[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  for (let trang = 0; trang < 500; trang++) {
    const q = new URLSearchParams(q0);
    if (cursor) q.set("cursor", cursor);
    const j = await goi(`${base.replace(/\/$/, "")}/ops/reports/transactions?${q}`);
    raw.push(...(Array.isArray(j.data) ? j.data : []));
    const nx = j.next_cursor ? String(j.next_cursor) : null;
    if (!nx || seen.has(nx)) break;   // hết trang, hoặc cursor lặp lại → dừng
    seen.add(nx); cursor = nx;
  }
  let ten: Record<string, string> = {}, loiTen = "";
  try { ten = await tenCongTy(); } catch (e) { loiTen = e instanceof Error ? e.message : String(e); }
  const rows = raw.filter((r) => s(r.product_type || "taxi_trip") === "taxi_trip").map((r) => {
    const cid = s(r.corporate_id);
    return {
      ids: Object.fromEntries(ID_FIELDS.map((f) => [f, s(r[f])])),
      "Số tiền": s(r.net_amount || r.amount),
      "Ngày đi thực tế": dmy(s(r.service_date)),
      "Ngày giao dịch": vnTime(s(r.captured_at)),
      "Đơn vị phát sinh": s(r.merchant_name),
      "Công ty": ten[cid] || "",
      corporate_id: cid,
      "Số thẻ": s(r.pan_last4 || r.pan_masked),
      "Mã NV": s(r.driver_staff_code),
      "BS Xe": s(r.plate_number),
      "Tên in trên Thẻ": s(r.card_display_name),
      "Điểm đón/Ghi chú": s(r.pickup_location),
      "Điểm trả": s(r.destination),
      "Khoảng cách (km)": s(r.distance_km),
    };
  });
  return { rows, loiTen };
}

/** Trường có thể là "Số giao dịch" khi lấy qua MCP (mobility_statement). ride_ref vẫy xe dạng "mailinh-dongnambo_<mã hãng>". */
export const MCP_ID_FIELDS = ["ride_ref_tail", "ride_ref", "provider_ref", "ride_id"] as const;

/** GMV XPay qua Uts MCP mobility_statement (ngày tiền về, giờ VN). amount = thực thu sau hoàn; dòng hoàn kỳ sau âm → bị lọc như 0đ. */
export async function layGiaoDichMcp(from: string, to: string) {
  const raw = await layHet("mobility_statement", { booking_date_from: from, booking_date_to: to });
  const rows = raw.map((r: Row) => {
    const ref = s(r.ride_ref), t = Number(r.booking_date) * 1000;
    const vn = Number.isFinite(t) ? new Date(t + 7 * 3600e3) : null;
    return {
      ids: { ride_ref_tail: ref.includes("_") ? ref.slice(ref.lastIndexOf("_") + 1) : ref, ride_ref: ref, provider_ref: s(r.provider_ref), ride_id: s(r.ride_id) } as Record<string, string>,
      "Số tiền": s(r.amount),
      "Ngày đi thực tế": vn ? `${String(vn.getUTCDate()).padStart(2, "0")}/${String(vn.getUTCMonth() + 1).padStart(2, "0")}/${vn.getUTCFullYear()}` : "",
      "Ngày giao dịch": Number.isFinite(t) ? vnTime(new Date(t).toISOString()) : "",
      "Đơn vị phát sinh": s(r.merchant_name || r.partner_name),
      "Công ty": s(r.corporate_display_name),
      corporate_id: s(r.corporate_id),
      "Số thẻ": s(r.pan_masked).replace(/\D/g, "").slice(-4),
      "Mã NV": "",   // MCP không có mã tài xế → boSungCardCore điền; không ghép được thì tính theo biển số
      "BS Xe": s(r.plate_number),
      "Tên in trên Thẻ": "",
      "Điểm đón/Ghi chú": s(r.pickup_location),
      "Điểm trả": s(r.destination),
      "Khoảng cách (km)": s(r.distance_km),
    };
  });
  return { rows, loiTen: "" };
}

const bs = (v: string) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const ngay = (v: string) => (String(v || "").match(/\d{1,2}\/\d{1,2}\/\d{4}/) || [""])[0];

/**
 * MCP thiếu mã tài xế (Mã NV) và tên in trên thẻ → bổ sung từ Card Core cùng khoảng ngày.
 * Ghép theo mã giao dịch (mọi trường mã của hai bên), không được thì theo biển số + số tiền + ngày.
 * Dòng ghép được nhận thêm các mã của Card Core (capture_external_ref…) để bỏ trùng với giao dịch đã lưu trước đây.
 */
async function boSungCardCore(rows: Awaited<ReturnType<typeof layGiaoDichMcp>>["rows"], from: string, to: string) {
  let cc: Awaited<ReturnType<typeof layGiaoDichTaxi>>["rows"];
  try { cc = (await layGiaoDichTaxi(from, to)).rows; } catch (e) { return `không bổ sung được từ Card Core: ${e instanceof Error ? e.message : String(e)}`; }
  const theoMa = new Map<string, (typeof cc)[number]>(), theoXe = new Map<string, (typeof cc)[number]>();
  for (const c of cc) {
    for (const v of Object.values(c.ids)) if (v) theoMa.set(v, c);
    theoXe.set(`${bs(c["BS Xe"])}|${Math.round(Number(c["Số tiền"]))}|${ngay(c["Ngày giao dịch"])}`, c);
  }
  let ghep = 0;
  for (const r of rows) {
    const c = Object.values(r.ids).map((v) => (v ? theoMa.get(v) : undefined)).find(Boolean)
      || theoXe.get(`${bs(r["BS Xe"])}|${Math.round(Number(r["Số tiền"]))}|${ngay(r["Ngày giao dịch"])}`);
    if (!c) continue;
    ghep++;
    r["Mã NV"] = r["Mã NV"] || c["Mã NV"];
    r["Tên in trên Thẻ"] = r["Tên in trên Thẻ"] || c["Tên in trên Thẻ"];
    r["Số thẻ"] = r["Số thẻ"] || c["Số thẻ"];
    for (const [k, v] of Object.entries(c.ids)) if (v && !r.ids[k]) r.ids[k] = v;
  }
  return `bổ sung mã tài xế / tên thẻ từ Card Core: ${ghep}/${rows.length} chuyến`;
}

/** Nguồn giao dịch: Uts MCP (GMV, chuyến) + Card Core bổ sung trường MCP thiếu; hoặc chỉ Card Core. */
export async function layNguon(from: string, to: string, nguon: "mcp" | "cardcore") {
  if (nguon === "mcp") {
    const m = await layGiaoDichMcp(from, to);
    const boSung = await boSungCardCore(m.rows, from, to);
    return { ...m, boSung, fields: [...MCP_ID_FIELDS, ...ID_FIELDS] as string[], nguon };
  }
  return { ...(await layGiaoDichTaxi(from, to)), boSung: "", fields: [...ID_FIELDS] as string[], nguon };
}
export const nguonMacDinh = (): "mcp" | "cardcore" => (mcpBat() ? "mcp" : "cardcore");

/* ------------------------------------------------------------------
 * Tự đồng bộ trên server (cron hằng ngày): lấy giao dịch mới từ Card Core và ghi thẳng vào mob_state.
 * Chép đúng luật của preview()/save() trong mobility.html: bỏ CYGNUS, 0đ, trùng số giao dịch;
 * gán mã khách như companyKey(). Công ty chưa khớp mã hợp đồng → mã tạm XPAY-…, trang tự gộp theo tên
 * khi mở (khối gộp tự động đầu mobility.html) hoặc gộp tay ở thẻ "Gộp mã trùng".
 * Đổi luật ở mobility.html thì sửa cả ở đây.
 * ------------------------------------------------------------------ */

type Tx = (string | number)[];
type MobState = Record<string, any> & { tx: Tx[] };

const MERGE0: Record<string, string> = { "26000055": "20000020", "26000034": "24000290", "26000041": "20006788", "26000029": "20006419", "000000000ML": "109839192" };
const CANON_RULES: [RegExp, string][] = [
  [/\b(THANH PHO HO CHI MINH|TP HO CHI MINH|TP HCM|TPHCM|HO CHI MINH CITY|HCMC|HO CHI MINH)\b/g, "HCM"],
  [/\bTHANH PHO\b/g, "TP"], [/\bVAN PHONG DAI DIEN\b/g, "VPDD"], [/\bCHI NHANH\b/g, "CN"], [/\bCONG TY\b/g, "CTY"],
  [/\bTRACH NHIEM HUU HAN\b/g, "TNHH"], [/\bCO PHAN\b/g, "CP"], [/\bMOT THANH VIEN\b/g, "MTV"], [/\bJOINT STOCK COMPANY\b/g, "JSC"],
  [/\b(COMPANY LIMITED|CO LTD|COMPANY LTD|CO LIMITED)\b/g, "COLTD"], [/\bLIMITED\b/g, "LTD"], [/\bVIET NAM\b/g, "VN"],
];
const canon = (v: unknown) => {
  let x = String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "D").toUpperCase().replace(/^[A-Z0-9]{3,6}\s*-\s*/, "").replace(/[^A-Z0-9]+/g, " ").trim();
  for (const [re, to] of CANON_RULES) x = x.replace(re, to);
  return x.replace(/\s+/g, "");
};
const norm = (v: unknown) => String(v || "").toUpperCase().trim().replace(/^[A-Z0-9]{3,6}\s*-\s*/, "").replace(/[^\p{L}\p{N}]/gu, "");
const xpayKeyOf = (v: unknown) => "XPAY-" + norm(v).slice(0, 20);
const driverId = (mnv: string, plate: string) => (mnv ? mnv : "BS " + String(plate || "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
const isoOf = (v: string) => { const m = String(v || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null; };
export const homNayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const truNgay = (d: string, n: number) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);

function boGanMa(S: MobState) {
  const MERGE: Record<string, string> = { ...MERGE0, ...(S.merge || {}) };
  const alias: Record<string, string> = S.alias || {}, nomerge: Record<string, unknown> = S.nomerge || {};
  const cust = ((S.customers || []) as any[]).map((c) => ({ key: String(c[0]), name: c[1], peak: Number(c[5]) || 0 }));
  const bookN: Record<string, string> = {}, bookC: Record<string, string> = {};
  for (const r of ((S.book && S.book.rows) || []) as any[]) { const k = norm(r[1]), c = canon(r[1]); if (k && !bookN[k]) bookN[k] = r[0]; if (c && !bookC[c]) bookC[c] = r[0]; }
  return (company: string): string => {
    if (nomerge[canon(company)]) return xpayKeyOf(company);
    if (alias[company]) return MERGE[alias[company]] || alias[company];
    const k = norm(company), kc = canon(company);
    let best: { key: string; peak: number } | null = null;
    for (const c of cust) if ((norm(c.name) === k || canon(c.name) === kc) && (!best || c.peak > best.peak)) best = c;
    const r = (best && best.key) || bookN[k] || bookC[kc] || xpayKeyOf(company);
    return MERGE[r] || r;
  };
}

export type KetQuaDongBo = { ok: boolean; from: string; to: string; lay: number; moi: number; gmv: number; trung: number; bo: number; truong?: string; loi?: string; ghi: boolean; nguon?: string; ghiChu?: string };

/** Lấy & lưu. Không ghi gì nếu không có giao dịch mới; lỗi thì ghi trạng thái lỗi vào S.taxiSync để trang hiện. */
export async function dongBoTaxi(opts: { from?: string; to?: string; by?: string } = {}): Promise<KetQuaDongBo> {
  const sb = adminClient();
  for (let lan = 0; lan < 3; lan++) {
    const cur = await sb.from("mob_state").select("data,version").eq("id", "main").maybeSingle();
    if (cur.error) throw new Error(cur.error.message);
    if (!cur.data) throw new Error("Chưa có dữ liệu Mobility (mob_state trống)");
    const S = cur.data.data as MobState, version = cur.data.version as number;
    S.tx = Array.isArray(S.tx) ? S.tx : [];
    const last = S.tx.reduce((m, t) => (String(t[0]) > m ? String(t[0]) : m), "") || homNayVN();
    const to = opts.to || homNayVN(), from = opts.from || truNgay(last, 2);
    const kq: KetQuaDongBo = { ok: false, from, to, lay: 0, moi: 0, gmv: 0, trung: 0, bo: 0, ghi: false };
    const ghi = async () => {
      const now = new Date();
      S.taxiSync = { at: now.toISOString(), ok: kq.ok, from, to, moi: kq.moi, gmv: kq.gmv, truong: kq.truong || null, nguon: kq.nguon || null, loi: kq.loi || null };
      if (kq.moi) S.meta = { ...(S.meta || {}), updated: now.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) + " (tự động)" };
      const { data, error } = await sb.from("mob_state").update({ data: S, version: version + 1, updated_at: now.toISOString(), updated_by: opts.by || "cron Card Core" })
        .eq("id", "main").eq("version", version).select("version");
      if (error) throw new Error(error.message);
      return !!data?.length;
    };
    // Nguồn: Uts MCP (nếu có UTS_MCP_URL) → lỗi hoặc không khớp số giao dịch thì lùi về Card Core
    const have = new Set(S.tx.map((t) => String(t[1])));
    const nguons: ("mcp" | "cardcore")[] = mcpBat() ? ["mcp", "cardcore"] : ["cardcore"];
    let rows: Awaited<ReturnType<typeof layNguon>>["rows"] = [], F = "", ghiChu: string[] = [];
    for (const ng of nguons) {
      let got: Awaited<ReturnType<typeof layNguon>>;
      try { got = await layNguon(from, to, ng); } catch (e) { ghiChu.push(`${ng}: ${e instanceof Error ? e.message : String(e)}`); continue; }
      const fields = got.fields;
      // trường ứng với "Số giao dịch": trùng nhiều nhất với giao dịch đã có (như nút "Lấy từ hệ thống")
      const hit = fields.map((f) => got.rows.filter((r) => r.ids[f] && have.has(r.ids[f])).length);
      const old = got.rows.filter((r) => (isoOf(r["Ngày đi thực tế"] || r["Ngày giao dịch"]) || "") <= last).length;
      let fi = hit.indexOf(Math.max(...hit));
      if (!hit[fi]) fi = fields.indexOf(S.taxiIdField);
      if (old && fi >= 0 && hit[fi] < old * 0.5) fi = -1;
      if (fi < 0) { ghiChu.push(`${ng}: không khớp số giao dịch với dữ liệu đã có (${old} giao dịch ngày cũ; khớp ${fields.map((f, i) => f + " " + hit[i]).join(", ")})`); continue; }
      rows = got.rows; F = fields[fi]; kq.nguon = ng; if (got.boSung) ghiChu.push(got.boSung); break;
    }
    if (!F) {
      kq.loi = ghiChu.join(" · ") + " — chưa nhập để tránh trùng";
      if (S.taxiSync?.loi === kq.loi) return kq;   // lỗi y như lần trước: khỏi ghi lại
      if (await ghi()) { kq.ghi = true; return kq; } continue;
    }
    kq.lay = rows.length; if (ghiChu.length) kq.ghiChu = ghiChu.join(" · ");
    kq.truong = F; S.taxiIdField = F;
    const keyOf = boGanMa(S), add: Tx[] = [];
    for (const r of rows) {
      // mã đã lưu (bất kỳ trường nào) → trùng; không thì trường đã chọn, thiếu thì trường mã đầu tiên có giá trị
      const id = Object.values(r.ids).find((v) => v && have.has(v)) || r.ids[F] || Object.values(r.ids).find(Boolean) || "", amt = Number(String(r["Số tiền"]).replace(/[^\d.-]/g, "")), d = isoOf(r["Ngày đi thực tế"] || r["Ngày giao dịch"]);
      if (!id || !d) { kq.bo++; continue; }
      if (/cygnus/i.test(r["Đơn vị phát sinh"])) { kq.bo++; continue; }
      if (!(amt > 0)) { kq.bo++; continue; }
      if (Object.values(r.ids).some((v) => v && have.has(v))) { kq.trung++; continue; }
      have.add(id);
      const comp = r["Công ty"] || (r.corporate_id ? "DN " + r.corporate_id : "");
      add.push([d, id, keyOf(comp), r["Số thẻ"].slice(-4), amt, driverId(r["Mã NV"], r["BS Xe"]), r["Đơn vị phát sinh"], comp, r["Ngày giao dịch"], r["Điểm đón/Ghi chú"], r["Điểm trả"], r["Khoảng cách (km)"], r["Tên in trên Thẻ"]]);
    }
    kq.ok = true; kq.moi = add.length; kq.gmv = add.reduce((a, t) => a + Number(t[4]), 0);
    if (!add.length && S.taxiSync?.ok) return kq;   // không có gì mới: không ghi, tránh đụng người đang sửa
    S.alias = S.alias || {};
    for (const t of add) { S.tx.push(t); const k = String(t[2]); if (!S.alias[t[7]] && !k.startsWith("XPAY-")) S.alias[t[7]] = k; }
    S.tx.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (await ghi()) { kq.ghi = true; return kq; }
    // có người vừa lưu: đọc lại rồi làm lại
  }
  throw new Error("Dữ liệu Mobility đổi liên tục, chưa ghi được — thử lại sau");
}
