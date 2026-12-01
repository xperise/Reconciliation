/**
 * Lấy statement từ Beautiful (Hotel, Flight, Be) rồi lọc theo corporate_id ngay trong bộ nhớ.
 * Nguồn: tài liệu "API dùng trong 4 trang Statement" (GET {VITE_CHAT_BOT_API_URL}/report/statement/...):
 *  - hotel:  booking_date_*, checkin_date_*, checkout_date_* (Unix giây) — chọn theo cấu hình từng khách; trường corporate_id
 *  - flight: booking_date_* hoặc departure_date_* (Unix giây), trường corporate_id
 *  - be:     booking_date_* (Unix giây), trường corporate_id
 * Không có tham số corporate_id ở server; lọc ở đây.
 */
export type DichVuStatement = 'hotel' | 'flight' | 'be';

const DUONG_DAN: Record<DichVuStatement, string> = {
  hotel: '/report/statement/hotel',
  flight: '/report/statement/flight',
  be: '/report/statement/transport',
};

export type KhoangNgay = { tu: number; den: number }; // Unix giây, bao gồm hai đầu

const NGAY = 24 * 3600;

/** Chia một kỳ thành các khoảng cố định (mặc định 1 ngày), để mỗi request ngắn và thử lại được từng khoảng. */
export function chiaKhoang(tu: number, den: number, buocGiay = NGAY): KhoangNgay[] {
  const ds: KhoangNgay[] = [];
  for (let t = tu; t <= den; t += buocGiay) ds.push({ tu: t, den: Math.min(t + buocGiay - 1, den) });
  return ds;
}

/** Chỉ giữ dòng thuộc công ty đã liên kết. Dòng khác bị bỏ, không giữ lại. */
export function locTheoCorporate<T extends { corporate_id?: string | null }>(rows: T[], corporateIds: Set<string>): T[] {
  return rows.filter((r) => !!r.corporate_id && corporateIds.has(r.corporate_id));
}

export type LoaiNgayLoc = 'booking' | 'checkin' | 'checkout' | 'departure';
/** Loại ngày mỗi dịch vụ hỗ trợ (theo tài liệu): khách sạn đặt / nhận / trả phòng; vé đặt / bay; Be chỉ ngày đặt. */
const NGAY_HO_TRO: Record<DichVuStatement, LoaiNgayLoc[]> = { hotel: ['booking', 'checkin', 'checkout'], flight: ['booking', 'departure'], be: ['booking'] };
const MAC_DINH_LOC: Record<DichVuStatement, LoaiNgayLoc> = { hotel: 'checkout', flight: 'booking', be: 'booking' };

/** Loại ngày dùng thật cho một dịch vụ: loại yêu cầu nếu dịch vụ hỗ trợ, không thì mặc định của dịch vụ. */
export function loaiNgayDung(dv: DichVuStatement, loai?: LoaiNgayLoc | null): LoaiNgayLoc {
  return loai && NGAY_HO_TRO[dv].includes(loai) ? loai : MAC_DINH_LOC[dv];
}

/**
 * Gọi một khoảng; lỗi hoặc quá thời gian thì ném lỗi để chỗ gọi quyết định thử lại.
 * `loaiNgay`: kỳ bảng kê tính theo ngày nào (theo cấu hình "Statement export mode" của khách trên admin).
 * Mặc định: khách sạn theo ngày trả phòng, vé theo ngày đặt.
 */
export async function layKhoang(dv: DichVuStatement, khoang: KhoangNgay, token: string, opts: { baseUrl: string; timeoutMs?: number; loaiNgay?: LoaiNgayLoc | null }): Promise<any[]> {
  const loai = loaiNgayDung(dv, opts.loaiNgay);
  const q = new URLSearchParams({ [`${loai}_date_start`]: String(khoang.tu), [`${loai}_date_end`]: String(khoang.den) });
  const r = await fetch(`${opts.baseUrl.replace(/\/$/, '')}${DUONG_DAN[dv]}?${q}`, {
    headers: { Authorization: token },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
  });
  if (r.status === 401) throw Object.assign(new Error('401'), { code: 401 });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j: any = await r.json();
  return Array.isArray(j?.data) ? j.data : [];
}

/** Thử lại có giới hạn, tăng dần; trả về kết quả hoặc ném lỗi sau số lần thử tối đa. */
export async function thuLai<T>(fn: () => Promise<T>, soLan = 3): Promise<T> {
  let loi: unknown;
  for (let i = 0; i < soLan; i++) {
    try { return await fn(); } catch (e) { loi = e; await new Promise((res) => setTimeout(res, 1000 * 2 ** i)); }
  }
  throw loi;
}
