/**
 * Chuyển việc của một người (đã nghỉ / ngưng) — hàm thuần, không đọc DB.
 * Chuỗi cấp: mảng { loai: 'phong' | 'nguoi', gia_tri, ... } (đổi tham số, quy tắc, quy tắc chung, agent chung, người sửa trực tiếp).
 * Chuỗi bước bảng kê: mảng { nguoi?: uuid | null, ... }.
 */

export type KetQuaThay<T> = { moi: T; so: number };

/** Thay người `tu` bằng `den` ở mọi cấp loại người cụ thể. `den` = null chỉ đếm, không thay. */
export function thayNguoiTrongCap<T extends { loai?: string; gia_tri?: string }>(cap: T[] | null | undefined, tu: string, den: string | null): KetQuaThay<T[]> {
  if (!Array.isArray(cap)) return { moi: (cap ?? []) as T[], so: 0 };
  let so = 0;
  const moi = cap.map((c) => {
    if (c && c.loai === 'nguoi' && c.gia_tri === tu) { so++; return den ? { ...c, gia_tri: den } : c; }
    return c;
  });
  return { moi, so };
}

/** Thay người duyệt đích danh trong danh sách bước bảng kê. */
export function thayNguoiTrongBuoc<T extends { nguoi?: string | null }>(buoc: T[] | null | undefined, tu: string, den: string | null): KetQuaThay<T[]> {
  if (!Array.isArray(buoc)) return { moi: (buoc ?? []) as T[], so: 0 };
  let so = 0;
  const moi = buoc.map((b) => {
    if (b && b.nguoi === tu) { so++; return den ? { ...b, nguoi: den } : b; }
    return b;
  });
  return { moi, so };
}

/** Bước bảng kê chỉ định người đã ngưng → bỏ người, bước trở về cả phòng của bước (admin vẫn làm thay được). */
export function boNguoiNgungKhoiBuoc<T extends { nguoi?: string | null }>(buoc: T[], ngung: ReadonlySet<string>): T[] {
  if (!ngung.size) return buoc;
  return buoc.map((b) => (b.nguoi && ngung.has(b.nguoi) ? { ...b, nguoi: null } : b));
}

/**
 * Người được duyệt một cấp sau khi bỏ người ngưng. Không còn ai → admin của tổ chức
 * (người đã nghỉ thì việc chuyển cho admin). Người đề xuất không tính là người duyệt được.
 */
export function nguoiDuyetHieuLuc(duoc: string[], ngung: ReadonlySet<string>, admin: string[]): { ds: string[]; veAdmin: boolean } {
  const con = Array.from(new Set(duoc.filter((u) => !!u && !ngung.has(u))));
  if (con.length) return { ds: con, veAdmin: false };
  const ad = Array.from(new Set(admin.filter((u) => !!u && !ngung.has(u))));
  return { ds: ad, veAdmin: true };
}

/** Kiểu cột chứa người: chuỗi cấp, chuỗi bước, uuid trực tiếp, hoặc `nguoi_gia_tri` kèm `nguoi_loai`. */
export type KieuCot = 'cap' | 'buoc' | 'uuid' | 'nguoi_gia_tri';

/** Thay người trong một dòng theo danh sách cột; trả các cột cần ghi và số chỗ thay. */
export function thayTrongDong(row: Record<string, any>, cot: { ten: string; kieu: KieuCot }[], tu: string, den: string | null): { capNhat: Record<string, any>; so: number } {
  const capNhat: Record<string, any> = {};
  let so = 0;
  for (const c of cot) {
    const v = row[c.ten];
    if (c.kieu === 'cap') {
      const r = thayNguoiTrongCap(v, tu, den);
      if (r.so) { so += r.so; capNhat[c.ten] = r.moi; }
    } else if (c.kieu === 'buoc') {
      const r = thayNguoiTrongBuoc(v, tu, den);
      if (r.so) { so += r.so; capNhat[c.ten] = r.moi; }
    } else if (c.kieu === 'uuid') {
      if (v === tu) { so++; capNhat[c.ten] = den; }
    } else if (c.kieu === 'nguoi_gia_tri') {
      if (row.nguoi_loai === 'nguoi' && v === tu) { so++; capNhat[c.ten] = den; }
    }
  }
  if (!den) return { capNhat: {}, so };
  return { capNhat, so };
}
