import { NextResponse } from 'next/server';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { tokenAdmin, xoaTokenAdmin } from '@/lib/tuan-thu/admin-session';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Buoc = { ten: string; ok: boolean; chi_tiet: string };

/**
 * Kiểm tra từng kết nối với các dịch vụ bên ngoài, không ghi dữ liệu, không lộ giá trị bí mật.
 * Dành cho admin để tìm đúng biến môi trường hoặc tài khoản đang lỗi.
 */
export async function GET() {
  const n = await nguoiTT();
  if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return NextResponse.json({ ok: false, loi: 'Chỉ admin kiểm tra kết nối.' }, { status: 403 });
  const kq: Buoc[] = [];
  const bien = ['UTS_ACCOUNT_API_URL', 'UTS_ADMIN_SERVICE_EMAIL', 'UTS_ADMIN_SERVICE_PASSWORD', 'UTS_CORPORATE_API_URL', 'UTS_CHATBOT_API_URL'];
  for (const b of bien) kq.push({ ten: `Biến ${b}`, ok: !!process.env[b], chi_tiet: process.env[b] ? 'Đã đặt' : 'Chưa đặt' });

  // 1. Đăng nhập tài khoản dịch vụ
  let token: string | null = null;
  try { token = await tokenAdmin(); kq.push({ ten: 'Đăng nhập tài khoản dịch vụ', ok: true, chi_tiet: 'Lấy được token.' }); }
  catch (e) { kq.push({ ten: 'Đăng nhập tài khoản dịch vụ', ok: false, chi_tiet: e instanceof Error ? e.message : String(e) }); }

  // 2. Corporate API: truy vấn thật (corporate_statistics) — HTTP 200 chưa đủ, vì server trả 200 kèm {"reason":"unauthorized"} khi từ chối token
  const curl = process.env.UTS_CORPORATE_API_URL;
  if (curl && token) {
    try {
      const r = await fetch(curl, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: token }, body: JSON.stringify({ query: '{ corporate_statistics { total_corporate } }' }), signal: AbortSignal.timeout(20_000) });
      const j: any = await r.json().catch(() => null);
      const tong = j?.data?.corporate_statistics?.total_corporate;
      if (r.status === 401 || j?.reason === 'unauthorized') xoaTokenAdmin();
      kq.push({ ten: 'Corporate API', ok: r.ok && typeof tong === 'number',
        chi_tiet: typeof tong === 'number' ? `HTTP ${r.status} · admin có ${tong} công ty.`
          : `HTTP ${r.status}${j?.reason ? ` · ${j.reason}` : ''}${j?.errors?.length ? ` · ${j.errors[0].message}` : ''}` });
    } catch (e: any) {
      const ly = e?.cause?.code ?? e?.cause?.message ?? e?.name ?? 'không rõ';
      kq.push({ ten: 'Corporate API', ok: false, chi_tiet: `Không kết nối: ${ly}${ly === 'ENOTFOUND' ? ' (máy chủ không tồn tại; production đúng là https://api-corporate.uts.network/graphql/v1)' : ''}` });
    }
  }

  // 3. Chatbot report: một ngày gần đây, chỉ đọc
  const cb = process.env.UTS_CHATBOT_API_URL;
  if (cb && token) {
    const hom = Math.floor(Date.now() / 1000) - 86400;
    try {
      const r = await fetch(`${cb.replace(/\/$/, '')}/report/statement/hotel?booking_date_start=${hom - 86400}&booking_date_end=${hom}`, { headers: { Authorization: token }, signal: AbortSignal.timeout(30_000) });
      kq.push({ ten: 'Chatbot report (Beautiful)', ok: r.ok || r.status === 204, chi_tiet: `HTTP ${r.status}${r.status === 204 ? ' (không có dữ liệu ngày đó, bình thường)' : ''}` });
    } catch (e: any) {
      kq.push({ ten: 'Chatbot report (Beautiful)', ok: false, chi_tiet: `Không kết nối: ${e?.cause?.code ?? e?.cause?.message ?? e?.name ?? 'không rõ'}` });
    }
  }
  return NextResponse.json({ ok: kq.every((x) => x.ok), kq });
}
