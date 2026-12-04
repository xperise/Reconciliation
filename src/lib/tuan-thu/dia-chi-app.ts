import { headers } from 'next/headers';

/**
 * Địa chỉ gốc của ứng dụng cho đường dẫn trong email: `NEXT_PUBLIC_APP_URL`; chưa đặt thì lấy từ request đang chạy
 * (server action / trang). Ngoài request (cron) mà chưa đặt biến → chuỗi rỗng (đường dẫn tương đối, như trước).
 */
export function diaChiApp(): string {
  const env = (process.env.NEXT_PUBLIC_APP_URL ?? '').trim().replace(/\/$/, '');
  if (env) return env;
  try {
    const h = headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    if (!host) return '';
    return `${h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
  } catch { return ''; }
}

/** Ghi lỗi gửi email ra log (thay cho nuốt lỗi im lặng) để biết vì sao người nhận không có thư. */
export const ghiLoiEmail = (noi: string) => (e: unknown) => { console.error(`[tuan-thu email] ${noi}:`, e instanceof Error ? e.message : e); };
