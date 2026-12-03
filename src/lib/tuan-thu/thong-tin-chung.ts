/**
 * Thông tin chung và đối chiếu khi review hợp đồng mới (đặc tả A.7, SQL 94) — hàm thuần.
 * Thông tin chung: giá trị dùng chung cho mọi hợp đồng, theo đường dẫn trong tham số (vd. `ben_ban.mst`).
 * Đối chiếu: so từng trường của tham số hợp đồng với giá trị chung; trường khác cần chọn
 * dùng chung / giữ riêng / nhập khác. Không chặn kích hoạt; chưa chọn = giữ giá trị hợp đồng, đánh dấu chưa xử lý.
 */

/** Các trường mặc định (thông tin công ty mình). Admin thêm được đường dẫn khác. */
export const TRUONG_CHUNG_MAC_DINH: { duong_dan: string; ten: string }[] = [
  { duong_dan: 'ben_ban.ten', ten: 'Tên công ty (bên bán)' },
  { duong_dan: 'ben_ban.mst', ten: 'Mã số thuế bên bán' },
  { duong_dan: 'ben_ban.dia_chi', ten: 'Địa chỉ bên bán' },
  { duong_dan: 'ben_ban.dien_thoai', ten: 'Điện thoại bên bán' },
  { duong_dan: 'tai_khoan.so', ten: 'Số tài khoản nhận tiền' },
  { duong_dan: 'tai_khoan.ngan_hang', ten: 'Ngân hàng nhận tiền' },
];

export type ThongTinChung = { duong_dan: string; ten: string; gia_tri: unknown };
export type LuaChon = { chon: 'chung' | 'rieng' | 'khac'; gia_tri_hop_dong?: unknown; gia_tri_chon?: unknown; nguoi_email?: string | null; luc?: string | null };
export type DongDoiChieu = {
  duong_dan: string; ten: string; chung: unknown; hopDong: unknown;
  khac: boolean; chon: LuaChon | null; chuaXuLy: boolean;
};

export const duongDanHopLe = (d: string) => /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)*$/.test(d);

export function layTheoDuong(obj: unknown, duongDan: string): unknown {
  let v: any = obj;
  for (const k of duongDan.split('.')) { if (v == null || typeof v !== 'object') return undefined; v = v[k]; }
  return v;
}

/** Đặt giá trị theo đường dẫn, trả bản mới (không sửa đối tượng gốc). */
export function datTheoDuong<T extends Record<string, any>>(obj: T, duongDan: string, giaTri: unknown): T {
  const [dau, ...con] = duongDan.split('.');
  const goc: any = obj && typeof obj === 'object' ? obj : {};
  if (!con.length) return { ...goc, [dau]: giaTri };
  return { ...goc, [dau]: datTheoDuong(goc[dau] && typeof goc[dau] === 'object' ? goc[dau] : {}, con.join('.'), giaTri) };
}

/** Chuẩn hoá để so: chữ thường, bỏ khoảng trắng / dấu chấm / gạch / phẩy (MST, số TK, địa chỉ viết khác kiểu vẫn khớp). */
export function chuanSo(v: unknown): string {
  if (v == null || v === '') return '';
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string') return JSON.stringify(v);
  return v.normalize('NFC').toLowerCase().replace(/[\s.,\-_/()]+/g, '');
}

export const giongNhau = (a: unknown, b: unknown) => chuanSo(a) === chuanSo(b);

/**
 * Bảng đối chiếu của một hợp đồng. Trường chung chưa có giá trị thì bỏ qua.
 * Lựa chọn cũ không còn đúng (giá trị hợp đồng đã đổi so với lúc chọn) thì coi như chưa xử lý.
 */
export function doiChieu(thamSo: unknown, chung: ThongTinChung[], daChon: Record<string, LuaChon>): DongDoiChieu[] {
  const out: DongDoiChieu[] = [];
  for (const c of chung) {
    if (c.gia_tri == null || c.gia_tri === '') continue;
    const hopDong = layTheoDuong(thamSo, c.duong_dan);
    const khac = !giongNhau(c.gia_tri, hopDong);
    let chon: LuaChon | null = daChon[c.duong_dan] ?? null;
    if (chon && khac && chon.chon !== 'chung' && !giongNhau(chon.chon === 'khac' ? chon.gia_tri_chon : chon.gia_tri_hop_dong, hopDong)) chon = null;
    out.push({ duong_dan: c.duong_dan, ten: c.ten, chung: c.gia_tri, hopDong, khac, chon, chuaXuLy: khac && !chon });
  }
  return out;
}

/** Giá trị phổ biến nhất của một trường trong các tham số (để gợi ý giá trị chung). */
export function giaTriPhoBien(dsThamSo: unknown[], duongDan: string): { gia_tri: unknown; so: number } | null {
  const dem = new Map<string, { gia_tri: unknown; so: number }>();
  for (const ts of dsThamSo) {
    const v = layTheoDuong(ts, duongDan);
    const k = chuanSo(v);
    if (!k) continue;
    const x = dem.get(k) ?? { gia_tri: v, so: 0 };
    x.so++; dem.set(k, x);
  }
  let best: { gia_tri: unknown; so: number } | null = null;
  for (const x of Array.from(dem.values())) if (!best || x.so > best.so) best = x;
  return best;
}

/** Số khách khác có cùng giá trị riêng (khác giá trị chung) ở trường này — để gợi ý sửa thông tin chung. */
export function demCungGiaTri(dsThamSoKhac: unknown[], duongDan: string, giaTri: unknown): number {
  const k = chuanSo(giaTri);
  if (!k) return 0;
  return dsThamSoKhac.filter((ts) => chuanSo(layTheoDuong(ts, duongDan)) === k).length;
}

/** Hiển thị ngắn một giá trị. */
export const hienGiaTri = (v: unknown) => (v == null || v === '' ? '—' : typeof v === 'string' ? v : typeof v === 'number' ? v.toLocaleString('vi-VN') : JSON.stringify(v));
