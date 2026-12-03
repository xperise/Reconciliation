/**
 * Chuỗi duyệt đổi tham số sau kích hoạt (SQL 84, 86).
 *  - Mặc định theo loại thay đổi (`tt_quorum_loai`): can_duyet + cap.
 *  - Riêng theo khách (`tt_quorum_loai_khach`): có dòng cho (khách, loại) thì thắng mặc định.
 *  - Đề xuất ghim chuỗi lúc tạo (`tt_sua_doi.chuoi`): đổi chính sách sau đó không ảnh hưởng đề xuất đang chờ.
 * Lõi thuần, không gọi DB (để kiểm thử được).
 */
import type { CapCho } from './duyet-cap';

export type CapThamSo = { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can?: boolean };
export type ChuoiThamSo = { canDuyet: boolean; cap: CapThamSo[]; nguon: 'mac_dinh' | 'khach' };

type DongMacDinh = { loai: string; can_duyet?: boolean | null; cap?: CapThamSo[] | null };
type DongKhach = { hop_dong_id: string; loai: string; can_duyet?: boolean | null; cap?: CapThamSo[] | null };

/** Chọn chuỗi cho một đề xuất: khách riêng thắng mặc định. Không có dòng nào: cần duyệt, không cấp (đường cũ theo phòng). */
export function chonChuoiThamSo(macDinh: DongMacDinh | null | undefined, rieng: DongKhach[], hopDongId: string, loai: string): ChuoiThamSo {
  const k = rieng.find((r) => r.hop_dong_id === hopDongId && r.loai === loai);
  if (k) return { canDuyet: k.can_duyet !== false, cap: sapCap(k.cap ?? []), nguon: 'khach' };
  return { canDuyet: macDinh?.can_duyet !== false, cap: sapCap(macDinh?.cap ?? []), nguon: 'mac_dinh' };
}

function sapCap(cap: CapThamSo[]): CapThamSo[] {
  return [...cap].filter((c) => c && c.gia_tri).sort((a, b) => a.so - b.so).map((c, i) => ({ ...c, so: i + 1 }));
}

/** Cấp đổi tham số lưu `can` (true = cần duyệt). Đổi sang dạng dùng chung của `capDaQua`. */
export function capCho(c: CapThamSo): CapCho {
  return { che_do: c.can === false ? 'nhan_thong_tin' : 'can_duyet', cach: c.cach ?? 'any' };
}

/**
 * Từ cấp `tu` trở đi, tìm cấp cần duyệt đầu tiên. Các cấp chỉ nhận thông tin đi qua được trả về để báo tin.
 * `cap` = null nghĩa là không còn cấp cần duyệt: đề xuất có hiệu lực.
 */
export function capCanDuyetTiep(chuoi: CapThamSo[], tu: number): { cap: CapThamSo | null; chiBaoTin: CapThamSo[] } {
  const chiBaoTin: CapThamSo[] = [];
  for (const c of [...chuoi].sort((a, b) => a.so - b.so)) {
    if (c.so < tu) continue;
    if (c.can === false) { chiBaoTin.push(c); continue; }
    return { cap: c, chiBaoTin };
  }
  return { cap: null, chiBaoTin };
}

/** Chuỗi của một đề xuất: bản đã ghim nếu có, không thì chuỗi mặc định của loại (đề xuất tạo trước SQL 86). */
export function chuoiCuaDeXuat(sd: { chuoi?: CapThamSo[] | null }, capMacDinh: CapThamSo[] | null | undefined): CapThamSo[] {
  return Array.isArray(sd.chuoi) && sd.chuoi.length ? sd.chuoi : sapCap(capMacDinh ?? []);
}
