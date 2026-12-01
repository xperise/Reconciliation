import type { CanhBao, DongRaw } from './types';

/**
 * Kiểm tra logic bằng code trên dữ liệu đã đọc (không dùng agent).
 * Phát hiện: (1) cùng một mã giao dịch có nhiều dòng mang đúng cùng một số tiền (nghi tiền phòng bị cộng lặp);
 * (2) dòng không có mã giao dịch nhưng có số tiền (nghi dòng tổng nhóm lẫn vào chi tiết).
 * Các phát hiện là cảnh báo mức "giải trình": kế toán giải trình hoặc bỏ qua có lý do, giống các cảnh báo khác.
 */
export function kiemLogicRaw(dong: DongRaw[]): CanhBao[] {
  const out: CanhBao[] = [];
  const cacDongCuaMa = new Map<string, DongRaw[]>();
  for (const d of dong) {
    if (d.loai !== 'khach_san') continue;
    const ma = String(d.v['Mã giao dịch'] ?? '').trim();
    const tien = Number(d.v['Thành tiền chưa VAT'] ?? 0);
    if (!ma) {
      if (tien > 0) out.push({ ma_quy_tac: 'LOGIC-TONG', phong_ban: 'ke_toan', muc_do: 'giai_trinh', loai: d.loai, dong: [d.dong],
        noi_dung: `Dòng ${d.dong} không có mã giao dịch nhưng có số tiền ${tien.toLocaleString('vi-VN')} đ — có thể là dòng tổng nhóm lẫn vào chi tiết.`, so_tien: tien });
      continue;
    }
    if (!cacDongCuaMa.has(ma)) cacDongCuaMa.set(ma, []);
    cacDongCuaMa.get(ma)!.push(d);
  }
  for (const [ma, ds] of cacDongCuaMa) {
    if (ds.length < 2) continue;
    const tiens = ds.map((d) => Number(d.v['Thành tiền chưa VAT'] ?? 0));
    const giongNhau = tiens.every((t) => t === tiens[0]) && tiens[0] > 0;
    if (giongNhau) out.push({ ma_quy_tac: 'LOGIC-BOOKING', phong_ban: 'ke_toan', muc_do: 'giai_trinh', loai: 'khach_san', dong: ds.map((d) => d.dong),
      noi_dung: `Mã giao dịch ${ma} có ${ds.length} dòng cùng mang số tiền ${tiens[0].toLocaleString('vi-VN')} đ. Nếu là tiền cả phòng, tổng sẽ bị cộng lặp; kế toán xác nhận đây là nhiều khách cùng phòng hoặc giải trình.`, so_tien: tiens[0] * ds.length });
  }
  return out;
}
