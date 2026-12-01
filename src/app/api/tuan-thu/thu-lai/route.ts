import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { thuLaiKyDv, taoLaiRawLanChay } from '@/lib/tuan-thu/statement-sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Thử lại các khoảng ngày lỗi của kỳ bảng kê, rồi làm lại lần chạy nếu còn ở bước kế toán. */
export async function POST(req: NextRequest) {
  try {
    const n = await nguoiTT();
    if (!n) return NextResponse.json({ ok: false, loi: 'Chưa có quyền Tuân thủ.' }, { status: 403 });
    const body = (await req.json().catch(() => ({}))) as { lan_chay_id?: string; dich_vu?: string };
    const org = await toChucHienTai();
    const sb = supabaseAdmin();
    const { data: lc } = await sb.from('tt_lan_chay').select('id, thang').eq('org_id', org).eq('id', body.lan_chay_id ?? '').maybeSingle();
    if (!lc) return NextResponse.json({ ok: false, loi: 'Không tìm thấy lần chạy.' }, { status: 404 });
    if (!n.laAdmin && !coQuyen(n, 'quan_tri') && n.phong_ban !== 'ke_toan') return NextResponse.json({ ok: false, loi: 'Chỉ admin hoặc phòng Kế toán thử lại dữ liệu.' }, { status: 403 });
    const dvs = (body.dich_vu === 'hotel' || body.dich_vu === 'flight') ? [body.dich_vu] : ['hotel', 'flight'];
    const kq: Record<string, unknown> = {};
    for (const dv of dvs) kq[dv] = await thuLaiKyDv(org, lc.thang, dv as 'hotel' | 'flight');
    let lamLai: { so_dong: number } | null = null, loiLamLai: string | null = null;
    try { lamLai = await taoLaiRawLanChay(org, lc.id); }
    catch (e) { loiLamLai = e instanceof Error ? e.message : String(e); }
    return NextResponse.json({ ok: true, ...kq, lam_lai: lamLai, loi_lam_lai: loiLamLai });
  } catch (e) {
    return NextResponse.json({ ok: false, loi: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
