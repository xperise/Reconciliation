/**
 * Phát hiện / che tên khách khác trong nội dung quy tắc (hàm thuần).
 * Bộ quy tắc mẫu lấy từ hợp đồng đầu tiên (VCB) — trước đây agent đọc hợp đồng khách mới
 * chép nguyên câu có tên khách mẫu ("thỏa thuận riêng với VCB…") vào quy tắc của khách khác.
 */
export type KhachTen = { ma: string; ten?: string | null };

const thoat = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Khớp nguyên từ (không dính chữ/số Unicode hai bên), không phân biệt hoa thường. */
const mauTu = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}])${thoat(s)}(?![\\p{L}\\p{N}])`, 'giu');

/** Các tên gọi đủ dài để tìm (mã ≥ 3 ký tự, tên ≥ 4 ký tự) — tránh khớp nhầm từ thường. */
function tenGoi(k: KhachTen): string[] {
  const ds: string[] = [];
  const ma = (k.ma ?? '').trim(); if (ma.length >= 3) ds.push(ma);
  const ten = (k.ten ?? '').trim(); if (ten.length >= 4 && ten.toLowerCase() !== ma.toLowerCase()) ds.push(ten);
  return ds;
}

/** Mã các khách KHÁC (không phải khách hiện tại) được nhắc tới trong văn bản. */
export function nhacKhachKhac(vanBan: string | null | undefined, dsKhach: KhachTen[], hienTai: KhachTen & { maCu?: string[] }): string[] {
  if (!vanBan) return [];
  const cuaMinh = new Set([hienTai.ma, hienTai.ten ?? '', ...(hienTai.maCu ?? [])].map((s) => s.trim().toLowerCase()).filter(Boolean));
  const ra = new Set<string>();
  for (const k of dsKhach) {
    if (cuaMinh.has((k.ma ?? '').trim().toLowerCase())) continue;
    if (tenGoi(k).some((t) => !cuaMinh.has(t.toLowerCase()) && mauTu(t).test(vanBan))) ra.add(k.ma);
  }
  return [...ra];
}

/** Thay tên khách mẫu bằng "khách" để agent không chép sang khách mới. */
export function cheTenKhach(vanBan: string | null | undefined, khach: KhachTen): string {
  let s = String(vanBan ?? '');
  for (const t of tenGoi(khach).sort((a, b) => b.length - a.length)) s = s.replace(mauTu(t), 'khách');
  return s;
}
