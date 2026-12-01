import { createHash } from 'crypto';

/**
 * Phiên dịch vụ để system t gọi API admin (không dùng cookie người dùng).
 * Đăng nhập bằng tài khoản dịch vụ trong biến môi trường; mật khẩu được băm MD5 đúng như trang đăng nhập admin.
 * Nguồn: tài liệu "Báo cáo luồng đăng nhập Admin", trang 2–3 (POST /api/v1/user/session/new, email + password MD5).
 * Header Authorization gửi token trực tiếp, không có tiền tố Bearer.
 */
type Phien = { access_token: string; renewal_token?: string; het_han: number };
let cache: Phien | null = null;

function accountApi(): string {
  const u = process.env.UTS_ACCOUNT_API_URL;
  if (!u) throw new Error('Thiếu UTS_ACCOUNT_API_URL (ví dụ https://api-staging.uts.network).');
  return u.replace(/\/$/, '');
}

async function dangNhap(): Promise<Phien> {
  const email = process.env.UTS_ADMIN_SERVICE_EMAIL;
  const pass = process.env.UTS_ADMIN_SERVICE_PASSWORD;
  if (!email || !pass) throw new Error('Thiếu UTS_ADMIN_SERVICE_EMAIL hoặc UTS_ADMIN_SERVICE_PASSWORD.');
  const md5 = createHash('md5').update(pass).digest('hex');
  const r = await fetch(`${accountApi()}/api/v1/user/session/new`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: md5 }),
    signal: AbortSignal.timeout(20_000),
  });
  const j: any = await r.json().catch(() => null);
  if (!r.ok || !j?.access_token) throw new Error(`Đăng nhập dịch vụ admin thất bại: ${j?.error ?? j?.code ?? `HTTP ${r.status}`}`);
  // Làm mới sau 25 phút (theo tài liệu); hạn thật do server quyết
  return { access_token: j.access_token, renewal_token: j.renewal_token, het_han: Date.now() + 25 * 60_000 };
}

/** Token dùng cho mọi lời gọi API admin. Tự đăng nhập lại khi hết chu kỳ 25 phút. */
export async function tokenAdmin(): Promise<string> {
  if (cache && cache.het_han > Date.now()) return cache.access_token;
  cache = await dangNhap();
  return cache.access_token;
}

/** Xoá token đang nhớ (dùng khi server trả 401). */
export function xoaTokenAdmin() { cache = null; }
