/**
 * Lấy statement từ Beautiful (Hotel, Flight, Be) rồi lọc theo corporate_id ngay trong bộ nhớ.
 * Nguồn: tài liệu "API dùng trong 4 trang Statement" (GET {VITE_CHAT_BOT_API_URL}/report/statement/...):
 *  - hotel:  checkout_date_start/end (Unix giây) — kỳ bảng kê tính theo ngày checkout; trường corporate_id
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

/** Gọi một khoảng; lỗi hoặc quá thời gian thì ném lỗi để chỗ gọi quyết định thử lại. */
export async function layKhoang(dv: DichVuStatement, khoang: KhoangNgay, token: string, opts: { baseUrl: string; timeoutMs?: number; cacNgayLoc?: 'booking' }): Promise<any[]> {
  // Quy tắc theo dịch vụ: khách sạn lấy theo NGÀY CHECKOUT thuộc kỳ; vé máy bay lấy theo NGÀY BOOKING thuộc kỳ.
  // Tên tham số theo tài liệu "API dùng trong 4 trang Statement" (hotel: checkout_date_*; flight: booking_date_*).
  const q = dv === 'hotel'
    ? new URLSearchParams({ checkout_date_start: String(khoang.tu), checkout_date_end: String(khoang.den) })
    : new URLSearchParams({ booking_date_start: String(khoang.tu), booking_date_end: String(khoang.den) });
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
