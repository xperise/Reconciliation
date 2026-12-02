/**
 * Dựng file Excel kế hoạch cấu hình (Quy trình A): tab hướng dẫn, tab kế hoạch, và 4 tab đúng tiêu đề + công thức của sheet thật.
 * Chỉ tạo file, không ghi gì lên Admin hay Sheet.
 */
import ExcelJS from 'exceljs';
import { TEN_HANH_DONG, type DongSheet, type KeHoach } from './ke-hoach-cau-hinh';

export const COT_SHEET: Record<string, string[]> = {
  statement: ['month', 'corporate_name', 'corporate_id', 'domestic_vat', 'international_vat', 'domestic_hotel_service_fee_vat', 'international_hotel_service_fee_vat',
    'domestic_hotel_service_fee', 'domestic_hotel_service_fee_vat_excluded', 'domestic_hotel_vat_service_fee', 'international_hotel_service_fee',
    'international_hotel_service_fee_vat_excluded', 'international_hotel_vat_service_fee', 'domestic_flight_service_fee_vat', 'international_flight_service_fee_vat',
    'domestic_flight_service_fee', 'oneway_domestic_flight_service_fee_vat_excluded', 'oneway_domestic_flight_vat_service_fee',
    'international_flight_SEA_SNA_service_fee', 'international_flight_EURO_AUS_US_CA_service_fee', 'transportation_service_fee', 'transportation_service_fee_vat', 'transportation_vat'],
  rebate: ['month', 'corporate_name', 'corporate_id', 'spending_from', 'spending_to', 'hotel_rebate', 'flight_rebate', 'domestic_vat_rebate', 'international_vat_rebate'],
  transportation_rebate: ['month', 'corporate_name', 'corporate_id', 'spending_from', 'spending_to', 'transportation_vat_rebate', 'transportation_rabate'],
  statement_date: ['month', 'corporate_name', 'corporate_id', 'statement_date', 'invoice_duration', 'due_duration'],
};
/** Cột tính bằng công thức trên sheet thật (giữ y nguyên cách team viết, kể cả cột L dùng F). r = số dòng. */
const CONG_THUC: Record<string, Record<string, (r: number) => string>> = {
  statement: {
    domestic_hotel_service_fee_vat_excluded: (r) => `IF(H${r}>1,H${r}/(1+F${r}),H${r}/(100%+F${r}))`,
    domestic_hotel_vat_service_fee: (r) => `I${r}*F${r}`,
    international_hotel_service_fee_vat_excluded: (r) => `K${r}/(100%+F${r})`,
    international_hotel_vat_service_fee: (r) => `L${r}*F${r}`,
    oneway_domestic_flight_service_fee_vat_excluded: (r) => `P${r}/(100%+N${r})`,
    oneway_domestic_flight_vat_service_fee: (r) => `Q${r}*N${r}`,
  },
};
const corporateIdCt = (r: number) => `IFERROR(INDEX(extract_corporates!$A$2:$Z$9999,MATCH(B${r},extract_corporates!$C$2:$C$9999,0),MATCH("id",extract_corporates!$A$1:$Z$1,0)),"")`;
const PCT = new Set(['domestic_vat', 'international_vat', 'domestic_hotel_service_fee_vat', 'international_hotel_service_fee_vat', 'domestic_flight_service_fee_vat',
  'international_flight_service_fee_vat', 'transportation_service_fee_vat', 'transportation_vat', 'hotel_rebate', 'flight_rebate', 'domestic_vat_rebate',
  'international_vat_rebate', 'transportation_vat_rebate', 'transportation_rabate', 'domestic_hotel_service_fee_vat_excluded', 'domestic_hotel_vat_service_fee']);


export async function taoExcelKeHoach(kh: KeHoach, hd: { so_hop_dong?: string | null; ma_khach?: string | null; corporate_id?: string | null }): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const doc = wb.addWorksheet('Đọc trước');
  [
    `Kế hoạch cấu hình hợp đồng ${hd.so_hop_dong} (${hd.ma_khach}) — tạo lúc ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.`,
    'File này CHỈ ĐỂ KIỂM TRA. Hệ thống chưa ghi gì lên Admin hay Google Sheet thật.',
    'Cách thử: tạo BẢN SAO của Google Sheet cấu hình, mở bản sao, chép các dòng ở 4 tab statement / rebate / transportation_rebate / statement_date của file này vào cuối tab cùng tên.',
    'Cột corporate_id và các cột "chưa VAT", "VAT phí" là công thức giống sheet thật; corporate_id tự tra theo corporate_name từ tab extract_corporates của bản sao.',
    'Phí trên sheet là giá ĐÃ GỒM VAT (tham số hợp đồng là giá chưa VAT, đã nhân thêm VAT).',
    'Tab "Kế hoạch" liệt kê từng trường trên Admin và Sheet: hiện tại, sẽ đặt, hành động. "Xung đột" nghĩa là đang có giá trị khác: hệ thống sẽ KHÔNG ghi đè.',
    `Chưa liên kết admin: ${hd.corporate_id ? 'không' : 'có (chưa có corporate_id, không đọc được cấu hình hiện tại)'}.`,
  ].forEach((t) => doc.addRow([t]));
  doc.getColumn(1).width = 140;

  const khs = wb.addWorksheet('Kế hoạch');
  khs.addRow(['Nơi', 'Nhóm', 'Trường', 'Hiện tại', 'Sẽ đặt', 'Hành động', 'Ghi chú']).font = { bold: true };
  for (const m of kh.muc) khs.addRow([m.noi, m.nhom, m.truong, m.hien_tai, m.se_dat, TEN_HANH_DONG[m.hanh_dong], m.ghi_chu ?? '']);
  [10, 18, 34, 46, 46, 22, 60].forEach((w, i) => (khs.getColumn(i + 1).width = w));

  for (const tab of Object.keys(COT_SHEET) as (keyof typeof kh.dong_sheet)[]) {
    const ws = wb.addWorksheet(tab);
    const cot = COT_SHEET[tab];
    ws.addRow(cot).font = { bold: true };
    (kh.dong_sheet[tab] as DongSheet[]).forEach((d, i) => {
      const r = i + 2;
      cot.forEach((c, j) => {
        const cell = ws.getCell(r, j + 1);
        if (c === 'corporate_id') { cell.value = { formula: corporateIdCt(r) }; return; }
        const ct = CONG_THUC[tab]?.[c];
        if (ct) { cell.value = { formula: ct(r) }; cell.numFmt = c.includes('flight') ? '#,##0' : '0.00%'; return; }
        const v = d[c];
        if (c === 'month' && typeof v === 'string') { const [y, m] = v.split('-').map(Number); cell.value = new Date(Date.UTC(y, m - 1, 1)); cell.numFmt = 'mm/yyyy'; return; }
        cell.value = v ?? null;
        if (typeof v === 'number') cell.numFmt = PCT.has(c) || (v > 0 && v < 1) ? '0.00%' : '#,##0';
      });
    });
    cot.forEach((_, j) => (ws.getColumn(j + 1).width = j < 3 ? 18 : 14));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
