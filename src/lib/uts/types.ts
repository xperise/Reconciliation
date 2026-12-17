/**
 * Mã role (phòng ban). Là chuỗi, lấy từ cấu hình tt_role; mã phải ở dạng chuẩn (xem chuanHoaMa trong cau-hinh.ts).
 * Các mã mặc định: ke_toan, supply, demand, ceo.
 */
export type PhongBan = string;
/** Kiểu dữ liệu dùng chung cho luồng tuân thủ bảng kê. */
export type MucDo = 'chan_gui' | 'giai_trinh' | 'theo_doi';
export type LoaiDichVu = 'khach_san' | 've_may_bay';

/** Tên hiển thị mặc định của các role mặc định. Role khác lấy tên từ cấu hình. */
export const TEN_PHONG_BAN: Record<string, string> = {
  ke_toan: 'Kế toán', supply: 'Supply', demand: 'Demand', ceo: 'CEO',
};
export const TEN_MUC_DO: Record<MucDo, string> = {
  chan_gui: 'Chặn gửi', giai_trinh: 'Giải trình', theo_doi: 'Theo dõi',
};
export const TEN_DICH_VU: Record<LoaiDichVu, string> = {
  khach_san: 'Khách sạn', ve_may_bay: 'Vé máy bay',
};

/** Một dòng raw: giữ nguyên tên cột như file raw, số đã được chuẩn hoá. */
export interface DongRaw {
  loai: LoaiDichVu;
  /** Số dòng trong file raw (để kế toán tra lại) */
  dong: number;
  v: Record<string, any>;
}

export interface CanhBao {
  ma_quy_tac: string;
  phong_ban: PhongBan;
  muc_do: MucDo;
  loai?: LoaiDichVu;
  dong: number[];
  noi_dung: string;
  so_tien?: number;
}

export interface ThayDoi {
  ma_quy_tac: string;
  loai: LoaiDichVu;
  dong: number;
  ma_giao_dich: string;
  cot: string;
  truoc: number;
  sau: number;
}

/** Một bậc chiết khấu: tổng giá trị dịch vụ trong tháng (chưa VAT) từ `tu` đến dưới `den` (null = không giới hạn) thì áp tỷ lệ `ty` (0,01 = 1%). */
export interface BacChietKhau { tu: number; den: number | null; ty: number }

/**
 * Một nhóm phí vé máy bay theo hành trình, tính đ/vé/lượt (chưa VAT).
 * noi_dia: true = vé nội địa. tu_khoa: địa danh nhận diện nhóm quốc tế (không dấu, không phân biệt hoa thường).
 * Nhóm không có tu_khoa và không noi_dia là nhóm mặc định cho quốc tế còn lại.
 */
export interface NhomPhiVe { ten: string; noi_dia?: boolean; tu_khoa?: string[]; phi: number }

/** Tham số hợp đồng của một khách, sinh ra từ bộ quy tắc đã chốt. */
export interface ThamSoHopDong {
  ma_khach: string;
  so_hop_dong: string;
  ty_le_chiet_khau: Record<LoaiDichVu, number>;
  phi_dich_vu: Record<LoaiDichVu, number>;
  ky: { kieu: 'thang' } | { kieu: 'hai_dot'; ngay_cat: number };
  tai_khoan: { so: string; ngan_hang: string };
  ben_ban: { ten: string; mst: string; dia_chi: string; dien_thoai: string };
  ben_mua: { ten: string; mst: string; dia_chi: string; dien_thoai: string };
  han_muc_thang: number;
  /** Chiết khấu theo bậc (tổng tháng). Không có bậc thì dùng ty_le_chiet_khau phẳng. */
  bac_chiet_khau?: Partial<Record<LoaiDichVu, BacChietKhau[]>>;
  /**
   * Mức chi tiêu để xét bậc: 'tung_dich_vu' (mặc định) = tổng của từng dịch vụ, khi hợp đồng tách mốc theo dịch vụ;
   * 'tong' = tổng chi tiêu mọi dịch vụ, khi hợp đồng ghi chung. Dòng âm (huỷ, đổi, hoàn vé) được cộng vào tổng.
   */
  co_so_bac_chiet_khau?: 'tung_dich_vu' | 'tong';
  /** Phí vé máy bay theo nhóm hành trình. Không có thì dùng phi_dich_vu.ve_may_bay phẳng. */
  phi_ve_theo_nhom?: NhomPhiVe[];
  /** Định mức tiền phòng/đêm (đã gồm thuế) theo nhóm đối tượng: [nhóm I-II, nhóm III]; null = phòng Suite */
  dinh_muc_phong: { nhom: string; tu_khoa: string[]; muc: [number, number] | null }[];
  /** Từ khóa địa danh (không dấu) nhận diện địa bàn nhóm I–II theo PL2b; không khớp = coi là nhóm III */
  dia_ban_nhom_1_2: string[];
  /** Hiển thị trạng thái raw trên bảng kê gửi khách */
  ten_trang_thai: Record<string, string>;
}
