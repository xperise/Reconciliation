/**
 * Kế hoạch cấu hình Admin và Beautiful từ tham số máy mới nhất của hợp đồng (Quy trình A).
 * HÀM THUẦN: không gọi mạng, không ghi gì. Trang hợp đồng hiển thị kế hoạch; nút "Đặt lên Beautiful" gửi đúng payload `day` lập ở đây.
 *
 *  - Cột "Hiện tại": Admin (Corporate API) và Beautiful (điều khoản doanh nghiệp: kỳ & hoá đơn, phí, chiết khấu). Thay Google Sheet từ 07/12/2026.
 *  - Cột "Sẽ đặt": lấy từ tham số máy của phiên bản mới nhất (tt_bo_quy_tac), người có quyền sửa trực tiếp từng dòng
 *    (lưu ở tt_cau_hinh_sua, log ở tt_cau_hinh_nhat_ky). Dòng đã sửa tay thì dùng giá trị sửa tay thay cho giá trị theo hợp đồng.
 *  - Mục hợp đồng không quy định (VAT, ngày chốt kỳ, hạn hoá đơn, dịch vụ xe…): trống → theo mặc định; đang có → giữ nguyên.
 *  - Beautiful chỉ thêm phiên bản mới (không sửa, không xoá) nên khác hiện tại là "Cập nhật (phiên bản mới)".
 *    Admin: ghi đè giá trị đang có (hợp đồng, công nợ, ngày xuất bảng kê); rebate / kỳ tạo gói riêng của khách rồi gán.
 *    Số hợp đồng khác admin thì không đổi được (là khoá hợp đồng trên admin): "Khác: đặt tay".
 *  - Phí trên Beautiful là giá ĐÃ GỒM VAT phí; tham số hợp đồng là giá CHƯA VAT → nhân (1 + VAT).
 *  - Gói đối soát mặc định của admin (GOLD / DIAMOND) dùng chung cho hàng trăm khách: rebate riêng phải tạo gói riêng rồi gán.
 */
import type { ThamSoHopDong, BacChietKhau } from './types';
import type { CauHinhAdmin, LoaiNgay } from './corporate-api';
import type { CauHinhBeautiful, DichVuBt, DongPhiBt, NhomChietKhauBt, BacBt, NgayTinhKy, BodyKyHoaDon, BodyGiaPhi } from './beautiful-kieu';

export type HanhDong = 'them_moi' | 'da_khop' | 'cap_nhat' | 'xung_dot' | 'mac_dinh' | 'giu_nguyen' | 'dien_tay';
export const TEN_HANH_DONG: Record<HanhDong, string> = {
  them_moi: 'Thêm mới', da_khop: 'Đã đúng', cap_nhat: 'Cập nhật', xung_dot: 'Khác: đặt tay', mac_dinh: 'Theo mặc định', giu_nguyen: 'Giữ nguyên', dien_tay: 'Cần điền tay',
};
/** Cách nhập khi sửa trực tiếp cột "Sẽ đặt". */
export type KieuGiaTri = 'chu' | 'tien' | 'ngay_trong_thang' | 'so_ngay' | 'thang' | 'ngay' | 'chon' | 'phi' | 'bac' | 'nhom_ck';
export type SuaTay = { gia_tri: any; nguoi_email: string | null; luc: string; ly_do?: string | null };
export type MucKeHoach = {
  khoa: string; noi: 'Admin' | 'Beautiful'; nhom: string; truong: string;
  hien_tai: string; se_dat: string; hanh_dong: HanhDong; ghi_chu?: string;
  kieu: KieuGiaTri; lua_chon?: { gt: string; ten: string }[]; dich_vu?: DichVuBt;
  /** Giá trị có cấu trúc sẽ đặt (đã tính sửa tay); null = chưa có. */
  gia_tri: any;
  /** Giá trị theo hợp đồng / mặc định, trước khi sửa tay. */
  theo_hop_dong: any; theo_hop_dong_chu: string;
  sua?: SuaTay;
};
export type GoiDay = {
  /** Body POST /ledger/corporate-terms; null = kỳ & hoá đơn không đổi. */
  ky: BodyKyHoaDon | null;
  /** Body POST /ledger/corporate-pricing; null = phí và chiết khấu không đổi. */
  gia_phi: BodyGiaPhi | null;
  /** Lý do chưa đẩy được (thiếu giá trị, ngày hiệu lực sai…). Có lỗi thì nút đẩy bị khoá. */
  loi: string[];
  /** Các lệnh ghi lên Admin (Corporate API); null = Admin không đổi. */
  admin: GoiAdmin | null;
  loi_admin: string[];
};
export type GoiAdmin = {
  hop_dong?: { tao: boolean; id: string; thang: string; han_muc: number | null; tep: { url: string; ten: string }[] };
  cong_no?: { tao: boolean; han_muc: number; no_toi_da: number; phat: { ty: number; ngay: number | null }; thuong: { ty: number; ngay: number | null } };
  goi?: { ten: string; ma: 'D30' | 'D1530'; rebate: { tu: number; den: number | null; ty: number }[]; thay_goi_rieng: boolean };
  ngay_xuat?: { hotel?: LoaiNgay; flight?: LoaiNgay };
};
export type KeHoach = { muc: MucKeHoach[]; dem: Record<HanhDong, number>; day: GoiDay };

/** Mặc định của team khi hợp đồng không quy định. */
export const MAC_DINH = { vat_trong_nuoc: 0.08, vat_quoc_te: 0, ngay_chot_ky: 1, han_hoa_don: 7, han_thanh_toan: 15, phi_xe: 0, vat_xe: 0.08 };

// ------------------------------- định dạng chữ -------------------------------
const dong = (x: number | null | undefined) => (x == null || !Number.isFinite(Number(x)) ? '—' : Math.round(Number(x)).toLocaleString('vi-VN') + 'đ');
const pct = (x: number | null | undefined) => (x == null ? '—' : `${(Math.round(Number(x) * 1_000_000) / 10_000).toLocaleString('vi-VN')}%`);
const thangChu = (t: string | null | undefined) => (t ? t.split('-').slice(0, 2).reverse().join('/') : '—');
const ngayChu = (t: string | null | undefined) => (t ? t.slice(0, 10).split('-').reverse().join('/') : '—');
const moc = (bs: { tu: number; den: number | null; ty: number }[]) => (bs.length ? bs.map((b) => `${dong(b.tu)}–${b.den == null ? 'trở lên' : dong(b.den)}: ${pct(b.ty)}`).join('; ') : 'Không có');
const TEN_DV: Record<DichVuBt, string> = { hotel: 'Khách sạn', flight: 'Vé', transport: 'Xe' };
const TEN_CACH: Record<string, string> = { per_room: 'mỗi phòng', per_booking: 'mỗi booking', per_ticket: 'mỗi vé', per_trip: 'mỗi chuyến' };
const TEN_NGAY_ADMIN: Record<string, string> = { booking: 'Ngày đặt', checkin: 'Ngày nhận phòng', checkout: 'Ngày trả phòng', departure: 'Ngày bay' };
const TEN_NGAY_BT: Record<string, string> = { booking_date: 'Ngày đặt', check_out_date: 'Ngày trả phòng' };

export function chuPhi(p: Partial<DongPhiBt> | null | undefined): string {
  if (!p || p.amount == null) return '—';
  const tien = p.unit === 'percent' ? (p.amount === 0 ? '0' : pct(p.amount)) : `${dong(p.amount)}${p.charge_basis ? ' ' + (TEN_CACH[p.charge_basis] ?? p.charge_basis) : ''}`;
  return `${tien} (đã gồm VAT phí ${pct(p.vat_rate ?? 0)})`;
}
export function chuNhom(gs: NhomChietKhauBt[] | null | undefined): string {
  if (!gs || !gs.length) return 'Chưa cấu hình';
  return gs.map((g) => {
    const ten = g.services.map((s) => TEN_DV[s] ?? s).join(' + ');
    const bac = g.tiers.length ? g.tiers.map((t) => `từ ${dong(t.from)}: ${g.services.map((s) => (g.services.length > 1 ? `${TEN_DV[s]} ` : '') + pct(t.rates?.[s] ?? 0)).join(', ')}`).join('; ') : 'không chiết khấu';
    return `${ten}${g.services.length > 1 ? ' (chung mốc)' : ''}: ${bac}. VAT chiết khấu ${pct(g.vat_domestic)} / ${pct(g.vat_international)}`;
  }).join(' | ');
}
/** Hiển thị một giá trị theo kiểu nhập. */
export function chuGiaTri(kieu: KieuGiaTri, v: any, lua_chon?: { gt: string; ten: string }[]): string {
  if (v == null || v === '') return '—';
  switch (kieu) {
    case 'tien': return dong(v);
    case 'ngay_trong_thang': return `Ngày ${v}`;
    case 'so_ngay': return `${v} ngày`;
    case 'thang': return thangChu(v);
    case 'ngay': return ngayChu(v);
    case 'chon': return lua_chon?.find((x) => x.gt === v)?.ten ?? String(v);
    case 'phi': return chuPhi(v);
    case 'bac': return moc(v);
    case 'nhom_ck': return chuNhom(v);
    default: return String(v);
  }
}

// ------------------------------- so sánh -------------------------------
const gan = (a: number | null | undefined, b: number | null | undefined, sai = 1) => a != null && b != null && Math.abs(Number(a) - Number(b)) <= sai;
/** Phí (đồng) sau khi cộng VAT: làm tròn; lệch số chẵn nghìn tối đa 2đ thì về số chẵn (18.519 × 1,08 = 20.000,5 → 20.000). Tỷ lệ (< 1) giữ nguyên. */
export const lamTronPhi = (x: number | null) => { if (x == null || x < 1) return x; const r = Math.round(x), c = Math.round(x / 1000) * 1000; return Math.abs(r - c) <= 2 ? c : r; };
const khoaChu = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Hai bộ mốc giống nhau: cùng số bậc, cùng tỷ lệ; mốc lệch tối đa 1đ (kiểu ghi 100.000.001); "trở lên" ≈ mốc ≥ 999.000.000. */
export function cungMoc(a: { tu: number; den: number | null; ty: number }[], b: { tu: number; den: number | null; ty: number }[]): boolean {
  const n = (x: { tu: number; den: number | null; ty: number }[]) => x.filter((m) => m.ty > 0).map((m) => ({ ...m, den: m.den == null || m.den >= 999_000_000 ? null : m.den })).sort((p, q) => p.tu - q.tu);
  const p = n(a), q = n(b);
  return p.length === q.length && p.every((m, i) => Math.abs(m.ty - q[i].ty) < 1e-9 && Math.abs(m.tu - q[i].tu) <= 1 && (m.den === null ? q[i].den === null : q[i].den !== null && Math.abs(m.den - q[i].den!) <= 1));
}
export function cungPhi(a: Partial<DongPhiBt> | null | undefined, b: Partial<DongPhiBt> | null | undefined): boolean {
  if (!a || !b) return false;
  if (a.unit !== b.unit || !gan(a.vat_rate ?? 0, b.vat_rate ?? 0, 1e-9)) return false;
  if (a.unit === 'percent') return gan(a.amount, b.amount, 1e-9);
  return gan(a.amount, b.amount, 1) && (a.charge_basis ?? null) === (b.charge_basis ?? null);
}
/** Chuẩn hoá nhóm chiết khấu để so: dịch vụ sắp xếp, đủ tỷ lệ cho mỗi dịch vụ, bỏ bậc liền kề trùng tỷ lệ, bỏ bậc 0đ 0% ở đầu. */
function chuanNhom(gs: NhomChietKhauBt[]): string {
  const ds = gs.map((g) => {
    const sv = [...g.services].sort();
    const tiers: { from: number; r: number[] }[] = [];
    for (const t of [...g.tiers].sort((x, y) => x.from - y.from)) {
      const r = sv.map((s) => Math.round(Number(t.rates?.[s] ?? 0) * 1e8) / 1e8);
      const truoc = tiers[tiers.length - 1];
      if (truoc ? truoc.r.join() === r.join() : r.every((x) => x === 0)) continue;
      tiers.push({ from: Math.round(t.from), r });
    }
    // "không chiết khấu" (tiers: []) và một bậc 0% đều coi là không có bậc
    return { sv, vd: Math.round(g.vat_domestic * 1e6), vq: Math.round(g.vat_international * 1e6), tiers };
  }).sort((x, y) => x.sv.join().localeCompare(y.sv.join()));
  return JSON.stringify(ds);
}
export const cungNhom = (a: NhomChietKhauBt[] | null | undefined, b: NhomChietKhauBt[] | null | undefined) => !!a && !!b && chuanNhom(a) === chuanNhom(b);

// ------------------------------- từ tham số hợp đồng -------------------------------
const bacHd = (ts: ThamSoHopDong, loai: 'khach_san' | 've_may_bay'): BacChietKhau[] => {
  const b = (ts.bac_chiet_khau?.[loai] ?? []).filter((x) => x.ty > 0);
  if (b.length) return [...b].sort((p, q) => p.tu - q.tu);
  const phang = ts.ty_le_chiet_khau?.[loai] ?? 0;
  return phang > 0 ? [{ tu: 0, den: null, ty: phang }] : [];
};
/** Tỷ lệ tại mức chi tiêu p: bậc có tu ≤ p < den (den null = trở lên). */
const tyTai = (bs: BacChietKhau[], p: number) => bs.filter((b) => p >= b.tu && (b.den == null || p < b.den)).pop()?.ty ?? 0;
/** Các điểm bắt đầu bậc: 0, mỗi "từ", và "đến" của bậc có trần mà không có bậc kế tiếp (sau trần là 0%). */
const diemBac = (bs: BacChietKhau[]) => [0, ...bs.map((b) => b.tu), ...bs.filter((b) => b.den != null && !bs.some((c) => c.tu >= b.den! && c.tu <= b.den! + 1)).map((b) => b.den!)];

/** Bậc chiết khấu hợp đồng → các bậc Beautiful cho một nhóm dịch vụ. Không có bậc nào → [] (không chiết khấu). */
export function bacBeautiful(theoDv: Partial<Record<DichVuBt, BacChietKhau[]>>): BacBt[] {
  const sv = Object.keys(theoDv) as DichVuBt[];
  if (sv.every((s) => !(theoDv[s] ?? []).length)) return [];
  const diem = [...new Set(sv.flatMap((s) => diemBac(theoDv[s] ?? [])))].sort((a, b) => a - b);
  const out: BacBt[] = [];
  for (const p of diem) {
    const rates = Object.fromEntries(sv.map((s) => [s, tyTai(theoDv[s] ?? [], p)])) as Partial<Record<DichVuBt, number>>;
    const truoc = out[out.length - 1];
    if (truoc && sv.every((s) => truoc.rates[s] === rates[s])) continue;
    out.push({ from: p, rates });
  }
  return out;
}

/** Phí vé quốc tế theo nhóm hành trình của hợp đồng → hai dòng Beautiful (ĐNÁ/Đông Bắc Á; Âu/Úc/Mỹ/Canada). */
function phiQuocTe(ts: ThamSoHopDong): { dna: number | null; au: number | null } {
  const qt = (ts.phi_ve_theo_nhom ?? []).filter((g) => !g.noi_dia);
  const tim = (re: RegExp) => qt.find((g) => re.test(`${g.ten} ${(g.tu_khoa ?? []).join(' ')}`))?.phi ?? null;
  let dna = tim(/đông nam á|đông bắc á|dna|đna|sea|sna|châu á|asia|thai|singapore|nhat|han|trung/i);
  let au = tim(/âu|úc|mỹ|my\b|canada|euro|aus|us\b|châu mỹ|châu âu/i);
  if (qt.length === 1) { dna = dna ?? qt[0].phi; au = au ?? qt[0].phi; }
  const phang = ts.phi_dich_vu?.ve_may_bay ?? null;
  return { dna: dna ?? (qt.length ? null : phang), au: au ?? (qt.length ? null : phang) };
}

/** Một dòng phí Beautiful từ phí hợp đồng (chưa VAT). x < 1 là tỷ lệ trên giá trị; ≥ 1 là đồng. */
function phiTuHd(service: DichVuBt, scope: string, x: number | null | undefined, cu: DongPhiBt | undefined, vatMacDinh: number): { phi: DongPhiBt | null; ghi_chu?: string } {
  if (x == null || !Number.isFinite(Number(x))) return { phi: null };
  const vat = cu?.vat_rate ?? vatMacDinh;
  const coSo = service === 'hotel' ? 'per_booking' : service === 'flight' ? 'per_ticket' : 'per_trip';
  if (x === 0) return { phi: cu?.unit === 'vnd' ? { service, scope, unit: 'vnd', amount: 0, charge_basis: cu.charge_basis ?? coSo, vat_rate: vat } : { service, scope, unit: 'percent', amount: 0, charge_basis: null, vat_rate: vat } };
  if (x < 1) return { phi: { service, scope, unit: 'percent', amount: Math.round(x * (1 + vat) * 1e8) / 1e8, charge_basis: null, vat_rate: vat } };
  const cach = cu?.unit === 'vnd' && cu.charge_basis ? cu.charge_basis : coSo;
  return {
    phi: { service, scope, unit: 'vnd', amount: lamTronPhi(x * (1 + vat))!, charge_basis: cach, vat_rate: vat },
    ghi_chu: [vat > 0 ? `Hợp đồng chưa VAT: ${dong(x)}` : null, service === 'hotel' && !(cu?.unit === 'vnd' && cu.charge_basis) ? 'Hợp đồng không ghi tính theo phòng hay booking: mặc định mỗi booking, kiểm lại' : null].filter(Boolean).join('. ') || undefined,
  };
}

/** Nhóm chiết khấu Beautiful từ hợp đồng. Xe: hợp đồng không quy định → giữ nhóm xe đang có, chưa có thì không chiết khấu. */
export function nhomTuHd(ts: ThamSoHopDong, cu: NhomChietKhauBt[] | null): NhomChietKhauBt[] {
  const ks = bacHd(ts, 'khach_san'), ve = bacHd(ts, 've_may_bay');
  const vatCua = (s: DichVuBt) => { const g = (cu ?? []).find((x) => x.services.includes(s)); return { vat_domestic: g?.vat_domestic ?? MAC_DINH.vat_trong_nuoc, vat_international: g?.vat_international ?? MAC_DINH.vat_quoc_te }; };
  const out: NhomChietKhauBt[] = ts.co_so_bac_chiet_khau === 'tong'
    ? [{ services: ['hotel', 'flight'], ...vatCua('hotel'), tiers: bacBeautiful({ hotel: ks, flight: ve }) }]
    : [{ services: ['hotel'], ...vatCua('hotel'), tiers: bacBeautiful({ hotel: ks }) }, { services: ['flight'], ...vatCua('flight'), tiers: bacBeautiful({ flight: ve }) }];
  const xeCu = (cu ?? []).find((g) => g.services.length === 1 && g.services[0] === 'transport');
  out.push(xeCu ? JSON.parse(JSON.stringify(xeCu)) : { services: ['transport'], vat_domestic: MAC_DINH.vat_xe, vat_international: MAC_DINH.vat_quoc_te, tiers: [] });
  return out;
}

// ------------------------------- kiểm giá trị (dùng cả khi lưu sửa tay và trước khi đẩy) -------------------------------
/** Kiểm một dòng phí theo quy tắc của Beautiful. Trả về lỗi tiếng Việt hoặc null. */
export function kiemPhi(p: any, service: DichVuBt): string | null {
  if (!p || (p.unit !== 'percent' && p.unit !== 'vnd')) return 'Đơn vị phải là % hoặc đồng.';
  const a = Number(p.amount);
  if (!Number.isFinite(a) || a < 0) return 'Số phí phải không âm.';
  if (p.unit === 'percent' && !(a < 1)) return 'Phí % phải nhỏ hơn 100%.';
  if (p.unit === 'percent' && p.charge_basis != null) return 'Phí % không có cách tính.';
  if (p.unit === 'vnd' && !Number.isInteger(a)) return 'Phí tiền phải là số nguyên đồng.';
  const cach: Record<DichVuBt, string[]> = { hotel: ['per_room', 'per_booking'], flight: ['per_ticket', 'per_booking'], transport: ['per_trip'] };
  if (p.unit === 'vnd' && !cach[service].includes(p.charge_basis)) return `Cách tính phải là: ${cach[service].map((c) => TEN_CACH[c]).join(' / ')}.`;
  const v = Number(p.vat_rate);
  if (!Number.isFinite(v) || v < 0 || v > 1) return 'VAT phí phải từ 0 đến 100%.';
  return null;
}
export function kiemNhom(gs: any): string | null {
  if (!Array.isArray(gs)) return 'Danh sách nhóm không hợp lệ.';
  const da = new Set<string>();
  for (const [i, g] of gs.entries()) {
    const ten = `Nhóm ${i + 1}`;
    if (!Array.isArray(g?.services) || !g.services.length) return `${ten}: chưa chọn dịch vụ.`;
    for (const s of g.services) { if (!['hotel', 'flight', 'transport'].includes(s)) return `${ten}: dịch vụ không hợp lệ.`; if (da.has(s)) return `${TEN_DV[s as DichVuBt]} nằm ở hai nhóm.`; da.add(s); }
    for (const k of ['vat_domestic', 'vat_international']) { const v = Number(g[k]); if (!Number.isFinite(v) || v < 0 || v > 1) return `${ten}: VAT chiết khấu phải từ 0 đến 100%.`; }
    if (!Array.isArray(g.tiers)) return `${ten}: bậc không hợp lệ.`;
    for (const [j, t] of g.tiers.entries()) {
      if (!Number.isInteger(Number(t?.from)) || Number(t.from) < 0) return `${ten}, bậc ${j + 1}: mốc phải là số nguyên đồng không âm.`;
      if (j > 0 && !(Number(t.from) > Number(g.tiers[j - 1].from))) return `${ten}, bậc ${j + 1}: mốc phải lớn hơn bậc trước.`;
      for (const s of g.services) { const r = Number(t.rates?.[s]); if (!Number.isFinite(r) || r < 0 || r >= 1) return `${ten}, bậc ${j + 1}: tỷ lệ ${TEN_DV[s as DichVuBt]} phải từ 0 đến dưới 100%.`; }
      if (Object.keys(t.rates ?? {}).some((s) => !g.services.includes(s))) return `${ten}, bậc ${j + 1}: có tỷ lệ của dịch vụ ngoài nhóm.`;
    }
  }
  return null;
}
/** Kiểm giá trị sửa tay theo kiểu nhập. */
export function kiemGiaTri(m: Pick<MucKeHoach, 'kieu' | 'lua_chon' | 'dich_vu'>, v: any): string | null {
  if (v == null || v === '') return 'Chưa nhập giá trị.';
  switch (m.kieu) {
    case 'tien': return Number.isInteger(v) && v >= 0 ? null : 'Số tiền phải là số nguyên đồng không âm.';
    case 'ngay_trong_thang': return Number.isInteger(v) && v >= 1 && v <= 31 ? null : 'Ngày phải từ 1 đến 31.';
    case 'so_ngay': return Number.isInteger(v) && v >= 0 && v <= 365 ? null : 'Số ngày phải là số nguyên từ 0.';
    case 'thang': return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v)) ? null : 'Tháng dạng YYYY-MM.';
    case 'ngay': return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(String(v))) ? null : 'Ngày dạng YYYY-MM-DD.';
    case 'chon': return m.lua_chon?.some((x) => x.gt === v) ? null : 'Lựa chọn không hợp lệ.';
    case 'phi': return kiemPhi(v, m.dich_vu ?? 'hotel');
    case 'nhom_ck': return kiemNhom(v);
    case 'bac': return Array.isArray(v) && v.every((b: any) => Number.isFinite(b?.tu) && (b.den == null || Number.isFinite(b.den)) && Number.isFinite(b?.ty) && b.ty >= 0 && b.ty < 1) ? null : 'Bậc không hợp lệ.';
    default: return typeof v === 'string' && v.trim() ? null : 'Chưa nhập giá trị.';
  }
}

// ------------------------------- lập kế hoạch -------------------------------
/** Ngày đầu của tháng / ngày YYYY-MM-DD từ chuỗi 'YYYY-MM' hoặc 'YYYY-MM-DD…'. */
const ngayDau = (t: string | null | undefined) => (!t ? null : /^\d{4}-\d{2}$/.test(t) ? `${t}-01` : /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null);
const ngayDauThangSau = (homNay: string) => { const [y, m] = homNay.split('-').map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`; };

export type DauVaoHopDong = { ngay_ky?: string | null; hieu_luc_tu?: string | null; ten_khach?: string | null; so_hop_dong?: string | null; corporate_id?: string | null };

/**
 * @param ts tham số máy của phiên bản mới nhất
 * @param hd thông tin hợp đồng; hieu_luc_tu nên là ngày hiệu lực của phiên bản tham số mới nhất
 * @param sua giá trị sửa tay theo khoá dòng
 * @param homNay YYYY-MM-DD giờ Việt Nam (để chọn ngày hiệu lực khi hợp đồng không sau phiên bản mới nhất)
 */
export function lapKeHoach(ts: ThamSoHopDong, hd: DauVaoHopDong, admin: CauHinhAdmin | null, bt: CauHinhBeautiful | null,
  sua: Record<string, SuaTay> = {}, homNay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)): KeHoach {
  const muc: MucKeHoach[] = [];
  type Dong = {
    khoa: string; noi: 'Admin' | 'Beautiful'; nhom: string; truong: string; kieu: KieuGiaTri; lua_chon?: { gt: string; ten: string }[]; dich_vu?: DichVuBt;
    hien: any; bang: (a: any, b: any) => boolean; ghi_chu?: string;
  } & ({ loai: 'hd'; moi: any; dienTay?: string; khacLa?: HanhDong } | { loai: 'md'; macDinh: any });
  const them = (d: Dong) => {
    const chu = (v: any) => chuGiaTri(d.kieu, v, d.lua_chon);
    const coHien = d.hien != null && d.hien !== '';
    const hien_tai = coHien ? chu(d.hien) : 'Trống';
    const khac: HanhDong = (d.loai === 'hd' && d.khacLa) || 'cap_nhat';
    let gia: any, theo: any, hanh: HanhDong, ghi = d.ghi_chu;
    if (d.loai === 'hd') {
      theo = d.dienTay ? null : d.moi;
      if (theo == null) { gia = coHien && !d.dienTay ? d.hien : null; hanh = gia != null ? 'giu_nguyen' : 'dien_tay'; ghi = d.dienTay ?? (gia != null ? 'Hợp đồng không có: giữ giá trị đang có' : 'Hợp đồng chưa có tham số này'); }
      else if (!coHien) { gia = theo; hanh = 'them_moi'; }
      else if (d.bang(d.hien, theo)) { gia = d.hien; hanh = 'da_khop'; }
      else { gia = theo; hanh = khac; }
    } else {
      theo = coHien ? d.hien : d.macDinh;
      gia = theo;
      hanh = coHien ? 'giu_nguyen' : 'mac_dinh';
      ghi = ghi ?? (coHien ? 'Hợp đồng không quy định: giữ giá trị đang có' : 'Hợp đồng không quy định: dùng mặc định, cần xác nhận');
    }
    const s = sua[d.khoa];
    if (s && s.gia_tri != null) {
      gia = s.gia_tri;
      hanh = !coHien ? 'them_moi' : d.bang(d.hien, gia) ? 'da_khop' : khac;
    }
    muc.push({ khoa: d.khoa, noi: d.noi, nhom: d.nhom, truong: d.truong, hien_tai, se_dat: chu(gia), hanh_dong: hanh, ghi_chu: ghi,
      kieu: d.kieu, lua_chon: d.lua_chon, dich_vu: d.dich_vu, gia_tri: gia ?? null, theo_hop_dong: theo ?? null, theo_hop_dong_chu: chu(theo), sua: s && s.gia_tri != null ? s : undefined });
  };
  const bangSo = (sai = 1) => (a: any, b: any) => gan(a, b, sai);
  const bangChu = (a: any, b: any) => khoaChu(a) === khoaChu(b);

  // ================= Admin =================
  const a = admin;
  them({ khoa: 'admin.so_hop_dong', noi: 'Admin', nhom: 'Hợp đồng', truong: 'Số hợp đồng (Contract ID)', kieu: 'chu', loai: 'hd', hien: a?.so_hop_dong ?? null, moi: ts.so_hop_dong || null, bang: bangChu,
    khacLa: 'xung_dot', ghi_chu: a?.so_hop_dong && !bangChu(a.so_hop_dong, ts.so_hop_dong) ? 'Số hợp đồng là khoá hợp đồng trên admin, không đổi được ở đây: sửa trên admin, hoặc sửa dòng này bằng số đang có để đặt các trường khác' : undefined });
  const thangHd = (hd.ngay_ky ?? '').slice(0, 7) || (hd.hieu_luc_tu ?? '').slice(0, 7) || null;
  them({ khoa: 'admin.thang_hop_dong', noi: 'Admin', nhom: 'Hợp đồng', truong: 'Ngày hợp đồng (tháng)', kieu: 'thang', loai: 'hd', hien: a?.hieu_luc_tu ?? null, moi: thangHd, bang: (x, y) => x === y,
    ghi_chu: hd.ngay_ky ? `Ghi ngày ký ${ngayChu(hd.ngay_ky)}` : 'Chưa có ngày ký: ghi ngày đầu tháng hiệu lực' });
  const han = ts.han_muc_thang > 0 ? ts.han_muc_thang : null;
  them({ khoa: 'admin.han_muc', noi: 'Admin', nhom: 'Hợp đồng', truong: 'Hạn mức tháng (Monthly limit)', kieu: 'tien', loai: 'hd', hien: a?.han_muc_thang ?? null, moi: han, bang: bangSo() });
  them({ khoa: 'admin.han_muc_cong_no', noi: 'Admin', nhom: 'Công nợ', truong: 'Hạn mức công nợ tháng', kieu: 'tien', loai: 'hd', hien: a?.cong_no?.han_muc_thang ?? null, moi: han, bang: bangSo() });
  them({ khoa: 'admin.no_toi_da', noi: 'Admin', nhom: 'Công nợ', truong: 'Nợ tối đa (Max debt)', kieu: 'tien', loai: 'md', hien: a?.cong_no?.no_toi_da ?? null, macDinh: han, bang: bangSo(),
    ghi_chu: a?.cong_no?.no_toi_da != null ? undefined : 'Hợp đồng không quy định riêng: đề xuất bằng hạn mức tháng, cần xác nhận' });

  const KY_ADMIN = [{ gt: 'D30', ten: '1 kỳ/tháng (D30)' }, { gt: 'D1530', ten: '2 kỳ: ngày 15 và cuối tháng (D1530)' }];
  const kyMa = ts.ky?.kieu === 'thang' ? 'D30' : ts.ky?.kieu === 'hai_dot' && ts.ky.ngay_cat === 15 ? 'D1530' : null;
  const goiChung = !a?.goi || a.goi.dung_chung;
  const ghiGoi = a?.goi ? `Đang ở gói ${a.goi.ten ?? ''} (${a.goi.ma ?? '?'})${a.goi.dung_chung ? ', gói mặc định dùng chung' : ', gói riêng'}` : undefined;
  them({ khoa: 'admin.ky', noi: 'Admin', nhom: 'Gói đối soát', truong: 'Kỳ đối soát', kieu: 'chon', lua_chon: KY_ADMIN, loai: 'hd', hien: a?.goi?.ma ?? null, moi: kyMa, bang: (x, y) => x === y,
    dienTay: kyMa ? undefined : 'Kỳ của hợp đồng không khớp D30 / D1530 có sẵn trên admin',
    khacLa: goiChung ? 'them_moi' : 'cap_nhat', ghi_chu: [ghiGoi, goiChung ? 'Tạo gói riêng cho khách rồi gán; không sửa gói dùng chung' : 'Tạo gói riêng mới rồi gán thay gói riêng cũ'].filter(Boolean).join('. ') || undefined });

  const ks = bacHd(ts, 'khach_san'), ve = bacHd(ts, 've_may_bay');
  const tachBac = ks.length > 0 && ve.length > 0 && !cungMoc(ks, ve);
  them({ khoa: 'admin.rebate', noi: 'Admin', nhom: 'Gói đối soát', truong: 'Bậc rebate', kieu: 'bac', loai: 'hd', hien: a?.goi ? (a.rebate ?? []) : null, moi: ks.length ? ks : ve, bang: (x, y) => cungMoc(x ?? [], y ?? []),
    dienTay: tachBac ? 'Admin chỉ có một bộ rebate chung, hợp đồng tách khách sạn và vé: chọn bộ ghi lên admin (Beautiful vẫn tách riêng)' : undefined,
    khacLa: goiChung ? 'them_moi' : 'cap_nhat', ghi_chu: goiChung ? 'Ghi vào gói riêng của khách; gói dùng chung giữ nguyên' : undefined });
  const NGAY_KS = [{ gt: 'checkout', ten: 'Ngày trả phòng' }, { gt: 'booking', ten: 'Ngày đặt' }, { gt: 'checkin', ten: 'Ngày nhận phòng' }];
  const NGAY_VE = [{ gt: 'booking', ten: 'Ngày đặt' }, { gt: 'departure', ten: 'Ngày bay' }];
  const nbk = a?.ngay_bang_ke;
  them({ khoa: 'admin.ngay_ks', noi: 'Admin', nhom: 'Xuất bảng kê', truong: 'Khách sạn tính kỳ theo', kieu: 'chon', lua_chon: NGAY_KS, loai: 'md', hien: nbk?.tu_admin.hotel ? nbk.hotel : null, macDinh: 'checkout', bang: (x, y) => x === y });
  them({ khoa: 'admin.ngay_ve', noi: 'Admin', nhom: 'Xuất bảng kê', truong: 'Vé tính kỳ theo', kieu: 'chon', lua_chon: NGAY_VE, loai: 'md', hien: nbk?.tu_admin.flight ? nbk.flight : null, macDinh: 'booking', bang: (x, y) => x === y });

  // ================= Beautiful =================
  const k = bt?.ky ?? null;
  const NGAY_BT = [{ gt: 'check_out_date', ten: 'Ngày trả phòng' }, { gt: 'booking_date', ten: 'Ngày đặt' }];
  const ngayBt = (l: LoaiNgay | undefined): NgayTinhKy | null => (l === 'checkout' ? 'check_out_date' : l === 'booking' ? 'booking_date' : null);
  const hai = ts.ky?.kieu === 'hai_dot';
  them({ khoa: 'bt.ky.statement_day', noi: 'Beautiful', nhom: 'Kỳ & hoá đơn', truong: 'Ngày bắt đầu kỳ', kieu: 'ngay_trong_thang',
    ...(hai ? { loai: 'hd' as const, moi: null, dienTay: 'Hợp đồng 2 đợt/tháng: Beautiful chỉ có một ngày chốt kỳ mỗi tháng, chọn tay' } : { loai: 'md' as const, macDinh: MAC_DINH.ngay_chot_ky }),
    hien: k?.statementDay ?? null, bang: (x, y) => x === y });
  them({ khoa: 'bt.ky.invoice_days', noi: 'Beautiful', nhom: 'Kỳ & hoá đơn', truong: 'Số ngày xuất hoá đơn sau kỳ', kieu: 'so_ngay', loai: 'md', hien: k?.invoiceDays ?? null, macDinh: MAC_DINH.han_hoa_don, bang: (x, y) => x === y });
  them({ khoa: 'bt.ky.due_days', noi: 'Beautiful', nhom: 'Kỳ & hoá đơn', truong: 'Hạn thanh toán sau hoá đơn', kieu: 'so_ngay', loai: 'md', hien: k?.dueDays ?? null, macDinh: MAC_DINH.han_thanh_toan, bang: (x, y) => x === y });
  them({ khoa: 'bt.ky.hotel_date_basis', noi: 'Beautiful', nhom: 'Kỳ & hoá đơn', truong: 'Khách sạn tính kỳ theo', kieu: 'chon', lua_chon: NGAY_BT, loai: 'md', hien: k?.hotelDateBasis ?? null,
    macDinh: (nbk?.tu_admin.hotel && ngayBt(nbk.hotel)) || 'check_out_date', bang: (x, y) => x === y });
  them({ khoa: 'bt.ky.flight_date_basis', noi: 'Beautiful', nhom: 'Kỳ & hoá đơn', truong: 'Vé tính kỳ theo', kieu: 'chon', lua_chon: NGAY_BT, loai: 'md', hien: k?.flightDateBasis ?? null,
    macDinh: (nbk?.tu_admin.flight && ngayBt(nbk.flight)) || 'booking_date', bang: (x, y) => x === y });

  const phiCu = (s: DichVuBt, sc: string) => bt?.phi?.fees.find((f) => f.service === s && f.scope === sc);
  const qt = phiQuocTe(ts);
  const nd = (ts.phi_ve_theo_nhom ?? []).find((g) => g.noi_dia)?.phi ?? ts.phi_dich_vu?.ve_may_bay ?? null;
  const ksHd = ts.phi_dich_vu?.khach_san ?? null;
  const DONG_PHI: { s: DichVuBt; sc: string; truong: string; x: number | null | undefined; vat: number; md?: boolean }[] = [
    { s: 'hotel', sc: 'domestic', truong: 'Phí khách sạn nội địa', x: ksHd, vat: MAC_DINH.vat_trong_nuoc },
    { s: 'hotel', sc: 'international', truong: 'Phí khách sạn quốc tế', x: ksHd, vat: MAC_DINH.vat_quoc_te },
    { s: 'flight', sc: 'domestic', truong: 'Phí vé nội địa (một chiều)', x: nd, vat: MAC_DINH.vat_trong_nuoc },
    { s: 'flight', sc: 'sea_nea', truong: 'Phí vé Đông Nam Á, Đông Bắc Á', x: qt.dna, vat: MAC_DINH.vat_quoc_te },
    { s: 'flight', sc: 'euro_aus_us_ca', truong: 'Phí vé Âu, Úc, Mỹ, Canada', x: qt.au, vat: MAC_DINH.vat_quoc_te },
    { s: 'transport', sc: 'all', truong: 'Phí dịch vụ xe', x: null, vat: MAC_DINH.vat_xe, md: true },
  ];
  for (const d of DONG_PHI) {
    const cu = phiCu(d.s, d.sc) ?? null;
    const khoa = `bt.phi.${d.s}.${d.sc}`;
    if (d.md) { them({ khoa, noi: 'Beautiful', nhom: 'Phí dịch vụ', truong: d.truong, kieu: 'phi', dich_vu: d.s, loai: 'md', hien: cu, macDinh: { service: d.s, scope: d.sc, unit: 'vnd', amount: MAC_DINH.phi_xe, charge_basis: 'per_trip', vat_rate: d.vat }, bang: cungPhi }); continue; }
    const r = phiTuHd(d.s, d.sc, d.x, cu ?? undefined, d.vat);
    them({ khoa, noi: 'Beautiful', nhom: 'Phí dịch vụ', truong: d.truong, kieu: 'phi', dich_vu: d.s, loai: 'hd', hien: cu, moi: r.phi, bang: cungPhi, ghi_chu: r.ghi_chu });
  }
  const nhomCu = bt?.chiet_khau?.groups ?? null;
  them({ khoa: 'bt.chiet_khau', noi: 'Beautiful', nhom: 'Chiết khấu', truong: 'Chiết khấu theo mức chi tiêu kỳ', kieu: 'nhom_ck', loai: 'hd', hien: nhomCu && nhomCu.length ? nhomCu : null, moi: nhomTuHd(ts, nhomCu), bang: cungNhom,
    ghi_chu: ts.co_so_bac_chiet_khau === 'tong' ? 'Hợp đồng xét bậc trên tổng chi tiêu: khách sạn và vé chung một nhóm' : 'Mỗi dịch vụ xét bậc theo chi tiêu của riêng nó. Xe: hợp đồng không quy định, giữ nhóm đang có' });

  // ---------------- Ngày áp dụng phiên bản mới trên Beautiful ----------------
  const moiNhat = [bt?.phi_moi_nhat, bt?.chiet_khau_moi_nhat, bt?.ky_moi_nhat].filter(Boolean).sort().pop() ?? null;
  const tuHd = ngayDau(hd.hieu_luc_tu) ?? ngayDau(hd.ngay_ky);
  const ngayMacDinh = tuHd && (!moiNhat || tuHd > moiNhat) ? tuHd : ngayDauThangSau(homNay);
  const sNgay = sua['bt.hieu_luc_tu'];
  const ngay: string = sNgay?.gia_tri ?? ngayMacDinh;
  muc.push({ khoa: 'bt.hieu_luc_tu', noi: 'Beautiful', nhom: 'Phiên bản mới', truong: 'Áp dụng từ ngày', kieu: 'ngay', gia_tri: ngay, theo_hop_dong: ngayMacDinh, theo_hop_dong_chu: ngayChu(ngayMacDinh), sua: sNgay,
    hien_tai: moiNhat ? `Phiên bản mới nhất: kỳ ${ngayChu(bt?.ky_moi_nhat)}, phí ${ngayChu(bt?.phi_moi_nhat)}, chiết khấu ${ngayChu(bt?.chiet_khau_moi_nhat)}` : 'Chưa có phiên bản',
    se_dat: ngayChu(ngay), hanh_dong: 'them_moi',
    ghi_chu: tuHd && moiNhat && tuHd <= moiNhat && !sNgay ? `Hiệu lực hợp đồng (${ngayChu(tuHd)}) không sau phiên bản mới nhất: đề xuất ngày 1 tháng sau, kiểm lại` : 'Ngày phí, chiết khấu, kỳ mới bắt đầu áp (theo ngày giao dịch)' });

  // ---------------- Payload đẩy lên Beautiful ----------------
  const lay = (khoa: string) => muc.find((m) => m.khoa === khoa)!;
  const doi = (m: MucKeHoach) => m.hanh_dong === 'them_moi' || m.hanh_dong === 'cap_nhat' || m.hanh_dong === 'mac_dinh' || m.hanh_dong === 'xung_dot';
  const loi: string[] = [];
  const ghiChu = `Tuân thủ: theo hợp đồng ${hd.so_hop_dong || ts.so_hop_dong || ''}`.trim();
  const corp = hd.corporate_id ?? '';

  const dongKy = muc.filter((m) => m.khoa.startsWith('bt.ky.'));
  let ky: GoiDay['ky'] = null;
  if (dongKy.some(doi)) {
    const v = (f: string) => lay(`bt.ky.${f}`).gia_tri;
    if (dongKy.some((m) => m.gia_tri == null)) loi.push(`Kỳ & hoá đơn: còn ${dongKy.filter((m) => m.gia_tri == null).map((m) => m.truong.toLowerCase()).join(', ')} chưa có giá trị.`);
    else if (bt?.ky_moi_nhat && ngay <= bt.ky_moi_nhat) loi.push(`Kỳ & hoá đơn: ngày áp dụng phải sau phiên bản mới nhất (${ngayChu(bt.ky_moi_nhat)}).`);
    ky = { corporate_id: corp, ...(admin?.ten_hien_thi || hd.ten_khach ? { corporate_name: admin?.ten_hien_thi || hd.ten_khach || undefined } : {}), effective_from: ngay,
      statement_day: v('statement_day'), invoice_days: v('invoice_days'), due_days: v('due_days'), hotel_date_basis: v('hotel_date_basis'), flight_date_basis: v('flight_date_basis'), notes: ghiChu };
  }
  const dongPhi = muc.filter((m) => m.khoa.startsWith('bt.phi.'));
  const ck = lay('bt.chiet_khau');
  const guiPhi = dongPhi.some(doi), guiCk = doi(ck);
  let gia_phi: GoiDay['gia_phi'] = null;
  if (guiPhi || guiCk) {
    gia_phi = { corporate_id: corp, effective_from: ngay, notes: ghiChu };
    if (guiPhi) {
      const thieu = dongPhi.filter((m) => m.gia_tri == null);
      if (thieu.length) loi.push(`Phí: còn ${thieu.map((m) => m.truong.toLowerCase()).join(', ')} chưa có giá trị (bấm Sửa để điền).`);
      for (const m of dongPhi) if (m.gia_tri != null) { const e = kiemPhi(m.gia_tri, m.dich_vu!); if (e) loi.push(`${m.truong}: ${e}`); }
      if (bt?.phi_moi_nhat && ngay <= bt.phi_moi_nhat) loi.push(`Phí: ngày áp dụng phải sau phiên bản phí mới nhất (${ngayChu(bt.phi_moi_nhat)}).`);
      gia_phi.fees = dongPhi.filter((m) => m.gia_tri != null).map((m) => {
        const [, , s, sc] = m.khoa.split('.');
        const g = m.gia_tri as DongPhiBt;
        return { service: s as DichVuBt, scope: sc, unit: g.unit, amount: g.amount, charge_basis: g.unit === 'percent' ? null : g.charge_basis, vat_rate: g.vat_rate };
      });
    }
    if (guiCk) {
      const e = ck.gia_tri == null ? 'chưa có giá trị' : kiemNhom(ck.gia_tri);
      if (e) loi.push(`Chiết khấu: ${e}`);
      if (bt?.chiet_khau_moi_nhat && ngay <= bt.chiet_khau_moi_nhat) loi.push(`Chiết khấu: ngày áp dụng phải sau phiên bản chiết khấu mới nhất (${ngayChu(bt.chiet_khau_moi_nhat)}).`);
      gia_phi.rebate_groups = ck.gia_tri ?? [];
    }
  }
  if ((ky || gia_phi) && !corp) loi.push('Hợp đồng chưa liên kết corporate_id.');
  if ((ky || gia_phi) && !bt) loi.push('Chưa đọc được cấu hình hiện tại trên Beautiful: không đẩy để tránh ghi sai.');

  // ---------------- Lệnh ghi lên Admin ----------------
  const loi_admin: string[] = [];
  let goiAdmin: GoiAdmin | null = null;
  const nhomDoi = (ks: string[]) => ks.map(lay).some(doi);
  const gt = (k: string) => lay(k).gia_tri;
  if (a) {
    const g: GoiAdmin = {};
    if (nhomDoi(['admin.so_hop_dong', 'admin.thang_hop_dong', 'admin.han_muc'])) {
      const id = gt('admin.so_hop_dong'), th = gt('admin.thang_hop_dong');
      if (lay('admin.so_hop_dong').hanh_dong === 'xung_dot') loi_admin.push('Hợp đồng: số hợp đồng khác admin, không đổi được ở đây.');
      else if (!id || !th) loi_admin.push('Hợp đồng: thiếu số hợp đồng hoặc tháng hợp đồng.');
      else g.hop_dong = { tao: !a.so_hop_dong, id: a.so_hop_dong ?? id, thang: th, han_muc: gt('admin.han_muc'), tep: a.tep ?? [] };
    }
    if (nhomDoi(['admin.han_muc_cong_no', 'admin.no_toi_da'])) {
      const hm = gt('admin.han_muc_cong_no'), nt = gt('admin.no_toi_da');
      if (hm == null || nt == null) loi_admin.push('Công nợ: thiếu hạn mức công nợ hoặc nợ tối đa.');
      else g.cong_no = { tao: !a.cong_no, han_muc: hm, no_toi_da: nt, phat: a.phat ?? { ty: 0, ngay: 0 }, thuong: a.thuong ?? { ty: 0, ngay: 0 } };
    }
    if (nhomDoi(['admin.ky', 'admin.rebate'])) {
      const ma = gt('admin.ky'), rb = gt('admin.rebate');
      if (ma !== 'D30' && ma !== 'D1530') loi_admin.push('Gói đối soát: chưa chọn kỳ (D30 / D1530).');
      else if (!Array.isArray(rb)) loi_admin.push('Gói đối soát: chưa có bậc rebate (bấm Sửa để chọn).');
      else g.goi = { ten: `${a.ten_hien_thi || hd.ten_khach || a.ten || corp} - ${ma}`.slice(0, 120), ma, rebate: rb, thay_goi_rieng: !!a.goi && !a.goi.dung_chung };
    }
    const nx: GoiAdmin['ngay_xuat'] = {};
    if (doi(lay('admin.ngay_ks')) && gt('admin.ngay_ks')) nx.hotel = gt('admin.ngay_ks');
    if (doi(lay('admin.ngay_ve')) && gt('admin.ngay_ve')) nx.flight = gt('admin.ngay_ve');
    if (nx.hotel || nx.flight) g.ngay_xuat = nx;
    if (Object.keys(g).length) goiAdmin = g;
  } else if (muc.some((m) => m.noi === 'Admin' && doi(m)) && corp) loi_admin.push('Chưa đọc được cấu hình hiện tại trên Admin: không ghi để tránh ghi sai.');
  if (goiAdmin && !corp) loi_admin.push('Hợp đồng chưa liên kết corporate_id.');

  const dem = { them_moi: 0, da_khop: 0, cap_nhat: 0, xung_dot: 0, mac_dinh: 0, giu_nguyen: 0, dien_tay: 0 } as Record<HanhDong, number>;
  for (const m of muc) if (m.khoa !== 'bt.hieu_luc_tu') dem[m.hanh_dong]++;
  return { muc, dem, day: { ky, gia_phi, loi, admin: goiAdmin, loi_admin } };
}
