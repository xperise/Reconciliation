/**
 * Quy tắc đồng ý của một cấp duyệt.
 *  - Chỉ nhận thông tin: cấp không chặn, coi như đã qua.
 *  - Người đề xuất không được tính là người duyệt.
 *  - Một người bất kỳ: một người đồng ý là đủ.
 *  - Đa số: hơn một nửa số người được duyệt đồng ý.
 *  - Tất cả: mọi người được duyệt đồng ý.
 * Không có ai được duyệt (ví dụ phòng trống) thì cấp không qua được: báo để admin xử lý.
 */
export type CapCho = { che_do: 'can_duyet' | 'nhan_thong_tin'; cach: 'any' | 'majority' | 'all' };

export function capDaQua(cap: CapCho, nguoiDuocDuyet: string[], nguoiDeXuat: string, dongY: string[]): { qua: boolean; thieu: number } {
  if (cap.che_do === 'nhan_thong_tin') return { qua: true, thieu: 0 };
  const ds = Array.from(new Set(nguoiDuocDuyet.filter((x) => x !== nguoiDeXuat)));
  if (!ds.length) return { qua: false, thieu: 0 };
  const dy = ds.filter((x) => dongY.includes(x)).length;
  if (cap.cach === 'any') return { qua: dy >= 1, thieu: dy >= 1 ? 0 : 1 };
  if (cap.cach === 'majority') { const can = Math.floor(ds.length / 2) + 1; return { qua: dy >= can, thieu: Math.max(0, can - dy) }; }
  return { qua: dy === ds.length, thieu: ds.length - dy };
}
