import ExcelJS from 'exceljs';
import { COT_BAT_BUOC, COT_SO } from './raw';

/**
 * Chuyển dữ liệu statement từ Beautiful sang file raw mà bộ xử lý đọc (COT_BAT_BUOC + các cột bảng kê chuẩn).
 * Nguồn trường: tài liệu "API dùng trong 4 trang Statement"; đã đối chiếu dữ liệu thật 01/12/2026.
 *
 * Quy ước (theo dữ liệu thật):
 *  - Khách sạn trả MỘT DÒNG MỖI KHÁCH và đã chia sẵn tiền theo khách: total_amount_vat_excluded, vat_amount,
 *    booking_uts_total_amount_per_traveler (= chưa VAT + vat_amount). Dùng thẳng các trường này.
 *    Không dùng vat_amout_per_traveler: dữ liệu thật sai ở 46/61 dòng (VD booking 3 khách chỉ ghi 1/3 VAT).
 *    Chỉ khi API cũ không có trường theo khách mới chia đơn giá booking cho số dòng cùng mã (dự phòng).
 *  - Phí dịch vụ và chiết khấu ghi đúng số API trả (số hệ thống booking đang tính theo cấu hình hiện tại).
 *    Bước tự sửa (tinh.ts) sẽ đưa về số đúng theo hợp đồng và ghi nhật ký từng ô lệch → thấy ngay cấu hình sai.
 *  - Số hoá đơn ở trường invNo; "<Chưa cấp số>" coi là chưa có.
 *  - Người duyệt: trip_approver_full_names, không có thì approver_full_names.
 *  - Cột corporate_id giữ lại để quy tắc "đúng khách hàng" (KT-08) đối chiếu theo mã thay vì theo tên.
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
const coSo = (x: unknown) => x !== null && x !== undefined && x !== '' && Number.isFinite(Number(x));
const tron = (x: unknown) => Math.round(so(x));
/** Số hoá đơn: "<Chưa cấp số>" hoặc chuỗi trong ngoặc nhọn coi như chưa có. */
export const soHoaDon = (x: unknown) => { const t = chu(x).trim(); return /^<.*>$/.test(t) || /chưa cấp/i.test(t) ? '' : t; };
const nguoiDuyet = (r: any) => chu(r.trip_approver_full_names).trim() || chu(r.approver_full_names).trim();

/** Cột tiền chung: phí dịch vụ, chiết khấu, tổng (tổng = đã VAT − chiết khấu + phí). */
function tienChung(r: any, daVat: number) {
  const phi = tron(r.service_fee_vat_excluded), vatPhi = tron(r.vat_service_fee_amount);
  const ck = tron(r.rebate_vat_excluded), vatCk = tron(r.vat_rebate_amount);
  return {
    'Phí dịch vụ chưa VAT': phi, 'VAT phí dịch vụ': vatPhi, 'Tổng phí dịch vụ': phi + vatPhi,
    'Chiết khấu trước VAT': ck, 'VAT chiết khấu': vatCk, 'Tổng tiền chiết khấu': ck + vatCk,
    'Tổng thành tiền': daVat - (ck + vatCk) + (phi + vatPhi),
  };
}

export type DongTho = Record<string, string | number>;

/** Hàng khách sạn: mỗi khách một dòng. */
/** Ngày tính kỳ của dòng theo loại ngày đã dùng để lấy dữ liệu (để quy tắc "ngoài kỳ" so đúng ngày). */
const TEN_NGAY: Record<string, string> = { booking: 'ngày đặt', checkin: 'ngày nhận phòng', checkout: 'ngày trả phòng', departure: 'ngày bay' };

export function khachSanSangRaw(rows: any[], dauSTT = 1, loaiNgay: 'booking' | 'checkin' | 'checkout' = 'booking'): DongTho[] {
  // Dự phòng cho API cũ không có tiền theo khách: chia đơn giá booking cho số dòng cùng mã
  const soDongCungMa: Record<string, number> = {};
  for (const r of rows) { const m = chu(r.booking_code); soDongCungMa[m] = (soDongCungMa[m] ?? 0) + 1; }
  return rows.map((r, i) => {
    const theoKhach = coSo(r.total_amount_vat_excluded);
    const chia = soDongCungMa[chu(r.booking_code)] || 1;
    const chuaVat = theoKhach ? tron(r.total_amount_vat_excluded) : Math.round((so(r.unit_price_vat_excluded) * (so(r.quantity) || 1)) / chia);
    // VAT: dùng vat_amount (khớp chưa VAT + VAT = booking_uts_total_amount_per_traveler ở mọi dòng thật);
    // KHÔNG dùng vat_amout_per_traveler (sai ở nhiều dòng). Thiếu vat_amount thì suy từ tổng theo khách.
    const vat = !theoKhach ? 0 : coSo(r.vat_amount) ? tron(r.vat_amount)
      : coSo(r.booking_uts_total_amount_per_traveler) ? Math.max(0, tron(r.booking_uts_total_amount_per_traveler) - chuaVat) : 0;
    const daVat = chuaVat + vat;
    const donGia = coSo(r.unit_price_per_traveler_per_night) ? tron(r.unit_price_per_traveler_per_night)
      : coSo(r.unit_price_per_traveler) ? tron(r.unit_price_per_traveler) : Math.round(so(r.unit_price_vat_excluded) / chia);
    return {
      'STT': dauSTT + i,
      'Tên công ty': chu(r.corporate_display_name),
      'Tên khách sạn': chu(r.property_name),
      'Địa bàn': chu(r.property_address),
      'Hạng phòng': chu(r.property_room_type_name),
      'Nội địa/Quốc tế': chu(r.location_type),
      'Ngày giao dịch': unixSangNgay(r.booking_date),
      'Người đặt dịch vụ': chu(r.booker_full_name),
      'Người duyệt chuyến đi': nguoiDuyet(r),
      'Bypass approve name': chu(r.passed_approver_fullnames),
      'Bypass approve email': chu(r.passed_approver_emails),
      'Trạng thái': chu(r.booking_status),
      'Trip ID': chu(r.booking_id),
      'Phòng ban': chu(r.department_name),
      'Ngày checkin/Ngày đi': unixSangNgay(r.booking_check_in_date),
      'Ngày checkout/Ngày về': unixSangNgay(r.booking_check_out_date),
      'Họ và tên Khách': chu(r.traveler_full_name),
      'Chức danh hành khách': chu(r.level_name),
      'Mã cán bộ': chu(r.employee_id),
      'Giới tính': chu(r.user_gender),
      'Cost center': chu(r.cost_center_name),
      'Tên chuyến đi': chu(r.trip_name),
      'Đơn giá': donGia,
      'Số lượng phòng': so(r.booking_rooms) || 1,
      'Số lượng đêm': so(r.booking_total_room_nights),
      'Thành tiền chưa VAT': chuaVat,
      'VAT': vat,
      'Thành tiền (đã VAT)': daVat,
      ...tienChung(r, daVat),
      'Mã giao dịch': chu(r.booking_code),
      'Số hóa đơn': soHoaDon(r.invNo ?? r.invoice_no),
      'Ghi chú': chu(r.note),
      'corporate_id': chu(r.corporate_id),
      'Ngày tính kỳ': unixSangNgay(loaiNgay === 'checkout' ? r.booking_check_out_date : loaiNgay === 'checkin' ? r.booking_check_in_date : r.booking_date),
      'Cách tính kỳ': TEN_NGAY[loaiNgay],
    };
  });
}

/** Hàng vé máy bay: mỗi bản ghi một dòng. */
export function veSangRaw(rows: any[], dauSTT = 1, loaiNgay: 'booking' | 'departure' = 'booking'): DongTho[] {
  return rows.map((r, i) => {
    const chuaVat = tron(r.total_fare_vat_excluded), vat = tron(r.fare_vat), daVat = chuaVat + vat;
    return {
      'STT': dauSTT + i,
      'Tên công ty': chu(r.corporate_display_name),
      'Tên dịch vụ (Hành trình)': chu(r.service_details),
      'Nội địa/Quốc tế': chu(r.domestic_or_international),
      'Ngày giao dịch': unixSangNgay(r.booking_date),
      'Người đặt dịch vụ': chu(r.booker_full_name),
      'Người duyệt chuyến đi': nguoiDuyet(r),
      'Bypass approve name': chu(r.passed_approver_fullnames),
      'Bypass approve email': chu(r.passed_approver_emails),
      'Trạng thái': chu(r.booking_status),
      'Trip ID': chu(r.booking_id),
      'Phòng ban': chu(r.department_name),
      'Họ và tên Khách': chu(r.passenger_name),
      'Chức danh hành khách': chu(r.level_name),
      'Mã cán bộ': chu(r.employee_id),
      'Cost center': chu(r.cost_center_name),
      'Số vé': chu(r.ticket_number),
      'Hạng vé': chu(r.departure_flight_fare_class),
      'Hạng ghế chuyến đi': chu(r.departure_flight_seat_class),
      'Hạng ghế chuyến về': chu(r.return_flight_seat_class),
      'Ngày checkin/Ngày đi': unixSangNgay(r.booking_departure_departure_date),
      'Ngày checkout/Ngày về': unixSangNgay(r.booking_return_departure_date),
      'Tên chuyến đi': chu(r.trip_name),
      'Đơn giá': chuaVat,
      'Số lượng': so(r.quantity) || 1,
      'Thành tiền chưa VAT': chuaVat,
      'VAT': vat,
      'Thành tiền': daVat,
      ...tienChung(r, daVat),
      'Mã giao dịch (Chiều đi)': chu(r.booking_departure_pnr),
      'Mã giao dịch (Chiều về)': chu(r.booking_return_pnr),
      'Số hóa đơn': soHoaDon(r.invNo ?? r.invoice_no),
      'Ghi chú': chu(r.note),
      'corporate_id': chu(r.corporate_id),
      'Ngày tính kỳ': unixSangNgay(loaiNgay === 'departure' ? r.booking_departure_departure_date : r.booking_date),
      'Cách tính kỳ': TEN_NGAY[loaiNgay],
    };
  });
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

/** Cột file raw sinh từ API: cột bắt buộc + cột bảng kê chuẩn có dữ liệu từ API + corporate_id. */
const THEM_KS = ['Địa bàn', 'Hạng phòng', 'Nội địa/Quốc tế', 'Người đặt dịch vụ', 'Người duyệt chuyến đi', 'Bypass approve name',
  'Bypass approve email', 'Ngày checkin/Ngày đi', 'Ngày checkout/Ngày về', 'Chức danh hành khách', 'Giới tính', 'Cost center',
  'Tên chuyến đi', 'Phí dịch vụ chưa VAT', 'VAT phí dịch vụ', 'Tổng phí dịch vụ', 'VAT chiết khấu', 'Ghi chú', 'corporate_id',
  'Ngày tính kỳ', 'Cách tính kỳ'];
const THEM_VE = ['Nội địa/Quốc tế', 'Người đặt dịch vụ', 'Người duyệt chuyến đi', 'Bypass approve name', 'Bypass approve email',
  'Chức danh hành khách', 'Cost center', 'Hạng ghế chuyến đi', 'Hạng ghế chuyến về', 'Ngày checkin/Ngày đi', 'Ngày checkout/Ngày về',
  'Tên chuyến đi', 'Số lượng', 'Phí dịch vụ chưa VAT', 'VAT phí dịch vụ', 'Tổng phí dịch vụ', 'VAT chiết khấu',
  'Mã giao dịch (Chiều đi)', 'Mã giao dịch (Chiều về)', 'Ghi chú', 'corporate_id', 'Ngày tính kỳ', 'Cách tính kỳ'];
const gop = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];
export const COT_KHACH_SAN = gop(COT_BAT_BUOC.khach_san, THEM_KS);
export const COT_VE = gop(COT_BAT_BUOC.ve_may_bay, THEM_VE);
