import { NextRequest, NextResponse } from 'next/server';
import { dongBoMasterDataMlx } from '@/lib/mlx/admin-sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Đồng bộ master data MLX từ admin. Vercel Cron gọi hàng ngày; cần CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Không có quyền.' }, { status: 401 });
  try {
    const kq = await dongBoMasterDataMlx();
    return NextResponse.json({ ok: true, ...kq });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
