/**
 * Đọc "Sheet cấu hình" (Google Sheet KPI + Statement) — nơi team đang cấu hình những mục admin không có:
 *  - statement: phí dịch vụ (khách sạn % theo nội địa / quốc tế; vé đ/vé theo nội địa, ĐNÁ/Đông Bắc Á, Âu/Úc/Mỹ/Canada; xe), VAT.
 *  - rebate: chiết khấu theo mức chi tiêu tháng, tách khách sạn / vé, VAT chiết khấu.
 *  - transportation_rebate: chiết khấu dịch vụ xe theo mức chi tiêu, VAT.
 *  - statement_date: ngày xuất bảng kê, thời hạn hoá đơn, thời hạn thanh toán.
 * Định danh khách bằng cột corporate_id. Dòng bậc chiết khấu chỉ ghi tháng ở dòng đầu nhóm → điền xuống.
 * Nhiều nhóm theo tháng: lấy nhóm có tháng mới nhất không sau tháng hiện tại.
 *
 * Cách đọc:
 *  1) Có TT_GOOGLE_SA_EMAIL + TT_GOOGLE_SA_KEY (tài khoản dịch vụ được chia sẻ quyền xem sheet) → Google Sheets API.
 *  2) Không có → tải CSV công khai (sheet phải để "Bất kỳ ai có link đều xem được").
 * ID sheet: TT_SHEET_CAU_HINH_ID (mặc định sheet hiện tại). gid từng tab: TT_SHEET_GID_<TÊN TAB VIẾT HOA> (mặc định đã có đủ 4 tab);
 * tab chưa có gid thì đọc theo tên tab (gviz — có thể mất ô kiểu chữ lẫn trong cột số).
 */

export const SHEET_CAU_HINH_ID_MAC_DINH = '1XGFkMEda_6NaUxZ2vfhlSYk-pGu0WKqKoZrhfUw6tCA';
const GID_MAC_DINH: Record<string, string> = { statement: '310718339', rebate: '1912953715', transportation_rebate: '670707253', statement_date: '1814608298' };
const TAB = ['statement', 'rebate', 'transportation_rebate', 'statement_date'] as const;
type Tab = (typeof TAB)[number];
type Dong = Record<string, unknown>;

export type BacSheet = { tu: number; den: number | null; ty: number };
export type CauHinhSheet = {
  nguon: 'api' | 'csv';
  phi: null | {
    thang: string | null;
    vat_trong_nuoc: number | null; vat_quoc_te: number | null;
    ks_trong_nuoc: number | null; ks_quoc_te: number | null;          // ≤ 1: tỷ lệ trên giá trị; > 1: đồng
    vat_phi_ks_trong_nuoc: number | null; vat_phi_ks_quoc_te: number | null;
    ve_noi_dia: number | null; ve_dna_dba: number | null; ve_au_uc_my: number | null; // đ/vé/lượt
    vat_phi_ve_trong_nuoc: number | null; vat_phi_ve_quoc_te: number | null;
    xe: number | null; vat_phi_xe: number | null; vat_xe: number | null;
  };
  rebate: null | { thang: string | null; khach_san: BacSheet[]; ve_may_bay: BacSheet[]; vat_trong_nuoc: number | null; vat_quoc_te: number | null };
  rebate_xe: null | { thang: string | null; bac: BacSheet[]; vat: number | null };
  lich: null | { thang: string | null; ngay_bang_ke: number | null; han_hoa_don: number | null; han_thanh_toan: number | null };
};

// ------------------------- đọc số / tháng từ ô sheet -------------------------

/** Số từ ô sheet: nhận số thô (API) hoặc chữ đã định dạng kiểu Việt Nam ("10.000", "8%", "0,93%", "1.5%"). % → tỷ lệ (8% = 0,08). */
export function docSo(x: unknown): number | null {
  if (typeof x === 'number') return Number.isFinite(x) ? x : null;
  let s = String(x ?? '').trim();
  if (!s || /^#/.test(s)) return null;                 // trống hoặc lỗi công thức (#VALUE!)
  const pct = s.endsWith('%');
  s = s.replace(/%|\s|đ|₫/g, '');
  const coCham = s.includes('.'), coPhay = s.includes(',');
  if (coCham && coPhay) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (coPhay) s = /^-?\d{1,3}(,\d{3})+$/.test(s) && !pct ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (coCham && !pct && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return pct ? n / 100 : n;
}

/** Tháng của dòng → 'YYYY-MM'. Nhận "02/2025", "2/2025", "2025-02", "01/02/2025". */
export function docThang(x: unknown): string | null {
  const s = String(x ?? '').trim();
  let m = /^(\d{1,2})\/(\d{4})$/.exec(s); if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = /^(\d{4})-(\d{1,2})/.exec(s); if (m) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = /^\d{1,2}\/(\d{1,2})\/(\d{4})$/.exec(s); if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  return null;
}

/** CSV → mảng dòng (hỗ trợ ngoặc kép, xuống dòng trong ô). */
export function docCsv(t: string): string[][] {
  const out: string[][] = []; let dong: string[] = [], o = '', trongNgoac = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (trongNgoac) { if (c === '"' && t[i + 1] === '"') { o += '"'; i++; } else if (c === '"') trongNgoac = false; else o += c; continue; }
    if (c === '"') trongNgoac = true;
    else if (c === ',') { dong.push(o); o = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; dong.push(o); out.push(dong); dong = []; o = ''; }
    else o += c;
  }
  if (o || dong.length) { dong.push(o); out.push(dong); }
  return out;
}

const thanhDoiTuong = (bang: unknown[][]): Dong[] => {
  const [dau, ...con] = bang;
  const ten = (dau ?? []).map((h) => String(h ?? '').trim());
  return con.filter((r) => r.some((c) => String(c ?? '').trim() !== ''))
    .map((r) => Object.fromEntries(ten.map((h, i) => [h, r[i] ?? ''])));
};

// ------------------------- tải sheet -------------------------

let cache: { luc: number; nguon: 'api' | 'csv'; du_lieu: Record<Tab, Dong[]> } | null = null;
const GIU_MS = 5 * 60_000;   // giữ 5 phút: sửa sheet xong, tối đa 5 phút web mới thấy

async function taiQuaApi(id: string): Promise<Record<Tab, Dong[]>> {
  const { google } = await import('googleapis');
  const auth = new google.auth.JWT({
    email: process.env.TT_GOOGLE_SA_EMAIL, key: String(process.env.TT_GOOGLE_SA_KEY ?? '').replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  const r = await google.sheets({ version: 'v4', auth }).spreadsheets.values.batchGet({
    spreadsheetId: id, ranges: TAB.map((t) => `'${t}'`), valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'FORMATTED_STRING',
  });
  const vr = r.data.valueRanges ?? [];
  return Object.fromEntries(TAB.map((t, i) => [t, thanhDoiTuong((vr[i]?.values ?? []) as unknown[][])])) as Record<Tab, Dong[]>;
}

async function taiQuaCsv(id: string): Promise<Record<Tab, Dong[]>> {
  const out = {} as Record<Tab, Dong[]>;
  for (const t of TAB) {
    const gid = process.env[`TT_SHEET_GID_${t.toUpperCase()}`] ?? GID_MAC_DINH[t];
    const url = gid ? `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`
      : `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(t)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: 'no-store', redirect: 'follow' });
    const text = await r.text();
    if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) {
      throw new Error(`Không đọc được tab "${t}" của sheet cấu hình (HTTP ${r.status}). Sheet phải để "Bất kỳ ai có link đều xem được", hoặc cấu hình tài khoản dịch vụ TT_GOOGLE_SA_EMAIL / TT_GOOGLE_SA_KEY và chia sẻ sheet cho tài khoản đó.`);
    }
    out[t] = thanhDoiTuong(docCsv(text));
  }
  return out;
}

async function taiSheet(): Promise<{ nguon: 'api' | 'csv'; du_lieu: Record<Tab, Dong[]> }> {
  if (cache && Date.now() - cache.luc < GIU_MS) return cache;
  const id = process.env.TT_SHEET_CAU_HINH_ID || SHEET_CAU_HINH_ID_MAC_DINH;
  const dungApi = !!(process.env.TT_GOOGLE_SA_EMAIL && process.env.TT_GOOGLE_SA_KEY);
  const du_lieu = dungApi ? await taiQuaApi(id) : await taiQuaCsv(id);
  cache = { luc: Date.now(), nguon: dungApi ? 'api' : 'csv', du_lieu };
  return cache;
}

// ------------------------- chọn dòng của một khách -------------------------

type Nhom = { thang: string | null; dong: Dong[] };
/** Nhóm các dòng liên tiếp cùng corporate_id; tháng lấy ở dòng đầu nhóm (dòng sau để trống thì điền xuống). */
export function nhomTheoKhach(ds: Dong[], corporateId: string): Nhom[] {
  const out: Nhom[] = []; let cur: Nhom | null = null; let thangTruoc: string | null = null; let idTruoc = '';
  for (const r of ds) {
    const id = String(r.corporate_id ?? '').trim() || idTruoc;   // dòng nối tiếp có thể để trống corporate_id
    const th = docThang(r.month);
    const moi = id !== idTruoc || (th !== null && th !== thangTruoc);
    if (moi) thangTruoc = th ?? (id === idTruoc ? thangTruoc : null);
    idTruoc = id;
    if (id !== corporateId) { cur = null; continue; }
    if (moi || !cur) { cur = { thang: thangTruoc, dong: [] }; out.push(cur); }
    cur.dong.push(r);
  }
  return out;
}
/** Nhóm có tháng mới nhất không sau tháng hiện tại (giờ VN); không có thì lấy nhóm mới nhất. */
export function chonNhom(ds: Nhom[], thangNay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7)): Nhom | null {
  if (!ds.length) return null;
  const sx = [...ds].sort((a, b) => String(a.thang ?? '').localeCompare(String(b.thang ?? '')));
  const truoc = sx.filter((n) => !n.thang || n.thang <= thangNay);
  return (truoc.length ? truoc : sx)[(truoc.length ? truoc : sx).length - 1];
}

/** Bậc từ các dòng: bỏ bậc tỷ lệ 0 (mốc "chưa đạt"), mốc cuối từ 999.000.000 trở lên coi là "trở lên". */
export function bacTuDong(ds: Dong[], cotTy: string): BacSheet[] {
  const bac = ds.map((r) => ({ tu: docSo(r.spending_from) ?? 0, den: docSo(r.spending_to), ty: docSo(r[cotTy]) ?? 0 }))
    .filter((b) => b.ty > 0).sort((a, b) => a.tu - b.tu);
  if (bac.length) { const cuoi = bac[bac.length - 1]; if (cuoi.den === null || cuoi.den >= 999_000_000) cuoi.den = null; }
  return bac;
}

export async function cauHinhSheet(corporateId: string): Promise<CauHinhSheet> {
  const { nguon, du_lieu } = await taiSheet();
  const st = chonNhom(nhomTheoKhach(du_lieu.statement, corporateId));
  const rb = chonNhom(nhomTheoKhach(du_lieu.rebate, corporateId));
  const rx = chonNhom(nhomTheoKhach(du_lieu.transportation_rebate, corporateId));
  const ld = chonNhom(nhomTheoKhach(du_lieu.statement_date, corporateId));
  const s = st?.dong[0];
  return {
    nguon,
    phi: s ? {
      thang: st!.thang,
      vat_trong_nuoc: docSo(s.domestic_vat), vat_quoc_te: docSo(s.international_vat),
      ks_trong_nuoc: docSo(s.domestic_hotel_service_fee), ks_quoc_te: docSo(s.international_hotel_service_fee),
      vat_phi_ks_trong_nuoc: docSo(s.domestic_hotel_service_fee_vat), vat_phi_ks_quoc_te: docSo(s.international_hotel_service_fee_vat),
      ve_noi_dia: docSo(s.domestic_flight_service_fee), ve_dna_dba: docSo(s.international_flight_SEA_SNA_service_fee), ve_au_uc_my: docSo(s.international_flight_EURO_AUS_US_CA_service_fee),
      vat_phi_ve_trong_nuoc: docSo(s.domestic_flight_service_fee_vat), vat_phi_ve_quoc_te: docSo(s.international_flight_service_fee_vat),
      xe: docSo(s.transportation_service_fee), vat_phi_xe: docSo(s.transportation_service_fee_vat), vat_xe: docSo(s.transportation_vat),
    } : null,
    rebate: rb ? { thang: rb.thang, khach_san: bacTuDong(rb.dong, 'hotel_rebate'), ve_may_bay: bacTuDong(rb.dong, 'flight_rebate'),
      vat_trong_nuoc: docSo(rb.dong[0].domestic_vat_rebate), vat_quoc_te: docSo(rb.dong[0].international_vat_rebate) } : null,
    rebate_xe: rx ? { thang: rx.thang, bac: bacTuDong(rx.dong, 'transportation_rabate'), vat: docSo(rx.dong[0].transportation_vat_rebate) } : null,
    lich: ld ? { thang: ld.thang, ngay_bang_ke: docSo(ld.dong[0].statement_date), han_hoa_don: docSo(ld.dong[0].invoice_duration), han_thanh_toan: docSo(ld.dong[0].due_duration) } : null,
  };
}
