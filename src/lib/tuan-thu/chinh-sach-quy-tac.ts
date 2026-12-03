/**
 * Chọn chính sách sửa quy tắc áp dụng cho một lần sửa.
 * Thứ tự ưu tiên: người cụ thể hơn phòng (+4); khách cụ thể hơn mặc định (+2); mới tạo hơn (tie-break).
 */
export type ChinhSachQT = {
  id: string;
  nguoi_loai: 'phong' | 'nguoi';
  nguoi_gia_tri: string;
  phong_quy_tac: string;
  hanh_dong: ('them' | 'sua' | 'xoa')[];
  hop_dong_id: string | null;
  so_cap: number;
  created_at?: string;
};

export type NguoiSua = { id: string; phong: string | null };

export function chonChinhSach(
  ds: ChinhSachQT[],
  nguoi: NguoiSua,
  yeuCau: { phongQuyTac: string; hopDongId: string; hanhDong: 'them' | 'sua' | 'xoa' },
): ChinhSachQT | null {
  const khop = ds.filter((c) =>
    c.phong_quy_tac === yeuCau.phongQuyTac &&
    c.hanh_dong.includes(yeuCau.hanhDong) &&
    (c.hop_dong_id === null || c.hop_dong_id === yeuCau.hopDongId) &&
    ((c.nguoi_loai === 'nguoi' && c.nguoi_gia_tri === nguoi.id) || (c.nguoi_loai === 'phong' && nguoi.phong !== null && c.nguoi_gia_tri === nguoi.phong)),
  );
  if (!khop.length) return null;
  const diem = (c: ChinhSachQT) => (c.nguoi_loai === 'nguoi' ? 4 : 0) + (c.hop_dong_id !== null ? 2 : 0);
  return [...khop].sort((a, b) => diem(b) - diem(a) || String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))[0];
}

/** Điểm ưu tiên của chính sách (giống `chonChinhSach`): người cụ thể +4, khách cụ thể +2. */
export const diemChinhSach = (c: Pick<ChinhSachQT, 'nguoi_loai' | 'hop_dong_id'>) => (c.nguoi_loai === 'nguoi' ? 4 : 0) + (c.hop_dong_id !== null ? 2 : 0);

/** Mọi chính sách khớp một lần sửa, chính sách thắng đứng đầu (để thử nghiệm và giải thích). */
export function chinhSachKhop(ds: ChinhSachQT[], nguoi: NguoiSua, yeuCau: { phongQuyTac: string; hopDongId: string; hanhDong: 'them' | 'sua' | 'xoa' }): ChinhSachQT[] {
  const ra: ChinhSachQT[] = [];
  let con = [...ds];
  for (;;) { const c = chonChinhSach(con, nguoi, yeuCau); if (!c) break; ra.push(c); con = con.filter((x) => x.id !== c.id); }
  return ra;
}

export type CapCS = { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach?: string; che_do?: 'can_duyet' | 'nhan_thong_tin' };
export type ChinhSachDay = ChinhSachQT & { ten?: string; cap?: CapCS[] };

/**
 * Cảnh báo khi lưu chính sách sửa quy tắc (không chặn lưu):
 *  - cấp cần duyệt chỉ gồm người được sửa → người sửa không tự duyệt được, cấp dễ kẹt / về admin;
 *  - cấp không còn ai hoạt động → về admin;
 *  - trùng phạm vi với chính sách khác mà kết quả duyệt khác → nói rõ chính sách nào được áp.
 * `tv`: thành viên đang hoạt động theo phòng; `ten`: hiển thị tên phòng / người.
 */
export function canhBaoChinhSach(moi: ChinhSachDay, ds: ChinhSachDay[], tv: Record<string, string[]>, ten: { phong: (k: string) => string; nguoi: (id: string) => string } = { phong: (k) => k, nguoi: (id) => id }): string[] {
  const out: string[] = [];
  const nguoiCua = (loai: 'phong' | 'nguoi', gt: string) => (loai === 'nguoi' ? [gt] : tv[gt] ?? []);
  const sua = new Set(nguoiCua(moi.nguoi_loai, moi.nguoi_gia_tri));
  for (const c of (moi.cap ?? []).slice(0, moi.so_cap)) {
    if (c.che_do === 'nhan_thong_tin') continue;
    const duyet = nguoiCua(c.loai, c.gia_tri);
    const tenCap = c.loai === 'nguoi' ? ten.nguoi(c.gia_tri) : `phòng ${ten.phong(c.gia_tri)}`;
    if (!duyet.length) { out.push(`Cấp ${c.so} (${tenCap}) không có ai đang hoạt động: việc sẽ về admin.`); continue; }
    if (duyet.every((u) => sua.has(u))) {
      out.push(duyet.length === 1
        ? `Cấp ${c.so} chỉ có ${ten.nguoi(duyet[0])}, cũng là người được sửa: không ai tự duyệt đề xuất của mình, nên đề xuất của người này ở cấp ${c.so} sẽ về admin.`
        : `Cấp ${c.so} (${tenCap}) chỉ gồm chính những người được sửa: người sửa không tự duyệt, cần người khác trong nhóm đồng ý${c.cach === 'all' ? ' (chế độ "tất cả" không tính người đề xuất)' : ''}.`);
    }
  }
  const khoaKq = (c: ChinhSachDay) => JSON.stringify((c.cap ?? []).slice(0, c.so_cap).map((x) => [x.so, x.loai, x.gia_tri, x.cach ?? 'any', x.che_do ?? 'can_duyet']));
  const tenNguoiSua = (c: ChinhSachDay) => (c.nguoi_loai === 'nguoi' ? ten.nguoi(c.nguoi_gia_tri) : `phòng ${ten.phong(c.nguoi_gia_tri)}`);
  for (const c of ds) {
    if (c.id === moi.id || c.phong_quy_tac !== moi.phong_quy_tac) continue;
    const hd = moi.hanh_dong.filter((h) => c.hanh_dong.includes(h));
    if (!hd.length) continue;
    if (c.hop_dong_id && moi.hop_dong_id && c.hop_dong_id !== moi.hop_dong_id) continue;
    const a = nguoiCua(moi.nguoi_loai, moi.nguoi_gia_tri), b = new Set(nguoiCua(c.nguoi_loai, c.nguoi_gia_tri));
    const cungNhom = c.nguoi_loai === moi.nguoi_loai && c.nguoi_gia_tri === moi.nguoi_gia_tri;
    if (!cungNhom && !a.some((u) => b.has(u))) continue;
    if (c.so_cap === moi.so_cap && khoaKq(c) === khoaKq(moi)) continue;
    const dm = diemChinhSach(moi), dc = diemChinhSach(c);
    const thang = dm > dc ? 'chính sách này' : dm < dc ? `"${c.ten ?? c.id}"` : String(moi.created_at ?? '9999') >= String(c.created_at ?? '') ? 'chính sách này (mới hơn, cùng mức ưu tiên)' : `"${c.ten ?? c.id}" (mới hơn, cùng mức ưu tiên)`;
    const kq = (x: ChinhSachDay) => (x.so_cap === 0 ? 'không cần duyệt' : `${x.so_cap} cấp`);
    out.push(`Trùng phạm vi với "${c.ten ?? c.id}" (${tenNguoiSua(c)}; ${hd.join(', ')}; ${c.hop_dong_id ?? moi.hop_dong_id ? 'cùng khách' : 'mọi khách'}) nhưng kết quả duyệt khác (${kq(moi)} / ${kq(c)}). Với người thuộc cả hai, ${thang} được áp.`);
  }
  return out;
}

/**
 * Chuỗi cấp của chính sách sửa quy tắc theo dạng chung (`CapThamSo`: `can: false` = chỉ nhận thông tin),
 * để dùng `capCanDuyetTiep` / `capCanDuyetTruoc` / `capCho` như đổi tham số và quy tắc chung.
 * Chính sách lưu chế độ ở `che_do` ('can_duyet' | 'nhan_thong_tin'); chỉ lấy `so_cap` cấp đầu.
 */
export function chuoiChinhSach(cap: CapCS[] | null | undefined, soCap?: number): { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean }[] {
  return [...(cap ?? [])].sort((a, b) => a.so - b.so).slice(0, soCap ?? (cap ?? []).length)
    .map((c) => ({ so: c.so, loai: c.loai, gia_tri: c.gia_tri, cach: ((c.cach as any) ?? 'any'), can: c.che_do !== 'nhan_thong_tin' && (c as any).can !== false }));
}
