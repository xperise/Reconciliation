'use client';
import { useState } from 'react';
import { chapNhanDeXuatThamSo, suaThamSoDong } from '../actions';
import type { CauHinhAdmin } from '@/lib/tuan-thu/corporate-api';
import type { CauHinhSheet } from '@/lib/tuan-thu/sheet-cau-hinh';

type Nhat = { luc: string; duong_dan: string; gia_tri_cu: any; gia_tri_moi: any; nguon: string; ly_do: string | null; nguoi_email: string | null };
const NGUON: Record<string, string> = { agent: 'Agent đề xuất', nguoi_sua: 'Người sửa', chap_nhan_agent: 'Chấp nhận đề xuất' };
const NHAN: Record<string, string> = {
  ma_khach: 'Mã khách', so_hop_dong: 'Số hợp đồng', ngay_ky: 'Ngày ký', ten_khach: 'Tên khách', ky: 'Kỳ bảng kê', ty_le_chiet_khau: 'Tỷ lệ chiết khấu (phẳng)', bac_chiet_khau: 'Chiết khấu theo mốc', phi_dich_vu: 'Phí dịch vụ',
  phi_ve_theo_nhom: 'Phí vé theo hành trình', tai_khoan: 'Tài khoản nhận tiền', ben_ban: 'Bên bán', ben_mua: 'Bên mua',
  han_muc_thang: 'Hạn mức tháng', dinh_muc_phong: 'Định mức tiền phòng', dia_ban_nhom_1_2: 'Địa bàn nhóm I–II', tom_tat_dieu_khoan: 'Tóm tắt điều khoản',
};

const dong = (x: any) => (x == null ? '' : Number(x).toLocaleString('vi-VN'));
const pctText = (x: any) => `${(Number(x ?? 0) * 100).toLocaleString('vi-VN')}%`;
const mocText = (bs: any[]) => bs.map((b: any) => `${dong(b.tu)}–${b.den == null ? 'trở lên' : dong(b.den)} đ: ${pctText(b.ty)}`).join(' · ');

/** Hiển thị một mục tham số bằng chữ, không hiện JSON. */
function hienThi(k: string, v: any): string | string[] {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return dong(v) + (k === 'han_muc_thang' ? ' đ' : '');
  if (typeof v === 'string') return v;
  if (k === 'ky') return v.kieu === 'hai_dot' ? `2 đợt, cắt ngày ${v.ngay_cat ?? '?'}` : '1 kỳ/tháng';
  if (k === 'ty_le_chiet_khau') return `Khách sạn ${pctText(v.khach_san)} · Vé ${pctText(v.ve_may_bay)}`;
  if (k === 'phi_dich_vu') return `Khách sạn ${dong(v.khach_san)}đ · Vé ${dong(v.ve_may_bay)}đ`;
  if (k === 'bac_chiet_khau') return [
    ...(v.khach_san?.length ? [`Khách sạn: ${mocText(v.khach_san)}`] : []),
    ...(v.ve_may_bay?.length ? [`Vé: ${mocText(v.ve_may_bay)}`] : []),
  ];
  if (k === 'phi_ve_theo_nhom' && Array.isArray(v)) return v.map((x: any) => `${x.ten}: ${dong(x.phi)}đ/vé`);
  if (k === 'ben_ban' || k === 'ben_mua') return [v.ten, v.mst && `MST ${v.mst}`, v.dia_chi, v.dien_thoai && `ĐT ${v.dien_thoai}`].filter(Boolean) as string[];
  if (k === 'tai_khoan') return `${v.so ?? ''}${v.ngan_hang ? ` — ${v.ngan_hang}` : ''}`;
  if (k === 'dinh_muc_phong' && Array.isArray(v)) return v.map((g: any) => `${g.nhom}: ${(g.tu_khoa ?? []).join(', ')} — ${g.muc ? `I–II ${dong(g.muc[0])}đ · III ${dong(g.muc[1])}đ` : 'không kiểm'}`);
  if (k === 'dia_ban_nhom_1_2' && Array.isArray(v)) return v.join(', ');
  if (k === 'ten_trang_thai' && typeof v === 'object') return Object.entries(v).map(([a, b]) => `${a} = ${b}`);
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? Object.values(x).join(' · ') : String(x)));
  if (typeof v === 'object') return Object.entries(v).map(([a, b]) => `${a}: ${b}`);
  return String(v);
}

function HienGt({ k, v }: { k: string; v: any }) {
  const r = hienThi(k, v);
  if (Array.isArray(r)) return <div className="flex flex-col gap-0.5">{r.map((x, i) => <div key={i}>{x}</div>)}</div>;
  return <span>{r}</span>;
}


// ---------------------------------------------------------------------
// Cột "Thông tin từ Admin": cấu hình hiện tại trên admin, kèm nhãn Khớp / Lệch ở các mục so được.
// Admin không có mục nào thì ghi rõ "Admin không có".
// ---------------------------------------------------------------------
type AdminProp = { ok: true; du_lieu: CauHinhAdmin } | { ok: false; loi: string } | null;
type SoAdmin = { gt: string | string[]; kq: 'khop' | 'lech' | 'khong_co' | 'tham_khao' };
const KHONG_CO: SoAdmin = { gt: 'Admin không có', kq: 'khong_co' };
const TEN_NGAY_BK: Record<string, string> = { booking: 'ngày đặt', checkin: 'ngày nhận phòng', checkout: 'ngày trả phòng', departure: 'ngày bay' };
const TEN_DICH_VU_ADMIN: Record<string, string> = {
  PROPERTY_BOOKING: 'Khách sạn', FLIGHT_BOOKING: 'Vé máy bay', BE_BOOKING: 'Be', CAR_RENTAL_BOOKING: 'Thuê xe',
  XPAY: 'XPAY', EXPENSE: 'Chi phí (Expense)', XCARD: 'XCARD',
};
const khoaChu = (x: any) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]/g, '');
const kyChu = (k: any) => (!k ? '—' : k.kieu === 'hai_dot' ? `2 đợt, cắt ngày ${k.ngay_cat}` : '1 kỳ/tháng');
/** Hai bộ mốc giống nhau: cùng số mốc, cùng tỷ lệ, mốc từ/đến lệch không quá 1đ (admin hay ghi 100.000.001). */
function mocGiong(a: { tu: number; den: number | null; ty: number }[], b: { tu: number; den: number | null; ty: number }[]) {
  if (a.length !== b.length) return false;
  const gan = (x: number | null, y: number | null) => (x === null || y === null ? x === y : Math.abs(x - y) <= 1);
  return a.every((m, i) => Math.abs(m.ty - b[i].ty) < 1e-9 && gan(m.tu, b[i].tu) && gan(m.den, b[i].den));
}
function soVoiAdmin(k: string, dang: any, a: CauHinhAdmin): SoAdmin {
  switch (k) {
    case 'so_hop_dong':
      if (!a.so_hop_dong) return KHONG_CO;
      return { gt: a.so_hop_dong, kq: khoaChu(a.so_hop_dong) === khoaChu(dang) ? 'khop' : 'lech' };
    case 'ten_khach': case 'ma_khach':
      return a.ten_hien_thi ? { gt: `Admin không có ${k === 'ma_khach' ? 'mã khách' : 'mục này'}; tên hiển thị: ${a.ten_hien_thi}`, kq: 'tham_khao' } : KHONG_CO;
    case 'ben_mua': {
      const gt = [a.ten, a.mst && `MST ${a.mst}`, a.dia_chi, a.so_dien_thoai && `ĐT ${a.so_dien_thoai}`].filter(Boolean) as string[];
      if (!gt.length) return KHONG_CO;
      const mstHd = khoaChu(dang?.mst), mstAd = khoaChu(a.mst);
      return { gt, kq: mstHd && mstAd ? (mstHd === mstAd ? 'khop' : 'lech') : 'tham_khao' };
    }
    case 'han_muc_thang': {
      const gt = [a.han_muc_thang != null ? `Hợp đồng: ${dong(a.han_muc_thang)} đ` : 'Hợp đồng: Admin không có',
        ...(a.cong_no ? [`Công nợ: hạn mức tháng ${a.cong_no.han_muc_thang != null ? dong(a.cong_no.han_muc_thang) + ' đ' : '—'}, nợ tối đa ${a.cong_no.no_toi_da != null ? dong(a.cong_no.no_toi_da) + ' đ' : '—'}`] : [])];
      if (a.han_muc_thang == null) return { gt, kq: 'khong_co' };
      return { gt, kq: dang != null && Number(dang) === a.han_muc_thang ? 'khop' : 'lech' };
    }
    case 'ky':
      if (!a.ky) return a.goi ? { gt: `Gói ${a.goi.ten ?? ''} (${a.goi.ma ?? '?'}) — chưa rõ kỳ`, kq: 'tham_khao' } : KHONG_CO;
      return { gt: `${kyChu(a.ky)} — gói ${a.goi?.ten ?? ''} (${a.goi?.ma ?? ''})`,
        kq: dang?.kieu === a.ky.kieu && (a.ky.kieu !== 'hai_dot' || Number(dang?.ngay_cat) === (a.ky as any).ngay_cat) ? 'khop' : 'lech' };
    case 'bac_chiet_khau': {
      if (!a.rebate.length) return { gt: 'Admin không có bậc rebate', kq: dang && Object.values(dang).some((x: any) => x?.length) ? 'lech' : 'khong_co' };
      const gt = [`Rebate theo tổng chi tiêu tháng (mọi dịch vụ): ${mocText(a.rebate)}`];
      const ds = ['khach_san', 've_may_bay'].map((l) => dang?.[l]).filter((x: any) => Array.isArray(x) && x.length) as any[][];
      if (!ds.length) return { gt: [...gt, 'Hợp đồng chưa có mốc chiết khấu nào'], kq: 'lech' };
      return { gt, kq: ds.every((x) => mocGiong(x, a.rebate)) ? 'khop' : 'lech' };
    }
    case 'ty_le_chiet_khau':
      return { gt: a.rebate.length ? 'Admin không có tỷ lệ phẳng theo dịch vụ; admin dùng bậc rebate (xem dòng Chiết khấu theo mốc)' : 'Admin không có', kq: 'khong_co' };
    default:
      return KHONG_CO;   // phí dịch vụ, phí vé theo hành trình, tài khoản, bên bán, ngày ký, định mức phòng…
  }
}
/** Các mục chỉ có trên admin (hợp đồng không có tham số tương ứng): hiện thêm cuối bảng để team đối chiếu. */
function chiCoTrenAdmin(a: CauHinhAdmin): { nhan: string; gt: string | string[] }[] {
  return [
    { nhan: 'Hiệu lực hợp đồng', gt: a.hieu_luc_tu ? `Từ tháng ${a.hieu_luc_tu.split('-').reverse().join('/')}` : 'Admin không có' },
    { nhan: 'Ngày xuất bảng kê', gt: a.ngay_bang_ke ? [
      `Khách sạn: theo ${TEN_NGAY_BK[a.ngay_bang_ke.hotel]}${a.ngay_bang_ke.tu_admin.hotel ? '' : ' (admin chưa cấu hình, dùng mặc định)'}`,
      `Vé máy bay: theo ${TEN_NGAY_BK[a.ngay_bang_ke.flight]}${a.ngay_bang_ke.tu_admin.flight ? '' : ' (admin chưa cấu hình, dùng mặc định)'}`] : 'Admin không có' },
    { nhan: 'Dịch vụ được dùng', gt: a.dich_vu?.length ? a.dich_vu.map((x) => TEN_DICH_VU_ADMIN[x] ?? x).join(', ') : 'Admin không có' },
    { nhan: 'Thưởng / phạt thanh toán', gt: [
      a.thuong ? `Thưởng ${pctText(a.thuong.ty)} nếu trả trong ${a.thuong.ngay ?? '?'} ngày` : 'Thưởng: Admin không có',
      a.phat ? `Phạt ${pctText(a.phat.ty)} nếu trả chậm quá ${a.phat.ngay ?? '?'} ngày` : 'Phạt: Admin không có'] },
    { nhan: 'File hợp đồng trên admin', gt: a.tep.length ? a.tep.map((t) => t.ten) : 'Admin không có' },
  ];
}

// ---------------------------------------------------------------------
// Cột "Sheet cấu hình": phí dịch vụ, chiết khấu theo mức chi tiêu, VAT, lịch bảng kê team đang cấu hình ở Google Sheet.
// ---------------------------------------------------------------------
type SheetProp = { ok: true; du_lieu: CauHinhSheet } | { ok: false; loi: string } | null;
const SHEET_KHONG_CO: SoAdmin = { gt: 'Sheet không có', kq: 'khong_co' };
const tienHayPct = (x: number | null) => (x == null ? '—' : x <= 1 ? pctText(x) : `${dong(x)}đ`);
/** Phí: 0 ghi "0" (không phải 0%); ≤ 1 là % giá trị; lớn hơn là đồng. */
const phiChu = (x: number | null) => (x == null ? '—' : x === 0 ? '0' : tienHayPct(x));
const thangChu = (t: string | null | undefined) => (t ? ` (tháng ${t.split('-').reverse().join('/')})` : '');
function gopKq(ds: SoAdmin['kq'][]): SoAdmin['kq'] {
  if (ds.includes('lech')) return 'lech';
  if (ds.length && ds.every((x) => x === 'khop')) return 'khop';
  return ds.includes('khop') || ds.includes('tham_khao') ? 'tham_khao' : 'khong_co';
}
function soVoiSheet(k: string, dang: any, sh: CauHinhSheet): SoAdmin {
  const p = sh.phi, r = sh.rebate;
  switch (k) {
    case 'phi_dich_vu': {
      if (!p) return SHEET_KHONG_CO;
      const gt = [`Khách sạn: nội địa ${phiChu(p.ks_trong_nuoc)}, quốc tế ${phiChu(p.ks_quoc_te)}`,
        `Vé nội địa: ${p.ve_noi_dia != null ? dong(p.ve_noi_dia) + 'đ/vé (đã gồm VAT)' : '—'}${thangChu(p.thang)}`];
      // Phí trên sheet là giá đã gồm VAT; tham số hợp đồng là giá chưa VAT → khớp nếu bằng một trong hai cách tính
      const vatVe = p.vat_phi_ve_trong_nuoc ?? 0.08;
      const khopPhi = (hd: number, sh: number, vat: number) => Math.abs(hd - sh) <= 1 || Math.abs(hd * (1 + vat) - sh) <= 1;
      const kqVe: SoAdmin['kq'] = p.ve_noi_dia == null ? 'khong_co' : khopPhi(Number(dang?.ve_may_bay ?? 0), p.ve_noi_dia, vatVe) ? 'khop' : 'lech';
      // Khách sạn: hợp đồng tính đ/dòng, sheet thường tính % giá trị → chỉ so được khi một bên bằng 0
      const ksHd = Number(dang?.khach_san ?? 0), ksSh = p.ks_trong_nuoc;
      const kqKs: SoAdmin['kq'] = ksSh == null ? 'khong_co' : (ksHd === 0 && ksSh === 0) ? 'khop' : (ksHd === 0) !== (ksSh === 0) ? 'lech'
        : ksSh > 1 ? (ksHd === ksSh ? 'khop' : 'lech') : 'tham_khao';
      if (kqKs === 'tham_khao') gt.push('Khách sạn: hợp đồng tính đ/dòng, sheet tính % giá trị — đối chiếu tay');
      return { gt, kq: gopKq([kqVe, kqKs]) };
    }
    case 'phi_ve_theo_nhom': {
      if (!p) return SHEET_KHONG_CO;
      const gt = [`Nội địa: ${p.ve_noi_dia != null ? dong(p.ve_noi_dia) + 'đ' : '—'}`, `ĐNÁ / Đông Bắc Á: ${p.ve_dna_dba != null ? dong(p.ve_dna_dba) + 'đ' : '—'}`,
        `Âu / Úc / Mỹ / Canada: ${p.ve_au_uc_my != null ? dong(p.ve_au_uc_my) + 'đ' : '—'}${thangChu(p.thang)}`];
      const nhom: any[] = Array.isArray(dang) ? dang : [];
      const nd = nhom.find((x) => x.noi_dia), qt = nhom.filter((x) => !x.noi_dia).map((x) => Number(x.phi));
      const qtSheet = [p.ve_dna_dba, p.ve_au_uc_my].filter((x): x is number => x != null && x > 0);
      const vatNd = p.vat_phi_ve_trong_nuoc ?? 0.08;
      const khop = (!nd || p.ve_noi_dia == null || Math.abs(Number(nd.phi) - p.ve_noi_dia) <= 1 || Math.abs(Number(nd.phi) * (1 + vatNd) - p.ve_noi_dia) <= 1)
        && qt.every((x) => qtSheet.includes(x)) && qtSheet.every((x) => qt.includes(x));
      return { gt, kq: khop ? 'khop' : 'lech' };
    }
    case 'bac_chiet_khau': {
      if (!r) return SHEET_KHONG_CO;
      const gt = [`Khách sạn: ${r.khach_san.length ? mocText(r.khach_san) : 'không có'}`, `Vé: ${r.ve_may_bay.length ? mocText(r.ve_may_bay) : 'không có'}${thangChu(r.thang)}`];
      const hd = (l: string) => (Array.isArray(dang?.[l]) ? dang[l].filter((b: any) => Number(b.ty) > 0) : []);
      return { gt, kq: mocGiong(hd('khach_san'), r.khach_san) && mocGiong(hd('ve_may_bay'), r.ve_may_bay) ? 'khop' : 'lech' };
    }
    case 'ty_le_chiet_khau': {
      if (!r) return SHEET_KHONG_CO;
      if (r.khach_san.length || r.ve_may_bay.length) return { gt: 'Sheet cấu hình chiết khấu theo mốc (xem dòng Chiết khấu theo mốc)', kq: 'tham_khao' };
      const phang = Number(dang?.khach_san ?? 0) === 0 && Number(dang?.ve_may_bay ?? 0) === 0;
      return { gt: 'Sheet: không có chiết khấu khách sạn / vé', kq: phang ? 'khop' : 'lech' };
    }
    case 'ky':
      return sh.lich ? { gt: `Xuất bảng kê ngày ${sh.lich.ngay_bang_ke ?? '?'} hằng tháng${thangChu(sh.lich.thang)}`, kq: 'tham_khao' } : SHEET_KHONG_CO;
    default:
      return SHEET_KHONG_CO;
  }
}
function chiCoTrenSheet(sh: CauHinhSheet): { nhan: string; gt: string | string[] }[] {
  const p = sh.phi, r = sh.rebate, x = sh.rebate_xe, l = sh.lich;
  return [
    { nhan: 'VAT dịch vụ', gt: p ? `Trong nước ${tienHayPct(p.vat_trong_nuoc)} · Quốc tế ${tienHayPct(p.vat_quoc_te)}` : 'Sheet không có' },
    { nhan: 'VAT phí dịch vụ', gt: p ? [`Khách sạn: trong nước ${tienHayPct(p.vat_phi_ks_trong_nuoc)} · quốc tế ${tienHayPct(p.vat_phi_ks_quoc_te)}`, `Vé: trong nước ${tienHayPct(p.vat_phi_ve_trong_nuoc)} · quốc tế ${tienHayPct(p.vat_phi_ve_quoc_te)}`] : 'Sheet không có' },
    { nhan: 'VAT chiết khấu', gt: r ? `Trong nước ${tienHayPct(r.vat_trong_nuoc)} · Quốc tế ${tienHayPct(r.vat_quoc_te)}` : 'Sheet không có' },
    { nhan: 'Dịch vụ xe', gt: [
      p ? `Phí dịch vụ ${phiChu(p.xe)} (VAT phí ${tienHayPct(p.vat_phi_xe)}, VAT dịch vụ ${tienHayPct(p.vat_xe)})` : 'Phí: sheet không có',
      x ? `Chiết khấu: ${x.bac.length ? mocText(x.bac) : 'không có'} (VAT ${tienHayPct(x.vat)})${thangChu(x.thang)}` : 'Chiết khấu: sheet không có'] },
    { nhan: 'Lịch bảng kê & thanh toán', gt: l ? `Xuất bảng kê ngày ${l.ngay_bang_ke ?? '?'} · thời hạn hoá đơn ${l.han_hoa_don ?? '?'} ngày · thời hạn thanh toán ${l.han_thanh_toan ?? '?'} ngày` : 'Sheet không có' },
  ];
}

function OAdmin({ s, ten = 'admin' }: { s: SoAdmin; ten?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className={s.kq === 'khong_co' ? 'text-[var(--ink-3)]' : ''}><HienGt k="" v={s.gt} /></div>
      {s.kq === 'khop' && <span className="pill pill-stable self-start">Khớp {ten}</span>}
      {s.kq === 'lech' && <span className="pill pill-critical self-start">Lệch {ten}</span>}
    </div>
  );
}

type Mot = { tu: string; den: string; ty: string };
type Nhom = { ten: string; noi_dia: boolean; tu_khoa: string; phi: string };
const soTu = (x: string) => Number(String(x ?? '').replace(/[^\d.]/g, ''));

/** Bộ nhập mốc chiết khấu cho từng loại dịch vụ: từ, đến (trống = trở lên), tỷ lệ %. */
function BacSua({ dau, onDoi }: { dau: Record<string, any[]>; onDoi: (v: Record<string, any[]>) => void }) {
  const kieu = (loai: string, ten: string, ds0: any[]) => {
    const init: Mot[] = (ds0 ?? []).map((b: any) => ({ tu: String(b.tu), den: b.den == null ? '' : String(b.den), ty: String(+(b.ty * 100).toFixed(4)) }));
    return { loai, ten, init };
  };
  const cac = [kieu('khach_san', 'Khách sạn', dau?.khach_san ?? []), kieu('ve_may_bay', 'Vé máy bay', dau?.ve_may_bay ?? [])];
  const [rows, setRows] = useState<Record<string, Mot[]>>(Object.fromEntries(cac.map((c) => [c.loai, c.init])));
  const cap = (next: Record<string, Mot[]>) => {
    setRows(next);
    const out: Record<string, any[]> = {};
    for (const [loai, ds] of Object.entries(next)) if (ds.length) out[loai] = ds.map((r) => ({ tu: soTu(r.tu), den: r.den.trim() === '' ? null : soTu(r.den), ty: soTu(r.ty) / 100 })).sort((a, b) => a.tu - b.tu);
    onDoi(out);
  };
  return (
    <div className="flex flex-col gap-3">
      {cac.map((c) => (
        <div key={c.loai} className="flex flex-col gap-2 text-[12px]">
          <b>{c.ten} — mốc theo tổng giá trị tháng</b>
          {(rows[c.loai] ?? []).map((r, i) => (
            <div key={i} className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr 1fr auto' }}>
              <input className="field" placeholder="Từ (đ)" value={r.tu} onChange={(e) => cap({ ...rows, [c.loai]: rows[c.loai].map((x, j) => j === i ? { ...x, tu: e.target.value } : x) })} />
              <input className="field" placeholder="Đến (trống = trở lên)" value={r.den} onChange={(e) => cap({ ...rows, [c.loai]: rows[c.loai].map((x, j) => j === i ? { ...x, den: e.target.value } : x) })} />
              <input className="field" placeholder="Tỷ lệ %" value={r.ty} onChange={(e) => cap({ ...rows, [c.loai]: rows[c.loai].map((x, j) => j === i ? { ...x, ty: e.target.value } : x) })} />
              <button type="button" className="btn btn-sm" onClick={() => cap({ ...rows, [c.loai]: rows[c.loai].filter((_, j) => j !== i) })}>Xoá</button>
            </div>))}
          <div><button type="button" className="btn btn-sm" onClick={() => cap({ ...rows, [c.loai]: [...(rows[c.loai] ?? []), { tu: '', den: '', ty: '' }] })}>+ Thêm mốc</button></div>
        </div>))}
    </div>
  );
}

/** Bộ nhập phí vé theo nhóm hành trình: tên nhóm, nội địa, địa danh nhận diện (cách nhau dấu phẩy), phí đ/vé/lượt. */
function PhiSua({ dau, onDoi }: { dau: any[]; onDoi: (v: any[]) => void }) {
  const [rows, setRows] = useState<Nhom[]>((dau ?? []).map((x: any) => ({ ten: x.ten ?? '', noi_dia: !!x.noi_dia, tu_khoa: (x.tu_khoa ?? []).join(', '), phi: String(x.phi ?? '') })));
  const cap = (next: Nhom[]) => {
    setRows(next);
    onDoi(next.filter((r) => r.ten.trim()).map((r) => ({ ten: r.ten.trim(), ...(r.noi_dia ? { noi_dia: true } : {}), ...(!r.noi_dia && r.tu_khoa.trim() ? { tu_khoa: r.tu_khoa.split(',').map((t) => t.trim()).filter(Boolean) } : {}), phi: soTu(r.phi) })));
  };
  return (
    <div className="flex flex-col gap-2 text-[12px]">
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2" style={{ gridTemplateColumns: '1.2fr auto 1.6fr 0.8fr auto' }}>
          <input className="field" placeholder="Tên nhóm" value={r.ten} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, ten: e.target.value } : x))} />
          <label className="flex items-center gap-1"><input type="checkbox" checked={r.noi_dia} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, noi_dia: e.target.checked } : x))} /> Nội địa</label>
          <input className="field" placeholder="Địa danh nhận diện, cách nhau dấu phẩy" disabled={r.noi_dia} value={r.tu_khoa} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, tu_khoa: e.target.value } : x))} />
          <input className="field" placeholder="Phí đ/vé/lượt" value={r.phi} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, phi: e.target.value } : x))} />
          <button type="button" className="btn btn-sm" onClick={() => cap(rows.filter((_, j) => j !== i))}>Xoá</button>
        </div>))}
      <div><button type="button" className="btn btn-sm" onClick={() => cap([...rows, { ten: '', noi_dia: false, tu_khoa: '', phi: '' }])}>+ Thêm nhóm</button></div>
      <div className="text-[var(--ink-3)]">Nhóm quốc tế còn lại không cần địa danh: để trống, đặt là nhóm mặc định.</div>
    </div>
  );
}

const TEXT = (k: string) => k === 'tom_tat_dieu_khoan';
type Gia = any;

/** Bộ nhập có cấu trúc cho từng mục tham số. Trả về giá trị đúng kiểu để lưu, không hiện JSON cho người dùng. */
function SuaMuc({ k, dau, onDoi }: { k: string; dau: Gia; onDoi: (v: Gia) => void }) {
  const [v, setV] = useState<any>(dau);
  const cap = (x: any) => { setV(x); onDoi(x); };
  const num = (x: any) => Number(String(x ?? '').replace(/[^\d.-]/g, ''));
  const input = (val: any, on: (t: string) => void, ph = '') => <input className="field" value={val ?? ''} placeholder={ph} onChange={(e) => on(e.target.value)} />;

  if (k === 'ky') {
    const hai = v?.kieu === 'hai_dot';
    return <div className="flex flex-col gap-2 text-[12px]">
      <label><input type="radio" checked={!hai} onChange={() => cap({ kieu: 'thang' })} /> 1 kỳ/tháng</label>
      <label><input type="radio" checked={hai} onChange={() => cap({ kieu: 'hai_dot', ngay_cat: v?.ngay_cat ?? 15 })} /> 2 đợt</label>
      {hai && <label className="flex items-center gap-2">Ngày cuối đợt 1 <input className="field w-24" value={v?.ngay_cat ?? ''} onChange={(e) => cap({ kieu: 'hai_dot', ngay_cat: num(e.target.value) })} /></label>}
    </div>;
  }
  if (k === 'ty_le_chiet_khau' || k === 'phi_dich_vu') {
    const don = k === 'ty_le_chiet_khau' ? '%' : 'đ';
    const giai = (x: any) => (k === 'ty_le_chiet_khau' ? (x ?? 0) * 100 : x ?? 0);
    return <div className="grid gap-3 md:grid-cols-2 text-[12px]">
      <label className="flex flex-col gap-1">Khách sạn ({don}) <input className="field" value={giai(v?.khach_san)} onChange={(e) => { const x = num(e.target.value); cap({ ...v, khach_san: k === 'ty_le_chiet_khau' ? x / 100 : x }); }} /></label>
      <label className="flex flex-col gap-1">Vé máy bay ({don}) <input className="field" value={giai(v?.ve_may_bay)} onChange={(e) => { const x = num(e.target.value); cap({ ...v, ve_may_bay: k === 'ty_le_chiet_khau' ? x / 100 : x }); }} /></label>
    </div>;
  }
  if (k === 'tai_khoan') return <div className="grid gap-3 md:grid-cols-2 text-[12px]">
    <label className="flex flex-col gap-1">Số tài khoản {input(v?.so, (t) => cap({ ...v, so: t }))}</label>
    <label className="flex flex-col gap-1">Ngân hàng, chi nhánh {input(v?.ngan_hang, (t) => cap({ ...v, ngan_hang: t }))}</label></div>;
  if (k === 'ben_ban' || k === 'ben_mua') return <div className="grid gap-3 md:grid-cols-2 text-[12px]">
    {(['ten', 'mst', 'dia_chi', 'dien_thoai'] as const).map((f) => <label key={f} className="flex flex-col gap-1">{({ ten: 'Tên', mst: 'Mã số thuế', dia_chi: 'Địa chỉ', dien_thoai: 'Điện thoại' } as any)[f]} {input(v?.[f], (t) => cap({ ...v, [f]: t }))}</label>)}</div>;
  if (k === 'han_muc_thang') return <label className="flex flex-col gap-1 text-[12px] max-w-xs">Hạn mức/tháng (đ) <input className="field" value={v ?? ''} onChange={(e) => cap(num(e.target.value))} /></label>;
  if (k === 'dia_ban_nhom_1_2') return <label className="flex flex-col gap-1 text-[12px]">Từ khoá địa danh nhóm I–II, cách nhau dấu phẩy
    <input className="field" value={(v ?? []).join(', ')} onChange={(e) => cap(e.target.value.split(',').map((x: string) => x.trim()).filter(Boolean))} /></label>;
  if (k === 'dinh_muc_phong') {
    const rows: any[] = Array.isArray(v) ? v : [];
    const set = (r: any[]) => cap(r);
    return <div className="flex flex-col gap-2 text-[12px]">
      {rows.map((g, i) => <div key={i} className="grid gap-2" style={{ gridTemplateColumns: '1fr 1.4fr 1fr 1fr auto' }}>
        {input(g.nhom, (t) => set(rows.map((x, j) => j === i ? { ...x, nhom: t } : x)), 'Nhóm')}
        {input((g.tu_khoa ?? []).join(', '), (t) => set(rows.map((x, j) => j === i ? { ...x, tu_khoa: t.split(',').map((y) => y.trim()).filter(Boolean) } : x)), 'Từ khoá chức danh')}
        {input(g.muc ? g.muc[0] : '', (t) => set(rows.map((x, j) => j === i ? { ...x, muc: [num(t), x.muc?.[1] ?? 0] } : x)), 'Nhóm I–II (đ/đêm)')}
        {input(g.muc ? g.muc[1] : '', (t) => set(rows.map((x, j) => j === i ? { ...x, muc: [x.muc?.[0] ?? 0, num(t)] } : x)), 'Nhóm III (đ/đêm)')}
        <button type="button" className="btn btn-sm" onClick={() => set(rows.filter((_, j) => j !== i))}>Xoá</button>
      </div>)}
      <div><button type="button" className="btn btn-sm" onClick={() => set([...rows, { nhom: '', tu_khoa: [], muc: [0, 0] }])}>+ Thêm nhóm đối tượng</button></div>
      <div className="text-[var(--ink-3)]">Để trống nhóm I–II hoặc nhóm III nếu là phòng Suite (không kiểm định mức).</div>
    </div>;
  }
  if (k === 'ten_trang_thai') {
    const lines = Object.entries(v ?? {}).map(([a, b]) => `${a} = ${b}`).join('\n');
    return <label className="flex flex-col gap-1 text-[12px]">Nhãn trạng thái raw, mỗi dòng: mã = nhãn
      <textarea className="field" rows={4} defaultValue={lines} onChange={(e) => cap(Object.fromEntries(e.target.value.split('\n').map((l) => l.split('=').map((x) => x.trim())).filter((p) => p.length === 2 && p[0]).map((p) => [p[0], p[1]])))} /></label>;
  }
  if (TEXT(k)) return <label className="flex flex-col gap-1 text-[12px]">Nội dung
    <textarea className="field" rows={5} defaultValue={v ?? ''} onChange={(e) => cap(e.target.value)} /></label>;
  if (typeof v === 'string' || typeof v === 'number' || v == null) return <label className="flex flex-col gap-1 text-[12px]">{NHAN[k] ?? k}<input className="field" defaultValue={v ?? ''} onChange={(e) => cap(e.target.value)} /></label>;
  return <div className="text-[12px] text-[var(--ink-3)]">Mục này chưa có bộ nhập; liên hệ kỹ thuật để thêm.</div>;
}

export function TheThamSo({ hdId, dang, deXuat, trangThai, nhat, admin = null, sheet = null }: { hdId: string; dang: Record<string, any>; deXuat: Record<string, any> | null; trangThai: string; nhat: Nhat[]; admin?: AdminProp; sheet?: SheetProp }) {
  const sh = sheet && sheet.ok ? sheet.du_lieu : null;
  const lechSheet = sh ? Object.keys(dang ?? {}).filter((k) => soVoiSheet(k, dang?.[k], sh).kq === 'lech').length : 0;
  const ad = admin && admin.ok ? admin.du_lieu : null;
  const lech = ad ? Object.keys(dang ?? {}).filter((k) => soVoiAdmin(k, dang?.[k], ad).kq === 'lech').length : 0;
  const khoa = [...new Set([...Object.keys(deXuat ?? {}), ...Object.keys(dang ?? {})])];
  const [dangSua, setDangSua] = useState<string | null>(null);
  const [gia, setGia] = useState('');
  const [giaCoCau, setGiaCoCau] = useState<any>(null);
  const [lyDo, setLyDo] = useState('');
  const [thongBao, setThongBao] = useState('');
  const daKichHoat = trangThai === 'hieu_luc';
  const suaTay = new Set(nhat.filter((x) => x.nguon === 'nguoi_sua').map((x) => x.duong_dan));
  const khac = (k: string) => JSON.stringify(dang?.[k]) !== JSON.stringify(deXuat?.[k]) && deXuat && k in deXuat;

  return (
    <div className="flex flex-col gap-3">
      {daKichHoat && <div className="text-[12px] text-[var(--ink-3)]">Hợp đồng đã kích hoạt: tham số không sửa trực tiếp. Muốn đổi, tạo đề xuất sửa đổi.</div>}
      {!daKichHoat && deXuat && <div className="flex items-center gap-2">
        <button className="btn btn-sm btn-primary" onClick={async () => { const r = await chapNhanDeXuatThamSo(hdId, 'tat_ca'); setThongBao(r.ok ? (r.thongBao ?? 'Xong.') : r.loi); location.reload(); }}>Chấp nhận tất cả đề xuất khác</button>
        {thongBao && <span className="text-[12px]">{thongBao}</span>}
      </div>}
      {admin === null && <div className="text-[12px] text-[var(--ink-3)]">Cột "Thông tin từ Admin": hợp đồng chưa liên kết corporate_id nên chưa lấy được cấu hình trên admin. Điền corporate_id ở phần thông tin hợp đồng phía trên.</div>}
      {admin && !admin.ok && <div className="callout callout-high text-[12px]">Không lấy được cấu hình trên admin: {admin.loi}</div>}
      {ad && <div className="text-[12px]">{lech ? <span className="pill pill-critical">{lech} mục lệch admin</span> : <span className="pill pill-stable">Các mục so được đều khớp admin</span>} <span className="text-[var(--ink-3)] ml-1">So với cấu hình hiện tại của {ad.ten_hien_thi || ad.ten} trên admin. Mục admin không có thì không so.</span></div>}
      {sheet && !sheet.ok && <div className="callout callout-high text-[12px]">Không đọc được sheet cấu hình: {sheet.loi}</div>}
      {sh && <div className="text-[12px]">{lechSheet ? <span className="pill pill-critical">{lechSheet} mục lệch sheet cấu hình</span> : <span className="pill pill-stable">Các mục so được đều khớp sheet cấu hình</span>} <span className="text-[var(--ink-3)] ml-1">So với Google Sheet cấu hình (phí, chiết khấu, VAT, lịch bảng kê). Sửa sheet xong, tối đa 5 phút web mới cập nhật.</span></div>}
      <table className="tbl text-[12.5px]">
        <thead><tr><th>Tham số</th><th>Đang áp dụng (bản nháp)</th><th>Agent đề xuất</th><th>Thông tin từ Admin</th><th>Sheet cấu hình</th><th>Trạng thái</th><th></th></tr></thead>
        <tbody>{khoa.map((k) => {
          const diff = khac(k);
          const tt = diff ? 'Khác đề xuất' : suaTay.has(k) ? 'Đã sửa tay' : 'Khớp';
          return (
            <tr key={k}>
              <td>{NHAN[k] ?? k}</td>
              <td><HienGt k={k} v={dang?.[k]} /></td>
              <td>{deXuat && k in deXuat ? <HienGt k={k} v={deXuat[k]} /> : <span className="text-[var(--ink-3)]">—</span>}</td>
              <td>{ad ? <OAdmin s={soVoiAdmin(k, dang?.[k], ad)} /> : <span className="text-[var(--ink-3)]">{admin && !admin.ok ? 'Không lấy được' : 'Chưa liên kết admin'}</span>}</td>
              <td>{sh ? <OAdmin s={soVoiSheet(k, dang?.[k], sh)} ten="sheet" /> : <span className="text-[var(--ink-3)]">{sheet && !sheet.ok ? 'Không đọc được' : 'Chưa liên kết corporate_id'}</span>}</td>
              <td><span className={`pill ${diff ? 'pill-high' : suaTay.has(k) ? 'pill-watch' : 'pill-stable'}`}>{tt}</span></td>
              <td className="whitespace-nowrap">
                {!daKichHoat && diff && <button className="btn btn-sm" onClick={async () => { const r = await chapNhanDeXuatThamSo(hdId, [k]); if (r.ok) location.reload(); else setThongBao(r.loi); }}>Chấp nhận</button>}
                {!daKichHoat && <button className="btn btn-sm ml-1" onClick={() => { setDangSua(k); setGiaCoCau(dang?.[k]); setLyDo(''); }}>Sửa</button>}
              </td>
            </tr>);
        })}
        {ad && chiCoTrenAdmin(ad).map((x) => (
          <tr key={`admin-${x.nhan}`}>
            <td>{x.nhan}</td>
            <td className="text-[var(--ink-3)]">Hợp đồng không có tham số này</td>
            <td className="text-[var(--ink-3)]">—</td>
            <td><HienGt k="" v={x.gt} /></td>
            <td className="text-[var(--ink-3)]">—</td>
            <td><span className="pill pill-neutral">Chỉ có trên admin</span></td>
            <td></td>
          </tr>))}
        {sh && chiCoTrenSheet(sh).map((x) => (
          <tr key={`sheet-${x.nhan}`}>
            <td>{x.nhan}</td>
            <td className="text-[var(--ink-3)]">Hợp đồng không có tham số này</td>
            <td className="text-[var(--ink-3)]">—</td>
            <td className="text-[var(--ink-3)]">—</td>
            <td><HienGt k="" v={x.gt} /></td>
            <td><span className="pill pill-neutral">Chỉ có trên sheet</span></td>
            <td></td>
          </tr>))}
        </tbody>
      </table>
      {dangSua && <div className="card card-pad flex flex-col gap-2">
        <div className="text-[12px]"><b>Sửa: {NHAN[dangSua] ?? dangSua}</b> — nhập giá trị dạng JSON cho mục này. Lý do không bắt buộc; agent và người sửa đều thấy trong nhật ký.</div>
        {dangSua === 'bac_chiet_khau' ? <BacSua dau={dang?.bac_chiet_khau ?? {}} onDoi={(v) => setGiaCoCau(v)} />
          : dangSua === 'phi_ve_theo_nhom' ? <PhiSua dau={dang?.phi_ve_theo_nhom ?? []} onDoi={(v) => setGiaCoCau(v)} />
          : <SuaMuc k={dangSua} dau={dang?.[dangSua]} onDoi={(v) => setGiaCoCau(v)} />}
        <input className="field" placeholder="Lý do (không bắt buộc)" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
        <div className="flex gap-2">
          <button className="btn btn-primary btn-sm" onClick={async () => { const r = await suaThamSoDong(hdId, dangSua, JSON.stringify(giaCoCau ?? null), lyDo); if (r.ok) location.reload(); else setThongBao(r.loi); }}>Lưu thay đổi</button>
          <button className="btn btn-sm" onClick={() => setDangSua(null)}>Huỷ</button>
        </div>
      </div>}
      {thongBao && !dangSua && <div className="text-[12px]">{thongBao}</div>}
      <div>
        <div className="label mb-1">Nhật ký thay đổi tham số</div>
        {nhat.length === 0 ? <div className="text-[12px] text-[var(--ink-3)]">Chưa có thay đổi.</div> : (
          <ul className="text-[12px] flex flex-col gap-1">{nhat.slice(0, 12).map((x, i) => (
            <li key={i}><span className="text-[var(--ink-3)]">{new Date(x.luc).toLocaleString('vi-VN')}</span> · {NGUON[x.nguon] ?? x.nguon} · <b>{NHAN[x.duong_dan] ?? x.duong_dan}</b>{x.nguoi_email ? ` (${x.nguoi_email})` : ''}{x.ly_do ? ` — ${x.ly_do}` : ''}</li>
          ))}</ul>)}
      </div>
    </div>
  );
}
