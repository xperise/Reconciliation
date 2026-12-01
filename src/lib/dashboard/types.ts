// Kiểu dữ liệu dòng trong các bảng fin_* (tiền: VND nguyên, tỷ lệ: thập phân)
export interface Customer { ma_kh: string; ten_kh: string; ten_viet_tat: string | null; nhom: string; pm: string | null; sales: string | null; credit_term: number | null; ma_he_thong?: string | null }
export interface Supplier { ma_ncc: string; ten_ncc: string; nganh: string; payment_term: number; partnership: string | null }
export interface Staff { ho_ten: string; team: string; truc: string | null; tl_pool_gmv: number | null; tl_pool_hd: number | null; tl_partnership: number | null }
export interface PmAlloc { nhom: string; pm: string; so_khach: number }
export interface Target {
  ky: string; gmv_hotel: number | null; gmv_flight: number | null; gmv_n2: number | null; gmv_n3: number | null; gmv_n4: number | null; gmv_n5: number | null;
  gmv_saas_t: number | null; gmv_saas_m: number | null; gmv_fnb: number | null;
  kh_n1: number | null; kh_n2: number | null; kh_n3: number | null; kh_n4: number | null; kh_n5: number | null; opex_budget: number | null;
}
export interface GmvRow { ky: string; ma_kh: string; ma_ncc: string | null; dich_vu: string; gmv: number; gia_von: number; chiet_khau: number | null;
  /** Ngày phát sinh (yyyy-mm-dd) nếu nguồn có số theo ngày; không có = chỉ có số cả tháng */
  ngay?: string | null;
  /** Phần GMV đã có giá vốn (dựng từ bảng kê + đối soát NCC); null = toàn bộ GMV đã có giá vốn */
  gmv_co_gv?: number | null;
  /** 'bk' = dựng từ bảng kê khách hàng */
  nguon?: string | null;
  /** Dòng nhập tay trên web (không có trong file) */
  tay?: boolean }
export interface ArRow { ma_kh: string; ky: string; so_ct: string | null; ngay_gui_bk: string | null; /** phải thu lấy theo GMV bảng kê (đã quy theo kỳ) */ theoGmv?: boolean; /** đã gửi bảng kê (có thể chưa có ngày) */ daGui?: boolean; ngay_hd: string | null; ngay_den_han: string; so_tien: number; da_thu: number | null; ngay_thu_du: string | null; ngay_thu_gan_nhat: string | null;
  /** Nguồn của dòng: file template, sửa tay trên web, hay lấy từ app Reconciliation */
  nguonBK?: "file" | "web" | "recon"; suaTay?: boolean; ghi_chu?: string | null;
  /** Dòng này đang nhận số sửa ở mức KỲ (không phải sửa riêng từng hóa đơn) */
  suaKy?: boolean;
  /** Dòng do người dùng thêm trên web, file không có */
  tuTao?: boolean }
export interface ApRow { ma_ncc: string; ky: string | null; so_ct: string | null; ngay_hd: string; ngay_den_han: string; so_tien: number; da_tra: number | null; ngay_tra: string | null; suaTay?: boolean; suaKy?: boolean; ghi_chu?: string | null; tuTao?: boolean }
export interface CashRow { ky_nua_thang: string; khoan_muc: string; ke_hoach: number | null; thuc_hien: number | null }
export interface OpexRow { ky: string; khoan_muc: string; so_tien: number }
export interface Contract { ma_kh: string; nhom: string; sales: string; ngay_ky: string; so_user: number | null }
export interface UploadLog { id: number; file_name: string | null; uploaded_at: string; summary: Record<string, unknown> | null }
export interface Snapshot { ky: string; data: Record<string, unknown>; locked_at: string; note: string | null }
/** Một ô đã sửa tay trên web — đắp lên dòng gốc đọc từ file template */
export interface ArEdit {
  ma_kh: string; ky: string; so_ct: string;
  ngay_gui_bk: string | null; ngay_hd: string | null; ngay_den_han: string | null;
  so_tien: number | null; da_thu: number | null; ngay_thu_du: string | null; ngay_thu_gan_nhat: string | null;
  ghi_chu: string | null; tu_tao: boolean; xoa: boolean; updated_by: string | null; updated_at: string;
  /** Đã gửi bảng kê nhưng chưa nhập ngày gửi */
  da_gui_bk?: boolean;
}
export interface ApEdit {
  ma_ncc: string; ky: string; so_ct: string;
  ngay_hd: string | null; ngay_den_han: string | null;
  so_tien: number | null; da_tra: number | null; ngay_tra: string | null;
  ghi_chu: string | null; tu_tao: boolean; xoa: boolean; updated_by: string | null; updated_at: string;
}
/** Một ô số tổng nhập thẳng trên dashboard, đắp lên số đọc từ file template */
export interface ManualRow { nhom: "target" | "gmv" | "gmvkh" | "opex" | "cash" | "cfg"; ky: string; khoa: string; gia_tri: number | null; ghi_chu: string | null; updated_by: string | null; updated_at: string }

/** Tiến độ bảng kê lấy từ app Reconciliation (bảng tracking), khóa "maKH|kỳ" */
export interface BangKe { gui: string | null; chot: string | null; status: string | null; nhom: string }

/** Giao dịch Mobility đã gộp theo ngày × doanh nghiệp × đơn vị cung cấp: [ngày, mã DN, đơn vị, GMV, số giao dịch] */
/** [ngày, mã DN, đơn vị, GMV, số chuyến, GMV các chuyến ≥ 700k (cho rule SGS)] */
export type MobDay = [string, string, string, number, number, number?];
export interface MobAgg { rows: MobDay[]; names: Record<string, string>; units: string[]; updated_at: string | null;
  /** loại chiết khấu khách theo Master data MLX: mã HĐ → {r: loai_ck, p: % chiết khấu cũ} */
  ck?: Record<string, { r: string; p: number }>;
  /** Kế hoạch theo ngày của tab Mobility (đã thay theo lộ trình): [ngày, GMV, DN active 30 ngày] */
  plan?: [string, number, number][] }

/** Tổng hợp file nguồn đã nạp (fin_src_kh, fin_src_ncc) */
export interface SrcKhSum { loai: string; ky: string; n: number; gmv: number; from: string; to: string; at: string }
export interface SrcNccSum { ncc: string | null; nganh: string | null; ky: string | null; khop: string | null; n: number; bang_ke: number; ledger: number; at: string; file: string }
export interface SrcSum { kh: SrcKhSum[]; ncc: SrcNccSum[] }

/** Theo dõi xử lý cảnh báo — người nhận việc, hạn, hành động, trạng thái */
export interface AlertAction { id: string; ky: string; pic: string | null; han_xu_ly: string | null; hanh_dong: string | null; trang_thai: string; updated_at: string }

export interface DataSet {
  params: Record<string, string>;
  customers: Customer[]; suppliers: Supplier[]; staff: Staff[]; alloc: PmAlloc[]; targets: Target[];
  gmv: GmvRow[]; ar: ArRow[]; ap: ApRow[]; cash: CashRow[]; opex: OpexRow[]; contracts: Contract[];
  uploads: UploadLog[]; snapshots: Snapshot[]; alertActions: AlertAction[];
  arEdits: ArEdit[]; apEdits: ApEdit[]; manual: ManualRow[]; bangKe: Record<string, BangKe>;
  /** GMV Mobility gộp từ giao dịch ở tab Mobility (dashboard XPAY) */
  mob?: MobAgg | null;
  /** Nhóm đối soát (Master Data) của từng khách Travel: mã KH → nhóm. Tổng quan / Travel & SaaS hiển thị theo nhóm */
  grp?: Record<string, { k: string; ten: string; pm: string | null }>;
  /** Tên gọi khác → mã KH (Master Data "Tên gọi khác" + mặc định) — dùng khi đọc sổ phải thu */
  alias?: Record<string, string>;
  /** GMV theo chuyến đi: [kỳ tính, mã KH, Trip ID, mảng, GMV, ngày giao dịch đầu] — từ bảng kê (Trip ID), sau khi dựng lại */
  trips?: [string, string, string, string, number, string][] | null;
  /** Dòng hoàn / hủy: [kỳ tính, mã KH, mảng, NCC, số dòng GMV âm, tổng GMV âm, số dòng hủy (GMV ≥ 0), tổng GMV hủy, giá vốn các dòng này, số dòng chưa có giá vốn] */
  hoanhuy?: [string, string, string, string, number, number, number, number, number, number][] | null;
  /** Chiết khấu khách hàng Travel trên bảng kê (cột "Tổng tiền chiết khấu"): [kỳ tính, ngày, mã KH, chiết khấu, mảng hotel|flight] — đọc thẳng fin_src_kh,
   *  dùng khi fin_gmv.chiet_khau của kỳ đó chưa có (chưa dựng lại GMV sau khi thêm cột) */
  ckKh?: [string, string, string, number, string?][] | null;
  /** Chỉ một mảng (tab Accommodation / Flight của Travel & SaaS) — dùng cho kế hoạch của mảng đó */
  dvOnly?: "Hotel" | "Flight";
  /** File nguồn đã nạp: bảng kê khách hàng & đối soát NCC (tổng hợp) */
  src?: SrcSum | null;
  me?: { email: string; role: string; canEdit: boolean };
}

export type Row = Record<string, string | number | null>;
