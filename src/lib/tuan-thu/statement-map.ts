import ExcelJS from 'exceljs';
import { COT_BAT_BUOC, COT_SO } from './raw';

/**
 * Chuyển dữ liệu statement từ Beautiful sang đúng cấu trúc file raw mà bộ xử lý đang đọc (COT_BAT_BUOC).
 * Nguồn trường: tài liệu "API dùng trong 4 trang Statement", trang 2–5.
 *
 * Giả định (cần kiểm trên staging):
 *  - Hotel không có VAT và chiết khấu trong dữ liệu trả về: cột VAT và chiết khấu ghi 0; bộ tính sẽ tự tính lại
 *    chiết khấu và phí theo tham số hợp đồng (tinh.ts).
 *  - Đơn giá và thành tiền khách sạn = đơn giá chưa VAT × số lượng; thành tiền đã VAT = thành tiền chưa VAT.
 *  - Trip ID = booking_id (tài liệu ghi "ID booking trong hệ thống (Trip ID)").
 */

const TIEN = new Set(COT_SO);

/** Unix giây → dd/mm/yyyy theo giờ Việt Nam (UTC+7). */
export function unixSangNgay(sec: number | null | undefined): string {
  if (!sec || !Number.isFinite(Number(sec))) return '';
  const d = new Date((Number(sec) + 7 * 3600) * 1000);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

const so = (x: unknown) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };
const chu = (x: unknown) => (x === null || x === undefined ? '' : String(x));

export type DongTho = Record<string, string | number>;

/** Hàng khách sạn: mỗi khách một dòng, đúng cột COT_BAT_BUOC.khach_san. */
export function khachSanSangRaw(rows: any[], dauSTT = 1): DongTho[] {
  // Nhiều khách cùng một booking (cùng mã) được trả thành nhiều dòng, mỗi dòng mang giá của cả booking.
  // Chia đều giá cho số dòng cùng mã để tổng các dòng đúng bằng tiền thực tế của booking.
  const soDongCungMa: Record<string, number> = {};
  for (const r of rows) { const m = chu(r.booking_code); soDongCungMa[m] = (soDongCungMa[m] ?? 0) + 1; }
  return rows.map((r, i) => {
    const soLuong = so(r.quantity) || 1;
    const donGia = so(r.unit_price_vat_excluded);
    const chia = soDongCungMa[chu(r.booking_code)] || 1;
    const thanhTien = Math.round((donGia * soLuong) / chia);
    return {
      'STT': dauSTT + i,
      'Tên công ty': chu(r.corporate_display_name),
      'Tên khách sạn': chu(r.property_name),
      'Ngày giao dịch': unixSangNgay(r.booking_date),
      'Trạng thái': chu(r.booking_status),
      'Trip ID': chu(r.booking_id),
      'Phòng ban': chu(r.department_name),
      'Họ và tên Khách': chu(r.traveler_full_name),
      'Mã cán bộ': chu(r.employee_id),
      'Đơn giá': Math.round(donGia / chia),
      'Số lượng phòng': so(r.booking_rooms) || 1,
      'Số lượng đêm': so(r.booking_total_room_nights),
      'Thành tiền chưa VAT': thanhTien,
      'VAT': 0,
      'Thành tiền (đã VAT)': thanhTien,
      'Chiết khấu trước VAT': 0,
      'Tổng tiền chiết khấu': 0,
      'Tổng thành tiền': thanhTien,
      'Mã giao dịch': chu(r.booking_code),
      'Số hóa đơn': chu(r.invoice_no ?? ''),
    };
  });
}

/** Hàng vé máy bay: mỗi bản ghi một dòng, đúng cột COT_BAT_BUOC.ve_may_bay. */
export function veSangRaw(rows: any[], dauSTT = 1): DongTho[] {
  return rows.map((r, i) => ({
    'STT': dauSTT + i,
    'Tên công ty': chu(r.corporate_display_name),
    'Tên dịch vụ (Hành trình)': chu(r.service_details),
    'Ngày giao dịch': unixSangNgay(r.booking_date),
    'Trạng thái': chu(r.booking_status),
    'Trip ID': chu(r.booking_id),
    'Phòng ban': chu(r.department_name),
    'Họ và tên Khách': chu(r.passenger_name),
    'Mã cán bộ': chu(r.employee_id),
    'Số vé': chu(r.ticket_number),
    'Hạng vé': chu(r.departure_flight_fare_class),
    'Đơn giá': so(r.total_fare_vat_excluded),
    'Thành tiền chưa VAT': so(r.total_fare_vat_excluded),
    'VAT': so(r.fare_vat),
    'Thành tiền': so(r.total_fare_vat_excluded) + so(r.fare_vat),
    'Chiết khấu trước VAT': 0,
    'Tổng tiền chiết khấu': 0,
    'Tổng thành tiền': so(r.total_fare_vat_excluded) + so(r.fare_vat),
    'Số hóa đơn': chu(r.invoice_no ?? ''),
  }));
}

/** Tạo file .xlsx với một sheet, hàng đầu là tiêu đề theo thứ tự cột của COT_BAT_BUOC. */
export async function xlsxTu(cot: string[], dong: DongTho[], tenSheet: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(tenSheet.slice(0, 31));
  ws.addRow(cot);
  for (const d of dong) ws.addRow(cot.map((c) => (TIEN.has(c) ? so(d[c]) : d[c] ?? '')));
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}

export const COT_KHACH_SAN = COT_BAT_BUOC.khach_san;
export const COT_VE = COT_BAT_BUOC.ve_may_bay;
