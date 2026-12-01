import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { quetKhachMoi } from '@/lib/tuan-thu/khach-tu-admin';
import { dongBoKy, dongBoTungPhan } from '@/lib/tuan-thu/statement-sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Đồng bộ thủ công theo yêu cầu:
 *  - loai = "hop_dong": tìm công ty đã duyệt trên admin có hợp đồng và file PDF, tạo tối đa 10 hợp đồng nháp còn thiếu
 *    (chưa cho agent đọc — trả danh sách để trình duyệt gọi đọc từng hợp đồng, tránh quá 300 giây).
 *  - loai = "bang_ke": lấy statement Hotel và Flight của kỳ (ky = YYYY-MM, mặc định tháng hiện tại) cho các khách đã liên kết.
 * Hợp đồng: admin hoặc quản trị. Bảng kê: admin, quản trị, hoặc người thuộc phòng Kế toán.
 */
export async function POST(req: NextRequest) {
  try { return await xuLy(req); }
  catch (e) { return NextResponse.json({ ok: false, loi: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}

async function xuLy(req: NextRequest) {
  const n = await nguoiTT();
  if (!n) return NextResponse.json({ ok: false, loi: 'Chưa có quyền Tuân thủ.' }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { loai?: string; ky?: string; bat?: number; so_luong?: number };
  const org = await toChucHienTai();
  const sb = supabaseAdmin();
  if (body.loai === 'hop_dong') {
    if (!n.laAdmin && !coQuyen(n, 'quan_tri')) return NextResponse.json({ ok: false, loi: 'Chỉ admin đồng bộ hợp đồng.' }, { status: 403 });
    // Chỉ tạo nháp + lưu PDF (nhanh); trình duyệt gọi /api/tuan-thu/doc-hop-dong cho từng hợp đồng để agent đọc
    const kq = await quetKhachMoi(org, 10, { docNgay: false });
    return NextResponse.json({ ok: true, loai: 'hop_dong', ...kq });
  }
  if (body.loai === 'bang_ke') {
    if (!n.laAdmin && !coQuyen(n, 'quan_tri') && n.phong_ban !== 'ke_toan') return NextResponse.json({ ok: false, loi: 'Chỉ admin hoặc phòng Kế toán đồng bộ bảng kê.' }, { status: 403 });
    const vn = new Date(Date.now() + 7 * 3600_000);
    const ky = body.ky && /^\d{4}-\d{2}$/.test(body.ky) ? body.ky : `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(2, '0')}`;
    const { data: hds } = await sb.from('tt_hop_dong').select('id, ma_khach, corporate_id').eq('org_id', org).eq('trang_thai', 'hieu_luc').not('corporate_id', 'is', null);
    if (!hds?.length) {
      const { count } = await sb.from('tt_hop_dong').select('id', { count: 'exact', head: true }).eq('org_id', org).eq('trang_thai', 'hieu_luc');
      return NextResponse.json({ ok: false, loi: `Không có khách nào để đồng bộ. Điều kiện: hợp đồng đã kích hoạt và đã liên kết corporate_id. Hiện có ${count ?? 0} hợp đồng đã kích hoạt, nhưng chưa khách nào có corporate_id.` }, { status: 400 });
    }
    // Chia việc thành nhiều lần gọi nhỏ để không vượt thời gian của máy chủ; giao diện gọi tiếp khi tiep = true
    // Chẩn đoán: liệt kê mọi hợp đồng của tổ chức và lý do đủ / không đủ điều kiện (chỉ ở lượt đầu)
    let chanDoan: any[] | undefined;
    if (!body.bat) {
      const { data: tat } = await sb.from('tt_hop_dong').select('ma_khach, ten_khach, trang_thai, corporate_id').eq('org_id', org);
      chanDoan = (tat ?? []).map((h: any) => ({
        ma: h.ma_khach, trang_thai: h.trang_thai,
        corporate_id: h.corporate_id ? 'có' : 'chưa có',
        du_dieu_kien: h.trang_thai === 'hieu_luc' && !!h.corporate_id,
        ly_do: h.trang_thai !== 'hieu_luc' ? `hợp đồng đang "${h.trang_thai}", cần kích hoạt` : !h.corporate_id ? 'chưa liên kết corporate_id' : 'đủ điều kiện',
      }));
    }
    const bat = Math.max(0, Number(body.bat ?? 0) || 0);
    const soLuong = Math.min(6, Math.max(1, Number(body.so_luong ?? 6) || 6));
    const kq = await dongBoTungPhan(org, ky, (hds ?? []) as any[], bat, soLuong);
    return NextResponse.json({ ok: true, loai: 'bang_ke', ky, ...kq, ...(chanDoan ? { chan_doan: chanDoan } : {}) });
  }
  return NextResponse.json({ ok: false, loi: 'loai phải là hop_dong hoặc bang_ke.' }, { status: 400 });
}
