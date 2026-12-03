import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { chayTrongToChuc } from '@/lib/tuan-thu/to-chuc-server';
import { dongBoKy } from '@/lib/tuan-thu/statement-sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Đồng bộ statement của kỳ vừa kết thúc cho mọi tổ chức. Chạy lúc 0h ngày 1 (giờ Việt Nam).
 * Có thể chỉ định kỳ bằng ?ky=YYYY-MM (ví dụ để bù kỳ cũ). Cần CRON_SECRET.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Không có quyền.' }, { status: 401 });
  const ghiDe = req.nextUrl.searchParams.get('ky');
  let ky = ghiDe;
  if (!ky) {
    const vn = new Date(Date.now() + 7 * 3600_000);
    if (vn.getUTCDate() !== 1) return NextResponse.json({ ok: true, bo_qua: 'Không phải ngày 1 (giờ Việt Nam).' });
    const truoc = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth() - 1, 1));
    ky = `${truoc.getUTCFullYear()}-${String(truoc.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (!/^\d{4}-\d{2}$/.test(ky)) return NextResponse.json({ error: 'ky phải có dạng YYYY-MM.' }, { status: 400 });
  const sb = supabaseAdmin();
  const { data: orgs } = await sb.from('tt_to_chuc').select('id, ten');
  const ketQua: any[] = [];
  for (const o of (orgs ?? []) as any[]) {
    try {
      const { data: hds } = await sb.from('tt_hop_dong').select('id, ma_khach, corporate_id').eq('org_id', o.id).eq('trang_thai', 'hieu_luc').not('corporate_id', 'is', null);
      const kq = await chayTrongToChuc(o.id, () => dongBoKy(o.id, ky, (hds ?? []) as any[]));
      ketQua.push({ to_chuc: o.ten, ...kq });
    } catch (e) {
      ketQua.push({ to_chuc: o.ten, loi: e instanceof Error ? e.message : String(e) });
    }
  }
  return NextResponse.json({ ok: true, ky, ketQua });
}
