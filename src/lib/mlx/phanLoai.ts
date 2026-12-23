// Phân loại khách master data MLX: Mobility (có trong danh sách Tiến độ khách hàng của Dashboard Mobility) / Travel (còn lại).
// Ghép giống MobilitySync: mã hợp đồng = mã khách Mobility → MST (chỉ khi MST là duy nhất bên Mobility) → tên đã chuẩn hoá (duy nhất).
import { nameKey } from './dupes';

/** Hồ sơ khách Mobility (cùng dạng với loadMobility() trong MobilitySync) */
export type MobKhach = { key: string; name: string; mst: string; address: string; tx: number; cards: number; signed: boolean };
export type LoaiKhach = 'Mobility' | 'Travel';

type Dong = { ma_hop_dong: string; mst: string; ten_cong_ty: string };

const normMst = (v: string) => String(v || '').replace(/\D/g, '');

/**
 * Trả về map khoá dòng → khách Mobility đã ghép. Mỗi khách Mobility chỉ ghép vào 1 dòng MLX
 * (ưu tiên dòng khớp bằng mã hợp đồng, rồi MST, rồi tên).
 */
export function ghepMobility<T extends Dong>(rows: T[], keyOf: (r: T) => string, mobs: MobKhach[]): Map<string, MobKhach> {
  const byKey = new Map(mobs.map((m) => [m.key, m]));
  const mstCount = new Map<string, number>(), nkCount = new Map<string, number>();
  mobs.forEach((m) => {
    const t = normMst(m.mst); if (t) mstCount.set(t, (mstCount.get(t) || 0) + 1);
    const n = nameKey(m.name); if (n) nkCount.set(n, (nkCount.get(n) || 0) + 1);
  });
  const byMst = new Map(mobs.filter((m) => mstCount.get(normMst(m.mst)) === 1).map((m) => [normMst(m.mst), m]));
  const byNk = new Map(mobs.filter((m) => nameKey(m.name) && nkCount.get(nameKey(m.name)) === 1).map((m) => [nameKey(m.name), m]));
  const out = new Map<string, MobKhach>(), used = new Set<string>();
  const buoc: ((r: T) => MobKhach | undefined)[] = [
    (r) => (r.ma_hop_dong.trim() ? byKey.get(r.ma_hop_dong.trim()) : undefined),
    (r) => (normMst(r.mst) ? byMst.get(normMst(r.mst)) : undefined),
    (r) => (nameKey(r.ten_cong_ty) ? byNk.get(nameKey(r.ten_cong_ty)) : undefined),
  ];
  for (const f of buoc)
    for (const r of rows) {
      const k = keyOf(r); if (out.has(k)) continue;
      const m = f(r); if (!m || used.has(m.key)) continue;
      used.add(m.key); out.set(k, m);
    }
  return out;
}

export type DongXuat = {
  ma_khach_hang: string; ma_hop_dong: string; ten_viet_tat: string; ten_cong_ty: string; dia_chi: string; mst: string; chiet_khau: string;
  mob?: MobKhach;
};

/** File Excel khách Mobility: khách đã có trong master data MLX + khách Mobility chưa có, cột Email nhận hóa đơn để trống ở cuối */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function xuatExcelMobility(ExcelJS: any, coMlx: DongXuat[], chuaCo: MobKhach[]): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Khach Mobility', { views: [{ state: 'frozen', ySplit: 1, xSplit: 0 }] });
  const COT: [string, number][] = [
    ['STT', 6], ['Mã khách hàng', 15], ['Mã hợp đồng', 15], ['Tên viết tắt', 18], ['Tên công ty', 48], ['Địa chỉ', 56], ['MST', 16], ['Chiết khấu', 20],
    ['Mã khách Mobility', 16], ['Tên trên Mobility', 40], ['Số thẻ', 9], ['Số giao dịch', 12], ['Đã ký PL/HĐ', 12], ['Master data MLX', 22],
    ['Email nhận hóa đơn', 40],
  ];
  ws.addRow(COT.map((c) => c[0]));
  COT.forEach((c, i) => (ws.getColumn(i + 1).width = c[1]));
  [2, 3, 7, 9].forEach((c) => (ws.getColumn(c).numFmt = '@'));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.alignment = { vertical: 'middle', wrapText: true };
  head.height = 30;
  head.eachCell((cell: { fill: unknown }, col: number) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col === COT.length ? 'FFE8A600' : 'FF0D6E63' } };
  });

  const ds = [
    ...coMlx.map((r) => ({ r, m: r.mob, mlx: 'Có' })),
    ...chuaCo.map((m) => ({ r: { ma_khach_hang: '', ma_hop_dong: m.key, ten_viet_tat: '', ten_cong_ty: m.name, dia_chi: m.address, mst: m.mst, chiet_khau: '' }, m, mlx: 'Chưa có — cần thêm' })),
  ].sort((a, b) => a.r.ten_cong_ty.localeCompare(b.r.ten_cong_ty, 'vi'));
  ds.forEach(({ r, m, mlx }, i) => {
    const row = ws.addRow([
      i + 1, r.ma_khach_hang, r.ma_hop_dong, r.ten_viet_tat, r.ten_cong_ty, r.dia_chi, r.mst, r.chiet_khau,
      m?.key ?? '', m?.name ?? '', m?.cards ?? 0, m?.tx ?? 0, m?.signed ? 'Có' : '', mlx, '',
    ]);
    row.getCell(COT.length).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7E6' } };
    if (mlx !== 'Có') row.getCell(14).font = { color: { argb: 'FFB45309' } };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COT.length } };

  const hd = wb.addWorksheet('Huong dan');
  [
    ['Cột', 'Ghi chú'],
    ['Phạm vi', 'Khách có trong danh sách Tiến độ khách hàng (Dashboard Mobility). Ghép với master data MLX theo mã hợp đồng → MST → tên công ty.'],
    ['Master data MLX', '"Có": đã có dòng trong master data MLX. "Chưa có — cần thêm": chỉ có bên Mobility, thông tin lấy từ hồ sơ Mobility.'],
    ['Email nhận hóa đơn', 'Team điền. Nhiều email thì cách nhau bằng dấu chấm phẩy (;).'],
    ['Ngày xuất', new Date().toLocaleString('vi-VN')],
  ].forEach((x) => hd.addRow(x));
  hd.getColumn(1).width = 22; hd.getColumn(2).width = 110; hd.getRow(1).font = { bold: true };

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
