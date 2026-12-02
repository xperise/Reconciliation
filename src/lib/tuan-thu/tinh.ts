import { CanhBao, DongRaw, LoaiDichVu, ThamSoHopDong, ThayDoi } from './types';

export const COT_TT_DA_VAT: Record<LoaiDichVu, string> = {
  khach_san: 'Thành tiền (đã VAT)', ve_may_bay: 'Thành tiền',
};
export const maGiaoDich = (d: DongRaw) =>
  String(d.loai === 'khach_san' ? d.v['Mã giao dịch'] ?? '' : d.v['Số vé'] ?? d.v['Mã giao dịch (Chiều đi)'] ?? '').trim();

/** Dòng có tiền (dòng khách ở ghép không mang tiền, để trống). */
export const coTien = (d: DongRaw) =>
  d.v['Thành tiền chưa VAT'] !== null && d.v['Thành tiền chưa VAT'] !== undefined;

const n = (x: any) => (typeof x === 'number' ? x : 0);
const lech = (a: number, b: number) => Math.abs(a - b) > 1; // dung sai 1đ do làm tròn

/**
 * Bước 1 — tự sửa chiết khấu, phí dịch vụ và tổng thành tiền về đúng bộ quy tắc.
 * Không sửa im lặng: mọi ô bị đổi đều ghi vào nhật ký thay đổi để kế toán xác nhận
 * và CEO thấy lại ở bước duyệt cuối.
 */
/** Tỷ lệ chiết khấu áp cho dịch vụ `loai` theo tổng giá trị tháng: theo bậc nếu có, không thì tỷ lệ phẳng. */
export function tyLeChietKhau(ts: ThamSoHopDong, loai: LoaiDichVu, tongThang: number): number {
  // Hợp đồng ghi chung (co_so_bac_chiet_khau = 'tong'): một bộ bậc áp cho mọi dịch vụ; dịch vụ chưa có bậc riêng thì dùng bộ đã có
  const rieng = ts.bac_chiet_khau?.[loai];
  const bacs = rieng?.length || ts.co_so_bac_chiet_khau !== 'tong' ? rieng
    : (ts.bac_chiet_khau?.khach_san?.length ? ts.bac_chiet_khau.khach_san : ts.bac_chiet_khau?.ve_may_bay);
  if (bacs?.length) {
    // Bậc cao nhất có mốc "từ" ≤ tổng. Cách này đúng cho cả hai kiểu ghi mốc:
    //  - mốc nối nhau (0–100tr, 100tr–200tr): đúng 100tr vào bậc trên;
    //  - mốc ghi "đến" bao gồm (…–100.000.000, 100.000.001–…): đúng 100tr vẫn ở bậc dưới, không rơi vào khoảng hở thành 0%.
    const b = [...bacs].sort((p, q) => p.tu - q.tu).filter((x) => tongThang >= x.tu).pop();
    return b ? b.ty : 0;
  }
  return ts.ty_le_chiet_khau?.[loai] ?? 0;
}

const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Phí một vé/lượt theo nhóm hành trình. Không có bảng nhóm thì trả về phí phẳng của loại dịch vụ. */
export function phiVeTheoNhom(d: DongRaw, ts: ThamSoHopDong): number {
  const nhom = ts.phi_ve_theo_nhom;
  if (!nhom?.length) return ts.phi_dich_vu?.ve_may_bay ?? 0;
  const quocTe = !String(d.v['Nội địa/Quốc tế'] ?? '').toLowerCase().includes('nội địa') && String(d.v['Nội địa/Quốc tế'] ?? '').toLowerCase().includes('quốc tế');
  const hanhTrinh = boDau(String(d.v['Tên dịch vụ (Hành trình)'] ?? ''));
  if (!quocTe) {
    const noiDia = nhom.find((x) => x.noi_dia);
    if (noiDia) return noiDia.phi;
  }
  const khop = nhom.find((x) => !x.noi_dia && (x.tu_khoa ?? []).some((k) => hanhTrinh.includes(boDau(k))));
  if (khop) return khop.phi;
  const macDinh = nhom.find((x) => !x.noi_dia && !(x.tu_khoa ?? []).length);
  return macDinh?.phi ?? ts.phi_dich_vu?.ve_may_bay ?? 0;
}

export function tuSua(dong: DongRaw[], ts: ThamSoHopDong): ThayDoi[] {
  const log: ThayDoi[] = [];
  // Tổng giá trị tháng (chưa VAT) để chọn bậc chiết khấu. Cộng cả dòng âm: huỷ booking, đổi đêm / loại phòng, hoàn vé
  // được hệ thống ghi thành dòng âm, nên tổng là số thực thu (huỷ toàn bộ thì hai dòng triệt tiêu, không tính vào chi tiêu).
  // Hợp đồng ghi chung (co_so_bac_chiet_khau = 'tong'): xét bậc trên tổng mọi dịch vụ; còn lại trên tổng từng dịch vụ.
  const tongLoai: Record<LoaiDichVu, number> = { khach_san: 0, ve_may_bay: 0 };
  for (const d of dong) if (coTien(d)) tongLoai[d.loai] += n(d.v['Thành tiền chưa VAT']);
  const tongXet = (loai: LoaiDichVu) => (ts.co_so_bac_chiet_khau === 'tong' ? tongLoai.khach_san + tongLoai.ve_may_bay : tongLoai[loai]);
  for (const d of dong) {
    if (!coTien(d)) continue;
    const v = d.v, base = n(v['Thành tiền chưa VAT']), vat = n(v['VAT']);
    const thueSuat = base ? vat / base : 0;
    const dat = (cot: string, moi: number, ma: string) => {
      const cu = n(v[cot]);
      if (lech(cu, moi)) {
        log.push({ ma_quy_tac: ma, loai: d.loai, dong: d.dong, ma_giao_dich: maGiaoDich(d), cot, truoc: cu, sau: moi });
        v[cot] = moi;
      }
    };
    // KT-01 chiết khấu
    const ck = Math.round(base * tyLeChietKhau(ts, d.loai, tongXet(d.loai)));
    const vatCk = Math.round(ck * thueSuat);
    dat('Chiết khấu trước VAT', ck, 'KT-01');
    dat('VAT chiết khấu', vatCk, 'KT-01');
    dat('Tổng tiền chiết khấu', ck + vatCk, 'KT-01');
    // KT-02 phí dịch vụ (chỉ khi raw có cột phí)
    if ('Phí dịch vụ chưa VAT' in v) {
      // Phí khách sạn: số lớn hơn 0 và nhỏ hơn 1 là tỷ lệ trên thành tiền chưa VAT (VD 0,01 = 1%), còn lại là đồng/dòng
      const phiKs = ts.phi_dich_vu?.khach_san ?? 0;
      // Dòng âm khách sạn (huỷ, đổi đêm / loại phòng): phí theo % tự âm theo giá trị; phí đồng/dòng đảo dấu để hoàn phí như hệ thống
      // booking đang ghi. Dòng âm vé (vé hoàn) vẫn thu phí dương: dữ liệu thật ghi phí hoàn vé dương trên dòng âm.
      const phiDongKs = base < 0 ? -phiKs : phiKs;
      const phi = Math.round(d.loai === 've_may_bay' ? phiVeTheoNhom(d, ts) : phiKs > 0 && phiKs < 1 ? base * phiKs : phiDongKs);
      const vatPhi = Math.round(phi * thueSuat);
      dat('Phí dịch vụ chưa VAT', phi, 'KT-02');
      dat('VAT phí dịch vụ', vatPhi, 'KT-02');
      dat('Tổng phí dịch vụ', phi + vatPhi, 'KT-02');
    }
    // KT-03 tổng thành tiền = thành tiền đã VAT − chiết khấu + phí
    const tong = n(v[COT_TT_DA_VAT[d.loai]]) - n(v['Tổng tiền chiết khấu']) + n(v['Tổng phí dịch vụ']);
    dat('Tổng thành tiền', tong, 'KT-03');
  }
  return log;
}

/** Khoảng ngày của kỳ: theo HĐ gốc là cả tháng; sau sửa đổi 2 đợt thì theo đợt. */
export function khoangKy(ts: ThamSoHopDong, thang: string, dot?: 1 | 2): { tu: string; den: string; nhan: string } {
  const [y, m] = thang.split('-').map(Number);
  const cuoi = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const f = (d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const vn = (d: number) => `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  if (ts.ky?.kieu === 'hai_dot' && dot) {
    const cat = ts.ky.ngay_cat;
    const [a, b] = dot === 1 ? [1, cat] : [cat + 1, cuoi];
    return { tu: f(a), den: f(b), nhan: `Từ ngày ${vn(a)} Đến ngày ${vn(b)}` };
  }
  return { tu: f(1), den: f(cuoi), nhan: `Từ ngày ${vn(1)} Đến ngày ${vn(cuoi)}` };
}

export interface TongHop {
  so_dong: Record<LoaiDichVu, number>;
  chua_vat: Record<LoaiDichVu, number>;
  vat: Record<LoaiDichVu, number>;
  chiet_khau: Record<LoaiDichVu, number>;
  phi: Record<LoaiDichVu, number>;
  tong: Record<LoaiDichVu, number>;
  tong_cong: number;
}
export function tongHop(dong: DongRaw[]): TongHop {
  const z = () => ({ khach_san: 0, ve_may_bay: 0 });
  const t: TongHop = { so_dong: z(), chua_vat: z(), vat: z(), chiet_khau: z(), phi: z(), tong: z(), tong_cong: 0 };
  for (const d of dong) {
    t.so_dong[d.loai] += 1;
    t.chua_vat[d.loai] += n(d.v['Thành tiền chưa VAT']);
    t.vat[d.loai] += n(d.v['VAT']);
    t.chiet_khau[d.loai] += n(d.v['Tổng tiền chiết khấu']);
    t.phi[d.loai] += n(d.v['Tổng phí dịch vụ']);
    t.tong[d.loai] += n(d.v['Tổng thành tiền']);
  }
  t.tong_cong = t.tong.khach_san + t.tong.ve_may_bay;
  return t;
}
export type { CanhBao };
