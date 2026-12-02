import { tokenAdmin, xoaTokenAdmin } from './admin-session';

/**
 * Gọi Corporate API (GraphQL) của admin bằng phiên dịch vụ.
 * Nguồn: tài liệu "API trang Corporate Sum & Corporate Detail" (token gửi thẳng, không có Bearer).
 * Địa chỉ: production https://api-corporate.uts.network/graphql/v1, staging https://api-staging-corporate.uts.network/graphql/v1.
 *
 * Tên trường dưới đây đã đối chiếu bằng cách gọi thật lên production ngày 01/12/2026 (introspection bị chặn,
 * nên dò qua thông báo lỗi của GraphQL). Lưu ý cấu trúc thật:
 *  - `corporates(limit: Int!, last_id, search_value)` trả về THẲNG danh sách Corporate; trang sau dùng last_id = id của dòng cuối.
 *  - `corporate(corporate_id: String!)` trả về một Corporate.
 *  - Số hợp đồng là `corporate_contract.id`; `effective_date` là mili-giây Unix; file nằm ở `corporate_contract.files[] { url name }`.
 *  - Admin không lưu ngày ký: agent đọc ngày ký từ PDF.
 *  - Trạng thái: CREATED → APPROVED (bấm Verify) → CONFIRMED. Công ty đang dùng thật ở trạng thái CONFIRMED.
 */

export const CORPORATE_API_URL_ENV = 'UTS_CORPORATE_API_URL';

const TRUONG_CONG_TY = `id display_name company_name company_tax_code company_address company_email company_phone_number status
    corporate_contract { id effective_date monthly_limit files { url name } }`;

const Q_CHI_TIET = `query CorporateDetail($corporate_id: String!) {
  corporate(corporate_id: $corporate_id) { ${TRUONG_CONG_TY} }
}`;

const Q_DANH_SACH = `query Corporates($last_id: String, $limit: Int!, $search_value: String) {
  corporates(last_id: $last_id, limit: $limit, search_value: $search_value) { ${TRUONG_CONG_TY} }
}`;

/** Trạng thái công ty được coi là đã duyệt (đủ điều kiện lấy hợp đồng). */
export const TRANG_THAI_DA_DUYET = ['APPROVED', 'CONFIRMED'];

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const url = process.env[CORPORATE_API_URL_ENV];
  if (!url) throw new Error(`Thiếu ${CORPORATE_API_URL_ENV}.`);
  for (let lan = 0; lan < 2; lan++) {
    const token = await tokenAdmin();
    let r: Response;
    try {
      r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: token },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e: any) {
      const ly = e?.cause?.code ?? e?.cause?.message ?? e?.name ?? 'không rõ';
      const may = (() => { try { return new URL(url).host; } catch { return 'địa chỉ không hợp lệ'; } })();
      throw new Error(`Không kết nối được tới Corporate API (${may}): ${ly}. Kiểm tra UTS_CORPORATE_API_URL (phải kết thúc bằng /graphql/v1)${ly === 'ENOTFOUND' ? '. Máy chủ này không tồn tại; địa chỉ đúng: production https://api-corporate.uts.network/graphql/v1, staging https://api-staging-corporate.uts.network/graphql/v1' : ''}.`);
    }
    const j: any = await r.json().catch(() => null);
    // Token hết hạn: server trả HTTP 401, hoặc HTTP 200 kèm {"reason":"unauthorized"}
    const tuChoi = r.status === 401 || j?.reason === 'unauthorized';
    if (tuChoi && lan === 0) { xoaTokenAdmin(); continue; }
    if (tuChoi) throw new Error('Corporate API từ chối token (unauthorized). Kiểm tra tài khoản dịch vụ có quyền admin và đăng nhập đúng môi trường (prod hoặc staging) với UTS_CORPORATE_API_URL.');
    if (!r.ok) throw new Error(`Corporate API HTTP ${r.status}`);
    if (j?.errors?.length) throw new Error(`Corporate API: ${j.errors.map((e: any) => e.message).join('; ')}`);
    return j.data as T;
  }
  throw new Error('Corporate API: không xác thực được.');
}

export type TepAdmin = { url: string; ten: string };

export type HopDongAdmin = {
  corporate_id: string;
  ten: string;             // tên pháp nhân
  ten_hien_thi: string | null;
  mst: string | null;
  dia_chi: string | null;
  email: string | null;
  so_dien_thoai: string | null;
  so_hop_dong: string | null;
  ngay_ky: string | null;  // YYYY-MM-DD — admin không lưu, luôn null; agent đọc từ PDF
  hieu_luc_tu: string | null; // YYYY-MM (giờ Việt Nam)
  file_url: string | null;    // file PDF đầu tiên (giữ để tương thích)
  tep: TepAdmin[];            // mọi file PDF của hợp đồng (hợp đồng + phụ lục)
  han_muc_thang: number | null;
  trang_thai?: string | null;
};

const chuoi = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);

/** Ngày hiệu lực của admin là mili-giây Unix (có thể kèm chuỗi ngày ở bản khác): đổi sang tháng YYYY-MM theo giờ Việt Nam. */
export function thangHieuLuc(x: unknown): string | null {
  let ms: number | null = null;
  if (typeof x === 'number' && Number.isFinite(x)) ms = x < 1e12 ? x * 1000 : x;
  else if (typeof x === 'string' && /^\d+$/.test(x.trim())) { const n = Number(x); ms = n < 1e12 ? n * 1000 : n; }
  else if (typeof x === 'string' && /^\d{4}-\d{2}/.test(x.trim())) return x.trim().slice(0, 7);
  if (ms === null) return null;
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 7);
}

const laPdf = (f: { url?: unknown; name?: unknown }) => /\.pdf($|\?)/i.test(String(f.url ?? '')) || /\.pdf$/i.test(String(f.name ?? ''));

/** Chuẩn hoá một Corporate của admin. */
export function chuanHoaCongTy(c: any): HopDongAdmin {
  const hd = c?.corporate_contract ?? null;
  const tep: TepAdmin[] = ((hd?.files ?? []) as any[])
    .filter((f) => chuoi(f?.url) && laPdf(f))
    .map((f) => ({ url: String(f.url).trim(), ten: chuoi(f.name) ?? 'hop-dong.pdf' }));
  const han = Number(hd?.monthly_limit);
  return {
    corporate_id: String(c?.id ?? ''),
    ten: chuoi(c?.company_name) ?? chuoi(c?.display_name) ?? '',
    ten_hien_thi: chuoi(c?.display_name),
    mst: chuoi(c?.company_tax_code),
    dia_chi: chuoi(c?.company_address),
    email: chuoi(c?.company_email),
    so_dien_thoai: chuoi(c?.company_phone_number),
    so_hop_dong: chuoi(hd?.id),
    ngay_ky: null,
    hieu_luc_tu: thangHieuLuc(hd?.effective_date),
    file_url: tep[0]?.url ?? null,
    tep,
    han_muc_thang: Number.isFinite(han) && han > 0 ? han : null,
    trang_thai: chuoi(c?.status),
  };
}

/** Chi tiết công ty và hợp đồng trên admin, đã chuẩn hoá. */
export async function layHopDongAdmin(corporateId: string): Promise<HopDongAdmin> {
  const d = await gql<any>(Q_CHI_TIET, { corporate_id: corporateId });
  const c = d?.corporate;
  if (!c) throw new Error('Không tìm thấy công ty trên admin.');
  return chuanHoaCongTy(c);
}

/** Công ty đã duyệt trên admin (APPROVED hoặc CONFIRMED). */
export async function danhSachCongTyDaDuyet(): Promise<HopDongAdmin[]> {
  const tat = await danhSachCongTyAdmin('');
  return tat.filter((c) => TRANG_THAI_DA_DUYET.includes(c.trang_thai ?? ''));
}

/** Toàn bộ công ty trên admin (phân trang theo last_id = id dòng cuối), dùng để đồng bộ master data và hợp đồng. */
export async function danhSachCongTyAdmin(tim = ''): Promise<HopDongAdmin[]> {
  const ds: HopDongAdmin[] = [];
  const LIMIT = 100;
  let last: string | null = null;
  for (let trang = 0; trang < 200; trang++) {
    const d: any = await gql<any>(Q_DANH_SACH, { last_id: last, limit: LIMIT, search_value: tim || null });
    const items: any[] = Array.isArray(d?.corporates) ? d.corporates : [];
    for (const c of items) ds.push(chuanHoaCongTy(c));
    const next = items.length ? String(items[items.length - 1].id) : null;
    if (!next || items.length < LIMIT || next === last) break;
    last = next;
  }
  return ds;
}

// ---------------------------------------------------------------------
// Cấu hình hiện tại của một công ty trên admin, để so với tham số hợp đồng trong Tuân thủ.
// Đã gọi thử production 01/12/2026: corporate_reconcilliation.corporate_policy (gói, kỳ D30 / D1530, rebates theo
// tổng chi tiêu tháng), corporate_credit (hạn mức, nợ tối đa, phạt / thưởng thanh toán),
// corporate_configuration(input: { corporate_id }) { usable_services }.
// Admin KHÔNG có: phí dịch vụ, tài khoản nhận tiền, ngày ký, định mức phòng, chiết khấu phẳng theo dịch vụ.
// ---------------------------------------------------------------------

export type CauHinhAdmin = HopDongAdmin & {
  goi: { ten: string | null; ma: string | null; dung_chung: boolean } | null; // gói đối soát; dung_chung = gói mặc định nhiều khách dùng chung
  ky: { kieu: 'thang' } | { kieu: 'hai_dot'; ngay_cat: number } | null;
  rebate: { tu: number; den: number | null; ty: number }[];    // bậc rebate theo tổng chi tiêu tháng (mọi dịch vụ)
  cong_no: { han_muc_thang: number | null; no_toi_da: number | null } | null;
  phat: { ty: number; ngay: number | null } | null;            // phạt trả chậm
  thuong: { ty: number; ngay: number | null } | null;          // thưởng trả sớm
  dich_vu: string[] | null;                                    // usable_services
  ngay_bang_ke: CheDoNgay;                                     // ngày xuất bảng kê theo dịch vụ
};

const Q_CAU_HINH = `query CauHinh($corporate_id: String!) {
  corporate(corporate_id: $corporate_id) {
    ${TRUONG_CONG_TY}
    corporate_credit { max_debt monthly_limit penalty { rate days } reward { rate days } }
    corporate_reconcilliation { corporate_policy { name type belongs_to rebates { from_amount to_amount rate } } }
  }
  corporate_configuration(input: { corporate_id: $corporate_id }) { usable_services }
  corporate_export_configs(input: { corporate_id: $corporate_id }) { service type }
}`;

const so = (x: unknown) => { const n = Number(x); return x !== null && x !== undefined && x !== '' && Number.isFinite(n) ? n : null; };

/** Kỳ đối soát từ mã gói admin: D30 = 1 kỳ/tháng; D1530 = 2 đợt (ngày 15 và cuối tháng). Mã khác: null. */
export function kyTuMaGoi(ma: string | null | undefined): CauHinhAdmin['ky'] {
  const m = String(ma ?? '').toUpperCase();
  if (m === 'D30') return { kieu: 'thang' };
  if (m === 'D1530') return { kieu: 'hai_dot', ngay_cat: 15 };
  return null;
}

export async function cauHinhAdmin(corporateId: string): Promise<CauHinhAdmin> {
  const d = await gql<any>(Q_CAU_HINH, { corporate_id: corporateId });
  const c = d?.corporate;
  if (!c) throw new Error('Không tìm thấy công ty trên admin.');
  const pol = c.corporate_reconcilliation?.corporate_policy ?? null;
  const cr = c.corporate_credit ?? null;
  const tl = (x: any) => (x && so(x.rate) !== null ? { ty: so(x.rate)!, ngay: so(x.days) } : null);
  return {
    ...chuanHoaCongTy(c),
    goi: pol ? { ten: chuoi(pol.name), ma: chuoi(pol.type), dung_chung: chuoi(pol.belongs_to) !== corporateId } : null,
    ky: kyTuMaGoi(pol?.type),
    rebate: ((pol?.rebates ?? []) as any[]).map((r) => {
      const den = so(r.to_amount);
      return { tu: so(r.from_amount) ?? 0, den: den === null || den >= 999_999_999 ? null : den, ty: so(r.rate) ?? 0 };
    }).sort((a, b) => a.tu - b.tu),
    cong_no: cr ? { han_muc_thang: so(cr.monthly_limit), no_toi_da: so(cr.max_debt) } : null,
    phat: tl(cr?.penalty),
    thuong: tl(cr?.reward),
    dich_vu: Array.isArray(d?.corporate_configuration?.usable_services) ? d.corporate_configuration.usable_services : null,
    ngay_bang_ke: cheDoTuCauHinhXuat(d?.corporate_export_configs),
  };
}

// ---------------------------------------------------------------------
// Ngày xuất bảng kê theo từng dịch vụ (admin: Contract Information → "Statement export mode").
// Query: corporate_export_configs(input: { corporate_id }) { service type } — đã gọi thử production 01/12/2026:
// service HOTEL / FLIGHT; type BOOKING_DATE, CHECK_OUT_DATE (và có thể CHECK_IN_DATE, DEPARTURE_DATE).
// 31/49 công ty có hợp đồng PDF chưa cấu hình → dùng mặc định NGAY_BANG_KE_MAC_DINH.
// ---------------------------------------------------------------------

export type LoaiNgay = 'booking' | 'checkin' | 'checkout' | 'departure';
export type CheDoNgay = { hotel: LoaiNgay; flight: LoaiNgay; tu_admin: { hotel: boolean; flight: boolean } };
/** Mặc định khi admin chưa cấu hình: khách sạn theo ngày trả phòng, vé theo ngày đặt (quy tắc chung của team). */
export const NGAY_BANG_KE_MAC_DINH: { hotel: LoaiNgay; flight: LoaiNgay } = { hotel: 'checkout', flight: 'booking' };
export const TEN_LOAI_NGAY: Record<LoaiNgay, string> = { booking: 'ngày đặt', checkin: 'ngày nhận phòng', checkout: 'ngày trả phòng', departure: 'ngày bay' };

/** Mã loại ngày của admin → loại ngày; không nhận ra thì null. */
export function loaiNgayTuAdmin(type: unknown): LoaiNgay | null {
  const t = String(type ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  if (t === 'BOOKINGDATE') return 'booking';
  if (t === 'CHECKINDATE') return 'checkin';
  if (t === 'CHECKOUTDATE') return 'checkout';
  if (t === 'DEPARTUREDATE' || t === 'FLIGHTDATE' || t === 'FLYDATE') return 'departure';
  return null;
}

/** Từ danh sách cấu hình xuất của admin → chế độ ngày của khách (thiếu thì mặc định). */
export function cheDoTuCauHinhXuat(ds: { service?: unknown; type?: unknown }[] | null | undefined): CheDoNgay {
  const tim = (sv: string) => (ds ?? []).map((x) => (String(x.service ?? '').toUpperCase() === sv ? loaiNgayTuAdmin(x.type) : null)).find(Boolean) ?? null;
  const h = tim('HOTEL'), f = tim('FLIGHT');
  return { hotel: h ?? NGAY_BANG_KE_MAC_DINH.hotel, flight: f ?? NGAY_BANG_KE_MAC_DINH.flight, tu_admin: { hotel: !!h, flight: !!f } };
}

/**
 * Chế độ ngày của nhiều công ty trong ít lần gọi (gộp tối đa 40 công ty mỗi request bằng alias GraphQL).
 * Lỗi thì ném lỗi: lấy sai loại ngày sẽ ra sai kỳ bảng kê, nên không tự đoán.
 */
export async function cheDoNgayAdmin(corporateIds: string[]): Promise<Record<string, CheDoNgay>> {
  const ids = [...new Set(corporateIds.filter(Boolean))];
  const out: Record<string, CheDoNgay> = {};
  for (let i = 0; i < ids.length; i += 40) {
    const lo = ids.slice(i, i + 40);
    const q = `query { ${lo.map((id, j) => `c${j}: corporate_export_configs(input: { corporate_id: ${JSON.stringify(id)} }) { service type }`).join('\n')} }`;
    const d = await gql<any>(q, {});
    lo.forEach((id, j) => { out[id] = cheDoTuCauHinhXuat(d?.[`c${j}`]); });
  }
  return out;
}
