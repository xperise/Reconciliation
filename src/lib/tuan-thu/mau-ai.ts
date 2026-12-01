import { goiClaudeCongCu } from './agent';
import { CauTrucMau, COT_RAW } from './mau-bang-ke';
import { LoaiDichVu } from './types';
import { skillChung } from './agent-chung';

/**
 * Agent đọc mẫu bảng kê của khách và đề xuất:
 *  1. Ghép các cột mẫu chưa tự ghép được với cột raw (cột không chắc thì để trống, không đoán).
 *  2. Gắn nhãn vai trò từng sheet (chi nhánh / tổng hợp theo kỳ / khác) — chỉ để kế toán xem, KHÔNG bỏ sheet nào.
 *  3. Chỉ ra dòng tổng và cột khóa booking — chỉ để hiển thị, KHÔNG áp dụng vào số liệu.
 * Code kiểm tra mọi tham chiếu trước khi dùng. Lỗi hoặc thiếu API key thì bỏ qua, giữ kết quả của rule.
 */
const VAI_TRO = ['chi_nhanh', 'tong_hop_ky', 'khac'] as const;

export type KeHoachAgent = {
  sheets: { sheet: string; vai_tro: (typeof VAI_TRO)[number]; ly_do: string }[];
  dong_tong: { sheet: string; hang: number[] }[];
  khoa_booking: { sheet: string; cot_so: number; ten_cot_raw: string } | null;
  ghi_chu: string[];
};

export async function goiYGhepCot(ct: CauTrucMau, orgId?: string): Promise<{ ct: CauTrucMau; daGoiY: number }> {
  const can = ct.sheets.filter((s) => s.loai !== 'tong_hop').flatMap((s) => s.cot.filter((c) => !c.nguon).map((c) => ({ sheet: s.ten, loai: s.loai as LoaiDichVu, so: c.so, ten: c.ten, mau: c.mau ?? [] })));
  if (!process.env.ANTHROPIC_API_KEY) return { ct, daGoiY: 0 };
  try {
    const tool = { name: 'de_xuat_mau', description: 'Đề xuất ghép cột, gắn nhãn sheet, dòng tổng và cột khóa booking cho mẫu bảng kê.', input_schema: { type: 'object', properties: {
      ghep: { type: 'array', items: { type: 'object', properties: { sheet: { type: 'string' }, so: { type: 'integer' }, nguon: { type: 'string', description: 'tên cột raw đúng nguyên văn, hoặc "" nếu không chắc (để trống, không đoán)' } }, required: ['sheet', 'so', 'nguon'] } },
      sheets: { type: 'array', items: { type: 'object', properties: { sheet: { type: 'string' }, vai_tro: { type: 'string', enum: [...VAI_TRO] }, ly_do: { type: 'string' } }, required: ['sheet', 'vai_tro'] } },
      dong_tong: { type: 'array', items: { type: 'object', properties: { sheet: { type: 'string' }, hang: { type: 'array', items: { type: 'integer' } } }, required: ['sheet', 'hang'] } },
      khoa_booking: { type: 'object', properties: { sheet: { type: 'string' }, cot_so: { type: 'integer' }, ten_cot_raw: { type: 'string' } } },
      ghi_chu: { type: 'array', items: { type: 'string' } } }, required: ['ghep', 'sheets'] } };
    const chiDan = orgId ? await skillChung('ghep_cot', orgId) : (await import('./agent-chung')).MAC_DINH_CHUNG.ghep_cot.noi_dung;
    const tomTatSheet = ct.sheets.map((s) => `- sheet "${s.ten}" (${s.loai}, ${(s as any).an ? 'ẩn' : 'hiện'}): ${s.cot.length} cột`).join('\n');
    const d = await goiClaudeCongCu(chiDan,
      [{ role: 'user', content: `Cột raw khách sạn: ${COT_RAW.khach_san.join(' | ')}\nCột raw vé máy bay: ${COT_RAW.ve_may_bay.join(' | ')}\n\nCác sheet của mẫu:\n${tomTatSheet}\n\nCác cột mẫu chưa ghép:\n${can.map((c) => `- sheet "${c.sheet}" (${c.loai}), cột số ${c.so}: "${c.ten}" — giá trị mẫu: ${c.mau.join(' ; ') || '(trống)'}`).join('\n') || '(không còn cột nào chưa ghép)'}\n\nGọi de_xuat_mau. Không bỏ sheet nào; cột không chắc thì để nguon = "".` }],
      [tool], 2500, 'de_xuat_mau');
    const u = (d.content ?? []).find((b: any) => b.type === 'tool_use');
    const input = u?.input ?? {};
    // 1. Ghép cột (như cũ, có kiểm tra)
    let dem = 0;
    for (const g of (input.ghep ?? []) as any[]) {
      const sh = ct.sheets.find((s) => s.ten === g.sheet); const c = sh?.cot.find((x) => x.so === g.so);
      if (!sh || !c || c.nguon || !g.nguon) continue;
      if (COT_RAW[sh.loai as LoaiDichVu]?.includes(g.nguon)) { c.nguon = g.nguon; dem++; }
    }
    // 2–3. Kế hoạch chỉ để hiển thị: chỉ giữ mục có tên sheet thật
    const sheetCo = new Set(ct.sheets.map((s) => s.ten));
    const keHoach: KeHoachAgent = {
      sheets: ((input.sheets ?? []) as any[]).filter((x) => sheetCo.has(x.sheet) && (VAI_TRO as readonly string[]).includes(x.vai_tro))
        .map((x) => ({ sheet: x.sheet, vai_tro: x.vai_tro, ly_do: String(x.ly_do ?? '').slice(0, 200) })),
      dong_tong: ((input.dong_tong ?? []) as any[]).filter((x) => sheetCo.has(x.sheet) && Array.isArray(x.hang))
        .map((x) => ({ sheet: x.sheet, hang: x.hang.filter((h: any) => Number.isInteger(h) && h > 0).slice(0, 20) })),
      khoa_booking: input.khoa_booking && sheetCo.has(input.khoa_booking.sheet) && COT_RAW.khach_san.includes(input.khoa_booking.ten_cot_raw) ? { sheet: input.khoa_booking.sheet, cot_so: Number(input.khoa_booking.cot_so), ten_cot_raw: input.khoa_booking.ten_cot_raw } : null,
      ghi_chu: ((input.ghi_chu ?? []) as any[]).map((x) => String(x).slice(0, 300)).slice(0, 10),
    };
    if (keHoach.sheets.length || keHoach.dong_tong.length || keHoach.khoa_booking || keHoach.ghi_chu.length) {
      (ct as any).ke_hoach_agent = keHoach;
      for (const s of keHoach.sheets) ct.ghiChu.push(`Agent gắn nhãn sheet "${s.sheet}": ${s.vai_tro === 'chi_nhanh' ? 'chi nhánh' : s.vai_tro === 'tong_hop_ky' ? 'tổng hợp theo kỳ' : 'khác'}${s.ly_do ? ` — ${s.ly_do}` : ''}. (Không bỏ sheet nào.)`);
      if (keHoach.khoa_booking) ct.ghiChu.push(`Agent gợi ý cột khóa booking: "${keHoach.khoa_booking.ten_cot_raw}" ở sheet "${keHoach.khoa_booking.sheet}" (chỉ để tham khảo).`);
      for (const g of keHoach.ghi_chu) ct.ghiChu.push(`Agent: ${g}`);
    }
    return { ct, daGoiY: dem };
  } catch { return { ct, daGoiY: 0 }; }
}
