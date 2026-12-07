/**
 * Giá trị quy tắc lấy từ tham số máy (hàm thuần).
 * Quy tắc do agent viết là văn bản; tham số máy (chiết khấu, phí, hạn mức, tài khoản) mới là số máy dùng để kiểm.
 * Sửa tham số ở bản nháp thì giá trị các quy tắc cùng loại phải đổi theo — trước đây giữ nguyên văn bản cũ.
 */
export type NhomThamSo = 'chiet_khau' | 'phi' | 'han_muc' | 'tai_khoan';
export const KHOA_CUA_NHOM: Record<NhomThamSo, string[]> = {
  chiet_khau: ['bac_chiet_khau', 'ty_le_chiet_khau', 'co_so_bac_chiet_khau'],
  phi: ['phi_dich_vu', 'phi_ve_theo_nhom'],
  han_muc: ['han_muc_thang'],
  tai_khoan: ['tai_khoan'],
};
/** Nguồn nhật ký là người (không phải agent lúc đọc): có thì văn bản agent viết có thể đã cũ. */
export const NGUON_NGUOI = new Set(['nguoi_sua', 'chap_nhan_agent', 'doi_chieu_chung', 'sua_doi']);

const thuong = (s: unknown) => String(s ?? '').toLowerCase();
const MAU: [NhomThamSo, RegExp][] = [
  ['chiet_khau', /chiết khấu|rebate/],
  ['phi', /phí dịch vụ|phí vé|phí xuất vé|phí giao dịch|phí đặt/],
  ['han_muc', /hạn mức/],
  ['tai_khoan', /tài khoản nhận|tài khoản thanh toán|thông tin thanh toán|số tài khoản/],
];

/** Nhóm tham số của một quy tắc: xét tên nhóm; không có nhóm thì xét đầu nội dung (tránh "…− chiết khấu + phí" ở quy tắc số học). */
export function nhomThamSoCua(q: { nhom?: string | null; noi_dung?: string | null }): NhomThamSo | null {
  const nhom = thuong(q.nhom).trim();
  const xet = nhom || thuong(q.noi_dung).split(/\s+/).slice(0, 6).join(' ');
  for (const [k, re] of MAU) if (re.test(xet)) return k;
  return null;
}

const so = (x: unknown) => Number(x ?? 0).toLocaleString('vi-VN');
const pct = (x: unknown) => `${(Math.round(Number(x ?? 0) * 100000) / 1000).toLocaleString('vi-VN')}%`;
const TEN_DV: Record<string, string> = { khach_san: 'Khách sạn', ve_may_bay: 'Vé' };

/** Văn bản giá trị dựng từ tham số máy; null nếu tham số không có thông tin. */
export function giaTriTuThamSo(nhom: NhomThamSo, t: any): string | null {
  t = t ?? {};
  if (nhom === 'chiet_khau') {
    const bac = t.bac_chiet_khau ?? {};
    const phan = ['khach_san', 've_may_bay'].map((dv) => {
      const ds = [...(bac[dv] ?? [])].sort((a: any, b: any) => a.tu - b.tu);
      if (ds.length) return `${TEN_DV[dv]}: ${ds.map((b: any) => (b.den == null ? `${so(b.tu)}đ trở lên: ${pct(b.ty)}` : `${so(b.tu)}–${so(b.den)}đ: ${pct(b.ty)}`)).join(' · ')}`;
      return `${TEN_DV[dv]}: ${pct(t.ty_le_chiet_khau?.[dv])}`;
    });
    const coBac = ['khach_san', 've_may_bay'].some((dv) => (bac[dv] ?? []).length);
    return phan.join('; ') + (coBac ? (t.co_so_bac_chiet_khau === 'tong' ? ' (xét mốc trên tổng mọi dịch vụ)' : ' (xét mốc trên tổng từng dịch vụ)') : '');
  }
  if (nhom === 'phi') {
    const ks = Number(t.phi_dich_vu?.khach_san ?? 0);
    const phiKs = ks > 0 && ks < 1 ? `${pct(ks)} trên giá chưa VAT` : `${so(ks)}đ`;
    const ve = (t.phi_ve_theo_nhom ?? []).length ? (t.phi_ve_theo_nhom as any[]).map((x) => `${x.ten}: ${so(x.phi)}đ/vé`).join(' · ') : `${so(t.phi_dich_vu?.ve_may_bay)}đ/vé`;
    return `Khách sạn ${phiKs}; Vé ${ve}`;
  }
  if (nhom === 'han_muc') return t.han_muc_thang ? `${so(t.han_muc_thang)}đ/tháng` : 'Không quy định';
  if (nhom === 'tai_khoan') return t.tai_khoan?.so ? `${t.tai_khoan.so}${t.tai_khoan.ngan_hang ? ` – ${t.tai_khoan.ngan_hang}` : ''}` : null;
  return null;
}

const chuan = (s: unknown) => thuong(s).replace(/\s+/g, ' ').trim();

/**
 * Quy tắc có giá trị lệch tham số máy: thuộc nhóm tham số, tham số nhóm đó đã được NGƯỜI đổi sau khi agent đọc
 * (nhật ký nguồn người), và văn bản giá trị khác văn bản dựng từ tham số.
 */
export function lechThamSo(q: { nhom?: string | null; noi_dung?: string | null; gia_tri?: string | null }, thamSo: any, khoaNguoiDoi: Set<string>): { nhom: NhomThamSo; giaTri: string } | null {
  const nhom = nhomThamSoCua(q);
  if (!nhom) return null;
  const gt = giaTriTuThamSo(nhom, thamSo);
  if (!gt || chuan(gt) === chuan(q.gia_tri)) return null;
  if (!KHOA_CUA_NHOM[nhom].some((k) => khoaNguoiDoi.has(k))) return null;
  return { nhom, giaTri: gt };
}

/** Các khoá tham số do người đổi (theo nhật ký). */
export function khoaNguoiDoi(nhatKy: { duong_dan: string; nguon: string }[]): Set<string> {
  return new Set(nhatKy.filter((x) => NGUON_NGUOI.has(x.nguon)).map((x) => x.duong_dan));
}

/** Nhóm bị ảnh hưởng khi đổi các khoá tham số. */
export function nhomCuaKhoa(khoa: string[]): NhomThamSo[] {
  return (Object.keys(KHOA_CUA_NHOM) as NhomThamSo[]).filter((g) => KHOA_CUA_NHOM[g].some((k) => khoa.includes(k)));
}

/** Khoá tham số hiện hành khác bản agent đề xuất lúc đọc hợp đồng (người đã sửa, hoặc sửa đổi đã áp). */
export function khoaKhacDeXuat(thamSo: any, deXuat: any): Set<string> {
  if (!deXuat || !thamSo) return new Set();
  return new Set(Object.keys(thamSo).filter((k) => JSON.stringify(thamSo[k] ?? null) !== JSON.stringify(deXuat[k] ?? null)));
}
