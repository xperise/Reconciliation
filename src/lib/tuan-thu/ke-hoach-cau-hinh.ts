/**
 * Kế hoạch cấu hình Admin và Sheet từ hợp đồng đã chốt (Quy trình A — doanh nghiệp mới).
 * HÀM THUẦN: không gọi mạng, không ghi gì. Trang hợp đồng hiển thị kế hoạch; file Excel tải về để dán vào BẢN SAO sheet kiểm tra.
 *
 * Nguyên tắc không ảnh hưởng cấu hình hiện tại:
 *  - Chỉ "Thêm mới" vào chỗ đang trống. Chỗ đang có giá trị khác → "Xung đột": không bao giờ tự ghi đè, người xử lý.
 *  - Gói đối soát mặc định của admin (GOLD / DIAMOND) dùng chung cho hàng trăm khách (01/12/2026: 830 khách):
 *    rebate riêng phải TẠO GÓI RIÊNG cho khách rồi gán, không sửa gói dùng chung.
 *  - Mục hợp đồng không quy định (VAT, ngày xuất bảng kê, dịch vụ xe…) → "Theo mặc định" khi trống; đang có thì giữ nguyên.
 * Phí trên sheet là giá ĐÃ GỒM VAT (cột chưa VAT = phí / (1 + VAT)); tham số hợp đồng là giá CHƯA VAT → nhân (1 + VAT) khi ghi sheet.
 */
import type { ThamSoHopDong, BacChietKhau } from './types';
import type { CauHinhAdmin } from './corporate-api';
import type { CauHinhSheet, BacSheet } from './sheet-cau-hinh';

export type HanhDong = 'them_moi' | 'da_khop' | 'xung_dot' | 'mac_dinh' | 'giu_nguyen' | 'dien_tay';
export const TEN_HANH_DONG: Record<HanhDong, string> = {
  them_moi: 'Thêm mới', da_khop: 'Đã đúng', xung_dot: 'Xung đột: không ghi đè', mac_dinh: 'Theo mặc định', giu_nguyen: 'Giữ nguyên', dien_tay: 'Cần điền tay',
};
export type MucKeHoach = { noi: 'Admin' | 'Sheet'; nhom: string; truong: string; hien_tai: string; se_dat: string; hanh_dong: HanhDong; ghi_chu?: string };
export type DongSheet = Record<string, string | number | null>;
export type KeHoach = {
  muc: MucKeHoach[];
  /** Dòng mới cho từng tab sheet (chỉ khi tab đó chưa có dòng của khách). Giá trị % là tỷ lệ (0,08 = 8%). */
  dong_sheet: { statement: DongSheet[]; rebate: DongSheet[]; transportation_rebate: DongSheet[]; statement_date: DongSheet[] };
  dem: Record<HanhDong, number>;
};

/** Mặc định của team khi hợp đồng không quy định (theo các dòng đang có trên sheet). */
export const MAC_DINH_SHEET = { vat_trong_nuoc: 0.08, vat_quoc_te: 0, ngay_bang_ke: 1, han_hoa_don: 7, han_thanh_toan: 15, phi_xe: 0, vat_xe: 0.08 };
const MO_TRO_LEN = 999_999_999;

const dong = (x: number | null | undefined) => (x == null || !Number.isFinite(Number(x)) ? '—' : Math.round(Number(x)).toLocaleString('vi-VN') + 'đ');
const pct = (x: number | null | undefined) => (x == null ? '—' : `${(Math.round(Number(x) * 10000) / 100).toLocaleString('vi-VN')}%`);
const phiChu = (x: number | null | undefined) => (x == null ? '—' : x === 0 ? '0' : x < 1 ? pct(x) : dong(x));
const thang = (t: string | null | undefined) => (t ? t.split('-').slice(0, 2).reverse().join('/') : '—');
const moc = (bs: { tu: number; den: number | null; ty: number }[]) => (bs.length ? bs.map((b) => `${dong(b.tu)}–${b.den == null ? 'trở lên' : dong(b.den)}: ${pct(b.ty)}`).join('; ') : 'Không có');
const gan = (a: number | null | undefined, b: number | null | undefined, sai = 1) => a != null && b != null && Math.abs(Number(a) - Number(b)) <= sai;
/** Phí (đồng) sau khi cộng VAT: làm tròn; lệch số chẵn nghìn tối đa 2đ thì về số chẵn (18.519 × 1,08 = 20.000,5 → 20.000). Tỷ lệ (< 1) giữ nguyên. */
export const lamTronPhi = (x: number | null) => { if (x == null || x < 1) return x; const r = Math.round(x), c = Math.round(x / 1000) * 1000; return Math.abs(r - c) <= 2 ? c : r; };
const khoa = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Hai bộ mốc giống nhau: cùng số bậc, cùng tỷ lệ; mốc lệch tối đa 1đ (kiểu ghi 100.000.001); "trở lên" ≈ mốc ≥ 999.000.000. */
export function cungMoc(a: { tu: number; den: number | null; ty: number }[], b: { tu: number; den: number | null; ty: number }[]): boolean {
  const n = (x: { tu: number; den: number | null; ty: number }[]) => x.filter((m) => m.ty > 0).map((m) => ({ ...m, den: m.den == null || m.den >= 999_000_000 ? null : m.den })).sort((p, q) => p.tu - q.tu);
  const p = n(a), q = n(b);
  return p.length === q.length && p.every((m, i) => Math.abs(m.ty - q[i].ty) < 1e-9 && Math.abs(m.tu - q[i].tu) <= 1 && (m.den === null ? q[i].den === null : q[i].den !== null && Math.abs(m.den - q[i].den!) <= 1));
}
const bacHd = (ts: ThamSoHopDong, loai: 'khach_san' | 've_may_bay'): BacChietKhau[] => {
  const b = (ts.bac_chiet_khau?.[loai] ?? []).filter((x) => x.ty > 0);
  if (b.length) return [...b].sort((p, q) => p.tu - q.tu);
  const phang = ts.ty_le_chiet_khau?.[loai] ?? 0;
  return phang > 0 ? [{ tu: 0, den: null, ty: phang }] : [];
};
/** Tỷ lệ áp cho một mức chi tiêu: bậc cao nhất có "từ" ≤ mức (giống tinh.ts). */
const tyTai = (bs: BacChietKhau[], muc: number) => [...bs].filter((b) => muc >= b.tu).pop()?.ty ?? 0;

/** Ghép bậc khách sạn và vé thành các dòng tab rebate (một dòng một khoảng chi tiêu, hai cột tỷ lệ). */
export function dongRebate(ks: BacChietKhau[], ve: BacChietKhau[]): { tu: number; den: number; ks: number; ve: number }[] {
  if (!ks.length && !ve.length) return [{ tu: 0, den: 0, ks: 0, ve: 0 }];   // không chiết khấu: giống cách team ghi (0–0, 0%)
  const diem = [...new Set([0, ...ks.map((b) => b.tu), ...ve.map((b) => b.tu)])].sort((a, b) => a - b);
  return diem.map((tu, i) => ({ tu, den: i < diem.length - 1 ? diem[i + 1] - 1 : MO_TRO_LEN, ks: tyTai(ks, tu), ve: tyTai(ve, tu) }));
}

/** Phí vé quốc tế theo nhóm hành trình của hợp đồng → hai cột sheet (ĐNÁ/Đông Bắc Á; Âu/Úc/Mỹ/Canada). */
function phiQuocTe(ts: ThamSoHopDong): { dna: number | null; au: number | null } {
  const qt = (ts.phi_ve_theo_nhom ?? []).filter((g) => !g.noi_dia);
  const tim = (re: RegExp) => qt.find((g) => re.test(`${g.ten} ${(g.tu_khoa ?? []).join(' ')}`))?.phi ?? null;
  let dna = tim(/đông nam á|đông bắc á|dna|đna|sea|sna|châu á|asia|thai|singapore|nhat|han|trung/i);
  let au = tim(/âu|úc|mỹ|my\b|canada|euro|aus|us\b|châu mỹ|châu âu/i);
  if (qt.length === 1) { dna = dna ?? qt[0].phi; au = au ?? qt[0].phi; }
  const phang = ts.phi_dich_vu?.ve_may_bay ?? null;
  return { dna: dna ?? (qt.length ? null : phang), au: au ?? (qt.length ? null : phang) };
}

export function lapKeHoach(ts: ThamSoHopDong, hd: { ngay_ky?: string | null; hieu_luc_tu?: string | null; ten_khach?: string | null },
  admin: CauHinhAdmin | null, sheet: CauHinhSheet | null): KeHoach {
  const muc: MucKeHoach[] = [];
  const them = (m: MucKeHoach) => muc.push(m);
  /** So một trường có nguồn từ hợp đồng: trống → thêm mới; bằng → đã đúng; khác → xung đột. */
  const so = (noi: 'Admin' | 'Sheet', nhom: string, truong: string, hien: string | null, moi: string | null, bang: boolean, ghi_chu?: string) => {
    if (moi == null || moi === '—') return them({ noi, nhom, truong, hien_tai: hien ?? 'Trống', se_dat: '—', hanh_dong: 'dien_tay', ghi_chu: ghi_chu ?? 'Hợp đồng chưa có tham số này' });
    if (hien == null || hien === '—' || hien === '') return them({ noi, nhom, truong, hien_tai: 'Trống', se_dat: moi, hanh_dong: 'them_moi', ghi_chu });
    them({ noi, nhom, truong, hien_tai: hien, se_dat: bang ? hien : moi, hanh_dong: bang ? 'da_khop' : 'xung_dot', ghi_chu });
  };
  /** Trường hợp đồng không quy định: trống → theo mặc định; đang có → giữ nguyên. */
  const md = (noi: 'Admin' | 'Sheet', nhom: string, truong: string, hien: string | null, macDinh: string, ghi_chu?: string) =>
    them(hien == null || hien === '—' || hien === '' ? { noi, nhom, truong, hien_tai: 'Trống', se_dat: macDinh, hanh_dong: 'mac_dinh', ghi_chu: ghi_chu ?? 'Hợp đồng không quy định: dùng mặc định, cần xác nhận' }
      : { noi, nhom, truong, hien_tai: hien, se_dat: hien, hanh_dong: 'giu_nguyen', ghi_chu: 'Hợp đồng không quy định: giữ giá trị đang có' });

  // ---------------- Admin ----------------
  const a = admin;
  so('Admin', 'Hợp đồng', 'Số hợp đồng (Contract ID)', a?.so_hop_dong ?? null, ts.so_hop_dong || null, khoa(a?.so_hop_dong) === khoa(ts.so_hop_dong));
  const thangHd = (hd.ngay_ky ?? '').slice(0, 7) || hd.hieu_luc_tu || null;
  so('Admin', 'Hợp đồng', 'Ngày hợp đồng (tháng)', a?.hieu_luc_tu ? thang(a.hieu_luc_tu) : null, thangHd ? thang(thangHd) : null, a?.hieu_luc_tu === thangHd,
    hd.ngay_ky ? `Ghi ngày ký ${hd.ngay_ky.split('-').reverse().join('/')}` : 'Chưa có ngày ký: ghi ngày đầu tháng hiệu lực');
  const han = ts.han_muc_thang > 0 ? ts.han_muc_thang : null;
  so('Admin', 'Hợp đồng', 'Hạn mức tháng (Monthly limit)', a?.han_muc_thang != null ? dong(a.han_muc_thang) : null, han != null ? dong(han) : null, gan(a?.han_muc_thang, han));
  so('Admin', 'Công nợ', 'Hạn mức công nợ tháng', a?.cong_no?.han_muc_thang != null ? dong(a.cong_no.han_muc_thang) : null, han != null ? dong(han) : null, gan(a?.cong_no?.han_muc_thang, han));
  md('Admin', 'Công nợ', 'Nợ tối đa (Max debt)', a?.cong_no?.no_toi_da != null ? dong(a.cong_no.no_toi_da) : null, han != null ? dong(han) : '—',
    'Hợp đồng không quy định riêng: đề xuất bằng hạn mức tháng, cần xác nhận');

  // Gói đối soát: gói mặc định dùng chung coi như "chưa cấu hình riêng"
  const kyMa = ts.ky?.kieu === 'thang' ? 'D30' : ts.ky?.kieu === 'hai_dot' && ts.ky.ngay_cat === 15 ? 'D1530' : null;
  const goiChung = !a?.goi || a.goi.dung_chung;
  const goiHien = a?.goi ? `${a.goi.ten ?? ''} (${a.goi.ma ?? '?'})${a.goi.dung_chung ? ', gói mặc định dùng chung' : ', gói riêng'}` : null;
  if (!kyMa) them({ noi: 'Admin', nhom: 'Gói đối soát', truong: 'Kỳ đối soát', hien_tai: goiHien ?? 'Trống', se_dat: '—', hanh_dong: 'dien_tay', ghi_chu: 'Kỳ của hợp đồng không khớp D30 / D1530 có sẵn trên admin' });
  else if (a?.goi?.ma === kyMa) them({ noi: 'Admin', nhom: 'Gói đối soát', truong: 'Kỳ đối soát', hien_tai: goiHien!, se_dat: goiHien!, hanh_dong: 'da_khop' });
  else them({ noi: 'Admin', nhom: 'Gói đối soát', truong: 'Kỳ đối soát', hien_tai: goiHien ?? 'Trống', se_dat: kyMa === 'D30' ? '1 kỳ (D30)' : '2 kỳ (D1530)',
    hanh_dong: goiChung ? 'them_moi' : 'xung_dot', ghi_chu: goiChung ? 'Tạo gói riêng cho khách rồi gán; không sửa gói dùng chung' : 'Khách đã có gói riêng với kỳ khác' });

  const ks = bacHd(ts, 'khach_san'), ve = bacHd(ts, 've_may_bay');
  const rebateAdmin = a?.rebate ?? [];
  if (ks.length && ve.length && !cungMoc(ks, ve)) {
    them({ noi: 'Admin', nhom: 'Gói đối soát', truong: 'Bậc rebate', hien_tai: moc(rebateAdmin), se_dat: '—', hanh_dong: 'dien_tay',
      ghi_chu: 'Admin chỉ có một bộ rebate chung, hợp đồng tách khách sạn và vé: chọn bộ ghi lên admin (sheet vẫn tách riêng)' });
  } else {
    const muon = ks.length ? ks : ve;
    const dung = cungMoc(rebateAdmin, muon);
    them({ noi: 'Admin', nhom: 'Gói đối soát', truong: 'Bậc rebate', hien_tai: a?.goi ? moc(rebateAdmin) + (a.goi.dung_chung ? ' (gói dùng chung)' : '') : 'Trống', se_dat: moc(muon),
      hanh_dong: dung ? 'da_khop' : goiChung ? 'them_moi' : 'xung_dot', ghi_chu: dung ? undefined : goiChung ? 'Ghi vào gói riêng của khách; gói dùng chung giữ nguyên' : 'Gói riêng đang có bậc khác' });
  }
  const nbk = a?.ngay_bang_ke;
  md('Admin', 'Xuất bảng kê', 'Khách sạn tính kỳ theo', nbk?.tu_admin.hotel ? (nbk.hotel === 'checkout' ? 'Ngày trả phòng' : nbk.hotel === 'booking' ? 'Ngày đặt' : 'Ngày nhận phòng') : null, 'Ngày trả phòng');
  md('Admin', 'Xuất bảng kê', 'Vé tính kỳ theo', nbk?.tu_admin.flight ? (nbk.flight === 'departure' ? 'Ngày bay' : 'Ngày đặt') : null, 'Ngày đặt');

  // ---------------- Sheet ----------------
  const p = sheet?.phi ?? null;
  const vatNd = p?.vat_trong_nuoc ?? MAC_DINH_SHEET.vat_trong_nuoc, vatQt = p?.vat_quoc_te ?? MAC_DINH_SHEET.vat_quoc_te;
  md('Sheet', 'statement', 'VAT dịch vụ trong nước', p?.vat_trong_nuoc != null ? pct(p.vat_trong_nuoc) : null, pct(MAC_DINH_SHEET.vat_trong_nuoc));
  md('Sheet', 'statement', 'VAT dịch vụ quốc tế', p?.vat_quoc_te != null ? pct(p.vat_quoc_te) : null, pct(MAC_DINH_SHEET.vat_quoc_te));
  // Khách sạn: tham số hợp đồng chưa VAT → sheet đã gồm VAT
  const ksHd = ts.phi_dich_vu?.khach_san ?? null;
  const ksNd = ksHd == null ? null : lamTronPhi(ksHd * (1 + vatNd)), ksQt = ksHd == null ? null : lamTronPhi(ksHd * (1 + vatQt));
  const soPhi = (truong: string, hien: number | null | undefined, moi: number | null, vat: number) =>
    so('Sheet', 'statement', truong, hien != null ? phiChu(hien) : null, moi != null ? phiChu(moi) : null,
      hien != null && moi != null && (gan(hien, moi, moi < 1 ? 1e-6 : 1) || gan(hien / (1 + vat), moi / (1 + vat), moi < 1 ? 1e-6 : 1)),
      vat > 0 && moi ? `Đã gồm VAT ${pct(vat)} (hợp đồng chưa VAT: ${phiChu(moi / (1 + vat))})` : undefined);
  soPhi('Phí khách sạn trong nước', p?.ks_trong_nuoc, ksNd, vatNd);
  soPhi('Phí khách sạn quốc tế', p?.ks_quoc_te, ksQt, vatQt);
  const nd = (ts.phi_ve_theo_nhom ?? []).find((g) => g.noi_dia)?.phi ?? ts.phi_dich_vu?.ve_may_bay ?? null;
  const veNd = nd == null ? null : lamTronPhi(nd * (1 + vatNd));
  const qt = phiQuocTe(ts);
  soPhi('Phí vé nội địa (một chiều)', p?.ve_noi_dia, veNd, vatNd);
  soPhi('Phí vé ĐNÁ / Đông Bắc Á', p?.ve_dna_dba, qt.dna, vatQt);
  soPhi('Phí vé Âu / Úc / Mỹ / Canada', p?.ve_au_uc_my, qt.au, vatQt);
  md('Sheet', 'statement', 'Phí dịch vụ xe', p?.xe != null ? phiChu(p.xe) : null, '0');

  const r = sheet?.rebate ?? null;
  const muonKs = ks, muonVe = ve;
  const daDungRb = !!r && cungMoc(r.khach_san as BacSheet[], muonKs) && cungMoc(r.ve_may_bay as BacSheet[], muonVe);
  them(r ? { noi: 'Sheet', nhom: 'rebate', truong: 'Chiết khấu theo mức chi tiêu', hien_tai: `Khách sạn: ${moc(r.khach_san)}. Vé: ${moc(r.ve_may_bay)}`,
      se_dat: `Khách sạn: ${moc(muonKs)}. Vé: ${moc(muonVe)}`, hanh_dong: daDungRb ? 'da_khop' : 'xung_dot', ghi_chu: daDungRb ? undefined : 'Sheet đã có bậc khác: không ghi đè' }
    : { noi: 'Sheet', nhom: 'rebate', truong: 'Chiết khấu theo mức chi tiêu', hien_tai: 'Trống', se_dat: `Khách sạn: ${moc(muonKs)}. Vé: ${moc(muonVe)}`, hanh_dong: 'them_moi' });
  md('Sheet', 'rebate', 'VAT chiết khấu trong nước / quốc tế', r ? `${pct(r.vat_trong_nuoc)} / ${pct(r.vat_quoc_te)}` : null, `${pct(MAC_DINH_SHEET.vat_trong_nuoc)} / ${pct(MAC_DINH_SHEET.vat_quoc_te)}`);
  md('Sheet', 'transportation_rebate', 'Chiết khấu dịch vụ xe', sheet?.rebate_xe ? moc(sheet.rebate_xe.bac) : null, 'Không có (0–0, 0%)');
  const l = sheet?.lich ?? null;
  md('Sheet', 'statement_date', 'Ngày xuất bảng kê', l?.ngay_bang_ke != null ? `Ngày ${l.ngay_bang_ke}` : null, `Ngày ${MAC_DINH_SHEET.ngay_bang_ke}`,
    ts.ky?.kieu === 'hai_dot' ? 'Hợp đồng 2 đợt: kiểm tra lại ngày xuất' : undefined);
  md('Sheet', 'statement_date', 'Thời hạn hoá đơn / thanh toán', l ? `${l.han_hoa_don ?? '?'} / ${l.han_thanh_toan ?? '?'} ngày` : null, `${MAC_DINH_SHEET.han_hoa_don} / ${MAC_DINH_SHEET.han_thanh_toan} ngày`);

  // ---------------- Dòng mới cho sheet (chỉ tab chưa có dòng của khách) ----------------
  const thangDong = hd.hieu_luc_tu || thangHd || new Date().toISOString().slice(0, 7);
  const ten = admin?.ten_hien_thi || hd.ten_khach || '';
  const dongMoi: KeHoach['dong_sheet'] = { statement: [], rebate: [], transportation_rebate: [], statement_date: [] };
  if (!p) dongMoi.statement.push({
    month: thangDong, corporate_name: ten, domestic_vat: MAC_DINH_SHEET.vat_trong_nuoc, international_vat: MAC_DINH_SHEET.vat_quoc_te,
    domestic_hotel_service_fee_vat: MAC_DINH_SHEET.vat_trong_nuoc, international_hotel_service_fee_vat: MAC_DINH_SHEET.vat_quoc_te,
    domestic_hotel_service_fee: ksNd, international_hotel_service_fee: ksQt,
    domestic_flight_service_fee_vat: MAC_DINH_SHEET.vat_trong_nuoc, international_flight_service_fee_vat: MAC_DINH_SHEET.vat_quoc_te,
    domestic_flight_service_fee: veNd, international_flight_SEA_SNA_service_fee: qt.dna, international_flight_EURO_AUS_US_CA_service_fee: qt.au,
    transportation_service_fee: MAC_DINH_SHEET.phi_xe, transportation_service_fee_vat: MAC_DINH_SHEET.vat_xe, transportation_vat: MAC_DINH_SHEET.vat_xe,
  });
  if (!r) for (const d of dongRebate(muonKs, muonVe)) dongMoi.rebate.push({ month: thangDong, corporate_name: ten, spending_from: d.tu, spending_to: d.den, hotel_rebate: d.ks, flight_rebate: d.ve,
    domestic_vat_rebate: MAC_DINH_SHEET.vat_trong_nuoc, international_vat_rebate: MAC_DINH_SHEET.vat_quoc_te });
  if (!sheet?.rebate_xe) dongMoi.transportation_rebate.push({ month: thangDong, corporate_name: ten, spending_from: 0, spending_to: 0, transportation_vat_rebate: MAC_DINH_SHEET.vat_xe, transportation_rabate: 0 });
  if (!l) dongMoi.statement_date.push({ month: thangDong, corporate_name: ten, statement_date: MAC_DINH_SHEET.ngay_bang_ke, invoice_duration: MAC_DINH_SHEET.han_hoa_don, due_duration: MAC_DINH_SHEET.han_thanh_toan });

  const dem = { them_moi: 0, da_khop: 0, xung_dot: 0, mac_dinh: 0, giu_nguyen: 0, dien_tay: 0 } as Record<HanhDong, number>;
  for (const m of muc) dem[m.hanh_dong]++;
  return { muc, dong_sheet: dongMoi, dem };
}
