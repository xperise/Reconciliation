/**
 * Lịch sử thay đổi của một hợp đồng: gom nhiều nguồn thành một dòng thời gian, mỗi mục có chi tiết trước / sau.
 * Lõi thuần (không gọi DB) để kiểm thử được; trang hợp đồng đọc dữ liệu rồi gọi các hàm ở đây.
 */

export type DongKhac = { duong_dan: string; cu: unknown; moi: unknown };
export type MucLichSu = {
  luc: string;
  loai: 'tham_so' | 'phien_ban' | 'sua_doi' | 'de_xuat' | 'quy_tac' | 'hop_dong' | 'cau_hinh';
  tieuDe: string;
  nguoi: string | null;
  ghiChu?: string | null;
  khac: DongKhac[];
};

export const TEN_LOAI_LICH_SU: Record<MucLichSu['loai'], string> = {
  tham_so: 'Tham số bản nháp',
  phien_ban: 'Phiên bản tham số',
  sua_doi: 'Sửa đổi quy tắc',
  de_xuat: 'Đề xuất sửa quy tắc',
  quy_tac: 'Quy tắc',
  hop_dong: 'Hợp đồng',
  cau_hinh: 'Cấu hình duyệt',
};

const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Trải phẳng JSON thành { "a.b[0].c": giá trị }. Mảng giá trị đơn giữ nguyên một ô để dễ đọc. */
export function traiPhang(v: unknown, goc = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (laObj(v)) {
    const keys = Object.keys(v);
    if (!keys.length && goc) out[goc] = {};
    for (const k of keys) traiPhang(v[k], goc ? `${goc}.${k}` : k, out);
  } else if (Array.isArray(v) && v.some((x) => laObj(x) || Array.isArray(x))) {
    if (!v.length && goc) out[goc] = [];
    v.forEach((x, i) => traiPhang(x, `${goc}[${i}]`, out));
  } else if (goc) out[goc] = v;
  return out;
}

/** Các trường khác nhau giữa hai giá trị JSON (thêm, bỏ, đổi), sắp theo đường dẫn. */
export function soSanhJson(cu: unknown, moi: unknown): DongKhac[] {
  if (!laObj(cu) && !Array.isArray(cu) && !laObj(moi) && !Array.isArray(moi)) {
    return giongNhau(cu, moi) ? [] : [{ duong_dan: '', cu: cu ?? null, moi: moi ?? null }];
  }
  const a = traiPhang(cu ?? {}), b = traiPhang(moi ?? {});
  const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)])).sort();
  return keys.filter((k) => !giongNhau(a[k], b[k])).map((k) => ({ duong_dan: k, cu: k in a ? a[k] : null, moi: k in b ? b[k] : null }));
}

function giongNhau(x: unknown, y: unknown): boolean {
  return JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
}

/** Hiển thị một giá trị ngắn gọn bằng chữ. */
export function hienGiaTri(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return v.toLocaleString('vi-VN');
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}

/** Phiên bản tham số: mỗi bản so với bản trước nó. Đầu vào sắp bất kỳ; bản đầu tiên so với rỗng. */
export function lichSuPhienBan(ds: { phien_ban: number; tham_so: unknown; hieu_luc_tu?: string | null; ghi_chu?: string | null; created_at?: string | null }[]): MucLichSu[] {
  const sap = [...ds].sort((a, b) => a.phien_ban - b.phien_ban);
  return sap.map((p, i) => ({
    luc: p.created_at ?? '',
    loai: 'phien_ban' as const,
    tieuDe: `Phiên bản tham số v${p.phien_ban}${p.hieu_luc_tu ? ` · hiệu lực từ ${p.hieu_luc_tu}` : ''}`,
    nguoi: null,
    ghiChu: p.ghi_chu ?? null,
    khac: soSanhJson(i ? sap[i - 1].tham_so : {}, p.tham_so),
  }));
}

const TEN_HANH_DONG: Record<string, string> = {
  'tuan_thu.tao_hop_dong': 'Tạo hợp đồng',
  'tuan_thu.tao_hop_dong_tu_admin': 'Tạo hợp đồng từ admin',
  'tuan_thu.kich_hoat_hop_dong': 'Kích hoạt hợp đồng',
  'tuan_thu.ngung_ky_hop_dong': 'Ngừng kỳ hợp đồng',
  'tuan_thu.sua_tham_so_nhap': 'Sửa tham số bản nháp',
  'tuan_thu.doi_ma_khach': 'Đổi mã khách',
  'tuan_thu.lien_ket_corporate_id': 'Liên kết corporate_id',
  'tuan_thu.them_phap_nhan': 'Thêm pháp nhân',
  'tuan_thu.chot_tat_ca': 'Chốt tất cả quy tắc của phòng',
  'tuan_thu.sua_quy_tac': 'Sửa quy tắc trực tiếp',
  'tuan_thu.xoa_quy_tac': 'Xoá quy tắc',
  'tuan_thu.de_xuat_sua_quy_tac': 'Gửi đề xuất sửa quy tắc',
  'tuan_thu.de_xuat_sua_doi': 'Gửi đề xuất đổi tham số',
  'tuan_thu.sua_truc_tiep': 'Đổi tham số áp dụng ngay (không cần duyệt)',
  'tuan_thu.sua_doi_dong_y': 'Đồng ý sửa đổi',
  'tuan_thu.sua_doi_khong_dong_y': 'Không đồng ý sửa đổi',
  'tuan_thu.luu_chuoi_doi_tham_so_khach': 'Lưu chuỗi duyệt đổi tham số riêng',
  'tuan_thu.xoa_chuoi_doi_tham_so_khach': 'Bỏ chuỗi duyệt đổi tham số riêng',
  'tuan_thu.luu_duyet_bang_ke_khach': 'Lưu chuỗi duyệt bảng kê riêng',
  'tuan_thu.xoa_duyet_bang_ke_khach': 'Bỏ chuỗi duyệt bảng kê riêng',
  'tuan_thu.gop_quy_tac_chung': 'Gộp quy tắc vào bản chung',
  'tuan_thu.giu_rieng_quy_tac': 'Giữ quy tắc riêng (khác bản chung)',
  'tuan_thu.doi_chieu_chung': 'Đối chiếu thông tin chung',
};

/** Tên dễ đọc của một hành động audit; không có trong bảng thì trả mã gốc bỏ tiền tố. */
export function tenHanhDong(action: string): string {
  return TEN_HANH_DONG[action] ?? action.replace(/^tuan_thu\./, '').replace(/[._]/g, ' ');
}

/** Một dòng audit_log thành mục lịch sử: chi tiết là phần khác giữa before_data và after_data. */
export function tuAudit(a: { created_at: string; action: string; entity: string | null; actor_email: string | null; before_data: unknown; after_data: unknown; note?: string | null }): MucLichSu {
  const loai: MucLichSu['loai'] = a.entity === 'tt_quy_tac' ? 'quy_tac' : a.entity === 'tt_sua_doi' ? 'sua_doi'
    : a.entity === 'tt_quorum_loai_khach' || a.entity === 'tt_buoc_quy_trinh_khach' ? 'cau_hinh' : 'hop_dong';
  const truoc = a.before_data ?? null, sau = a.after_data ?? null;
  return {
    luc: a.created_at, loai, tieuDe: tenHanhDong(a.action), nguoi: a.actor_email, ghiChu: a.note ?? null,
    khac: truoc === null && sau === null ? [] : truoc === null ? soSanhJson({}, sau) : soSanhJson(truoc, sau),
  };
}

/** Gộp và sắp mới nhất trước. Mục không có thời điểm xuống cuối. */
export function gopLichSu(...nhom: MucLichSu[][]): MucLichSu[] {
  return nhom.flat().sort((a, b) => (b.luc || '').localeCompare(a.luc || ''));
}
