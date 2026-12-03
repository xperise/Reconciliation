import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { chayTrongToChuc } from '@/lib/tuan-thu/to-chuc-server';
import { quetKhachMoi } from '@/lib/tuan-thu/khach-tu-admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Mỗi ngày: tìm công ty đã duyệt trên admin mà tổ chức chưa có, tạo hợp đồng nháp (tối đa 5 công ty mỗi lần). */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Không có quyền.' }, { status: 401 });
  const sb = supabaseAdmin();
  const { data: orgs } = await sb.from('tt_to_chuc').select('id, ten');
  const kq: any[] = [];
  for (const o of (orgs ?? []) as any[]) {
    try { kq.push({ to_chuc: o.ten, ...(await chayTrongToChuc(o.id, () => quetKhachMoi(o.id))) }); }
    catch (e) { kq.push({ to_chuc: o.ten, loi: e instanceof Error ? e.message : String(e) }); }
  }
  return NextResponse.json({ ok: true, kq });
}
