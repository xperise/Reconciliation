import { NextResponse } from 'next/server';
import { nguoiTT } from '@/lib/tuan-thu/db';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { cauHinhAdmin } from '@/lib/tuan-thu/corporate-api';
import { cauHinhSheet } from '@/lib/tuan-thu/sheet-cau-hinh';
import { lapKeHoach } from '@/lib/tuan-thu/ke-hoach-cau-hinh';
import { taoExcelKeHoach } from '@/lib/tuan-thu/ke-hoach-excel';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Tải file Excel kế hoạch cấu hình (Quy trình A) của một hợp đồng: CHỈ ĐỌC, không ghi gì lên Admin hay Sheet.
 * Tab statement / rebate / transportation_rebate / statement_date: đúng tiêu đề và công thức của sheet thật, để dán vào BẢN SAO sheet kiểm tra.
 * GET /api/tuan-thu/ke-hoach-cau-hinh?hd=<id hợp đồng>
 */
export async function GET(req: Request) {
  const n = await nguoiTT();
  if (!n) return NextResponse.json({ ok: false, loi: 'Cần đăng nhập.' }, { status: 401 });
  const hdId = new URL(req.url).searchParams.get('hd');
  if (!hdId) return NextResponse.json({ ok: false, loi: 'Thiếu mã hợp đồng.' }, { status: 400 });
  const org = await toChucHienTai();
  const sb = supabaseAdmin();
  const { data: hd } = await sb.from('tt_hop_dong').select('id, ma_khach, ten_khach, so_hop_dong, ngay_ky, hieu_luc_tu, corporate_id').eq('org_id', org).eq('id', hdId).maybeSingle();
  if (!hd) return NextResponse.json({ ok: false, loi: 'Không tìm thấy hợp đồng.' }, { status: 404 });
  const { data: bo } = await sb.from('tt_bo_quy_tac').select('tham_so').eq('org_id', org).eq('hop_dong_id', hdId).order('phien_ban', { ascending: false }).limit(1);
  const ts = (bo ?? [])[0]?.tham_so;
  if (!ts) return NextResponse.json({ ok: false, loi: 'Hợp đồng chưa có tham số.' }, { status: 400 });
  const [admin, sheet] = hd.corporate_id
    ? await Promise.all([cauHinhAdmin(hd.corporate_id).catch(() => null), cauHinhSheet(hd.corporate_id).catch(() => null)])
    : [null, null];
  const kh = lapKeHoach(ts, hd, admin, sheet);

  const buf = await taoExcelKeHoach(kh, hd);
  const ten = `ke-hoach-cau-hinh_${String(hd.ma_khach).replace(/[^A-Za-z0-9_-]/g, '')}.xlsx`;
  return new NextResponse(new Uint8Array(buf), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="${ten}"` } });
}
