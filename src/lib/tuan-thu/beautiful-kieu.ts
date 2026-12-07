/**
 * Kiểu dữ liệu và hằng số của API điều khoản doanh nghiệp trên Beautiful (chat-bot, tag Ledger). Thuần: không gọi mạng.
 * Xem beautiful-api.ts.
 */
export type DichVuBt = 'hotel' | 'flight' | 'transport';
export const DICH_VU_BT: DichVuBt[] = ['hotel', 'flight', 'transport'];
export const TEN_DICH_VU_BT: Record<DichVuBt, string> = { hotel: 'Khách sạn', flight: 'Vé máy bay', transport: 'Xe' };
/** Dòng phí mặc định của từng dịch vụ, theo thứ tự hiển thị. */
export const PHAM_VI_PHI: Record<DichVuBt, string[]> = { hotel: ['domestic', 'international'], flight: ['domestic', 'sea_nea', 'euro_aus_us_ca'], transport: ['all'] };
export const TEN_PHAM_VI: Record<string, string> = { domestic: 'nội địa', international: 'quốc tế', sea_nea: 'Đông Nam Á, Đông Bắc Á', euro_aus_us_ca: 'Âu, Úc, Mỹ, Canada', all: 'mọi chuyến' };
/** charge_basis được dùng khi unit = vnd. */
export const CACH_TINH_PHI: Record<DichVuBt, string[]> = { hotel: ['per_room', 'per_booking'], flight: ['per_ticket', 'per_booking'], transport: ['per_trip'] };
export const TEN_CACH_TINH: Record<string, string> = { per_room: 'theo từng phòng', per_booking: 'cho cả booking', per_ticket: 'theo từng vé', per_trip: 'mỗi chuyến' };
export type NgayTinhKy = 'booking_date' | 'check_out_date';
export const TEN_NGAY_TINH_KY: Record<NgayTinhKy, string> = { booking_date: 'Ngày đặt', check_out_date: 'Ngày trả phòng' };

export type DongPhiBt = { service: DichVuBt; scope: string; unit: 'percent' | 'vnd'; amount: number; charge_basis: string | null; vat_rate: number };
export type BacBt = { from: number; rates: Partial<Record<DichVuBt, number>> };
export type NhomChietKhauBt = { services: DichVuBt[]; vat_domestic: number; vat_international: number; tiers: BacBt[] };

export type KyHoaDonBt = {
  id: string; effectiveFrom: string; statementDay: number; invoiceDays: number; dueDays: number;
  hotelDateBasis: NgayTinhKy; flightDateBasis: NgayTinhKy;
  hotelInvoicePerBooking: boolean; flightInvoicePerBooking: boolean; flightInvoiceByPeriod: boolean;
  corporateName?: string | null; isCurrent?: boolean;
};
export type PhienBanPhiBt = { id: string; effectiveFrom: string; fees: DongPhiBt[]; isCurrent?: boolean; source?: string; notes?: string | null };
export type PhienBanChietKhauBt = { id: string; effectiveFrom: string; groups: NhomChietKhauBt[]; isCurrent?: boolean; source?: string; notes?: string | null };
export type VanBanBt = { id: string; kind: 'contract' | 'appendix'; number: string | null; effectiveFrom: string; effectiveTo: string | null; notes: string | null };

/** Cấu hình một doanh nghiệp trên Beautiful: phiên bản đang hiệu lực (hoặc phiên bản đầu nếu mọi phiên bản đều trong tương lai) và ngày của phiên bản mới nhất. */
export type CauHinhBeautiful = {
  ky: KyHoaDonBt | null;
  ky_moi_nhat: string | null;
  phi: PhienBanPhiBt | null;
  phi_moi_nhat: string | null;
  chiet_khau: PhienBanChietKhauBt | null;
  chiet_khau_moi_nhat: string | null;
  van_ban: VanBanBt[];
};

export type BodyKyHoaDon = {
  corporate_id: string; corporate_name?: string; effective_from: string; statement_day: number; invoice_days: number; due_days: number;
  hotel_date_basis?: NgayTinhKy; flight_date_basis?: NgayTinhKy; notes?: string; created_by?: string;
};
export type BodyGiaPhi = {
  corporate_id: string; effective_from?: string; fees?: DongPhiBt[]; rebate_groups?: NhomChietKhauBt[];
  documents?: { kind: 'contract' | 'appendix'; number?: string; effective_from: string; effective_to?: string; notes?: string }[];
  document_ids?: string[]; notes?: string; created_by?: string;
};
