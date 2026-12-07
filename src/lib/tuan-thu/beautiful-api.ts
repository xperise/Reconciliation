import { tokenAdmin, xoaTokenAdmin } from './admin-session';

/**
 * Điều khoản doanh nghiệp trên Beautiful (chat-bot, tag Ledger). Thay Google Sheet "KPI + Statement" từ 07/12/2026.
 * Nguồn: tài liệu "Điều khoản doanh nghiệp API (chat-bot)".
 *  - Kỳ & hoá đơn: GET/POST /ledger/corporate-terms.
 *  - Phí dịch vụ, chiết khấu theo mức chi tiêu, văn bản căn cứ: GET/POST /ledger/corporate-pricing.
 *  - Chỉ thêm, không sửa, không xoá: muốn đổi thì thêm phiên bản mới (effective_from phải sau phiên bản mới nhất cùng loại).
 *  - Tỷ lệ là phân số (0,08 = 8%), tiền là VND nguyên. Body snake_case; response camelCase, riêng jsonb (fees, groups) snake_case.
 *  - Xác thực: header Authorization = access token Xperise của tài khoản có is_admin (dùng chung phiên dịch vụ admin).
 * Địa chỉ gốc: biến UTS_BEAUTIFUL_API_URL (phần đứng trước /ledger/…, không có dấu / cuối).
 */
export const BEAUTIFUL_API_URL_ENV = 'UTS_BEAUTIFUL_API_URL';

import type { CauHinhBeautiful, KyHoaDonBt, PhienBanPhiBt, PhienBanChietKhauBt, VanBanBt, BodyKyHoaDon, BodyGiaPhi } from './beautiful-kieu';
export * from './beautiful-kieu';

function goc(): string {
  const u = process.env[BEAUTIFUL_API_URL_ENV];
  if (!u) throw new Error(`Thiếu ${BEAUTIFUL_API_URL_ENV} (địa chỉ gốc của Beautiful, phần đứng trước /ledger/…).`);
  return u.replace(/\/+$/, '');
}

/** Lỗi 400 của API: message là chuỗi (nghiệp vụ) hoặc mảng chuỗi (kiểu dữ liệu). Hiện nguyên văn. */
function chuLoi(j: any, status: number): string {
  const m = j?.message;
  if (Array.isArray(m)) return m.join('; ');
  if (typeof m === 'string' && m) return m;
  return `HTTP ${status}`;
}

async function goi<T>(method: 'GET' | 'POST', duong: string, body?: unknown): Promise<T> {
  const url = `${goc()}${duong}`;
  for (let lan = 0; lan < 2; lan++) {
    const token = await tokenAdmin();
    let r: Response;
    try {
      r = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json', Authorization: token },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
        cache: 'no-store',
      });
    } catch (e: any) {
      const ly = e?.cause?.code ?? e?.cause?.message ?? e?.name ?? 'không rõ';
      const may = (() => { try { return new URL(url).host; } catch { return 'địa chỉ không hợp lệ'; } })();
      throw new Error(`Không kết nối được tới Beautiful (${may}): ${ly}. Kiểm tra ${BEAUTIFUL_API_URL_ENV}.`);
    }
    const j: any = await r.json().catch(() => null);
    // Token hết hạn hoặc sai: 401/403 → đăng nhập lại một lần. Lần hai vẫn 403 = tài khoản dịch vụ không có is_admin
    if ((r.status === 401 || r.status === 403) && lan === 0) { xoaTokenAdmin(); continue; }
    if (r.status === 401 || r.status === 403) throw new Error('Beautiful từ chối (403): tài khoản dịch vụ cần is_admin = true và token đúng môi trường.');
    if (r.status === 404) throw Object.assign(new Error(chuLoi(j, 404)), { status: 404 });
    if (!r.ok) throw new Error(`Beautiful: ${chuLoi(j, r.status)}`);
    return j as T;
  }
  throw new Error('Beautiful: không xác thực được.');
}

/** Phiên bản dùng để so: đang hiệu lực; không có thì phiên bản đầu (mọi phiên bản đều trong tương lai). */
function chonPhienBan<T extends { effectiveFrom: string; isCurrent?: boolean }>(ds: T[]): T | null {
  if (!ds.length) return null;
  return ds.find((x) => x.isCurrent) ?? [...ds].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0];
}
const moiNhat = (ds: { effectiveFrom: string }[]) => (ds.length ? ds.map((x) => x.effectiveFrom).sort().pop()! : null);

export async function cauHinhBeautiful(corporateId: string): Promise<CauHinhBeautiful> {
  const q = `corporate_id=${encodeURIComponent(corporateId)}`;
  const [terms, pricing] = await Promise.all([
    goi<KyHoaDonBt[]>('GET', `/ledger/corporate-terms?${q}`),
    goi<{ fees: (PhienBanPhiBt & { corporateId: string })[]; rebates: (PhienBanChietKhauBt & { corporateId: string })[]; documents: (VanBanBt & { corporateId: string })[] }>('GET', `/ledger/corporate-pricing?${q}`),
  ]);
  const cua = <T extends { corporateId?: string }>(ds: T[] | undefined) => (ds ?? []).filter((x) => !x.corporateId || x.corporateId === corporateId);
  const t = (terms ?? []).filter((x: any) => !x.corporateId || x.corporateId === corporateId);
  const f = cua(pricing?.fees), r = cua(pricing?.rebates);
  return {
    ky: chonPhienBan(t), ky_moi_nhat: moiNhat(t),
    phi: chonPhienBan(f), phi_moi_nhat: moiNhat(f),
    chiet_khau: chonPhienBan(r), chiet_khau_moi_nhat: moiNhat(r),
    van_ban: cua(pricing?.documents),
  };
}

/** Thêm phiên bản kỳ & hoá đơn. */
export async function themKyHoaDon(body: BodyKyHoaDon): Promise<KyHoaDonBt> {
  return goi<KyHoaDonBt>('POST', '/ledger/corporate-terms', body);
}

/** Thêm văn bản, phiên bản phí và/hoặc chiết khấu trong một transaction. */
export async function themGiaPhi(body: BodyGiaPhi): Promise<{ fees: PhienBanPhiBt | null; rebates: PhienBanChietKhauBt | null; documents: VanBanBt[] }> {
  return goi('POST', '/ledger/corporate-pricing', body);
}
