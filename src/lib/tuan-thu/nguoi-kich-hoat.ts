import { supabaseAdmin } from '@/lib/supabase/admin';
import { docCauHinhQuyTrinh } from './cau-hinh-db';

/**
 * Ai kích hoạt được hợp đồng — cùng luật với `kichHoatHopDong`:
 * chính sách kích hoạt riêng của khách thắng mặc định (`tt_chinh_sach_kich_hoat`, phòng hoặc người cụ thể);
 * không có chính sách → role có cờ kích hoạt + người có quyền `kich_hoat`; vẫn trống → phòng CEO.
 * Dùng để báo "hợp đồng đã đọc xong, chờ kích hoạt".
 */
export async function nguoiNhanKichHoat(org: string, hopDongId: string): Promise<{ phongs: string[]; nguoiIds: string[] }> {
  const sb = supabaseAdmin();
  const { data: cs } = await sb.from('tt_chinh_sach_kich_hoat').select('hop_dong_id, nguoi_loai, nguoi_gia_tri').eq('org_id', org).or(`hop_dong_id.eq.${hopDongId},hop_dong_id.is.null`);
  const rieng = ((cs ?? []) as any[]).filter((c) => c.hop_dong_id === hopDongId);
  const ds = rieng.length ? rieng : ((cs ?? []) as any[]).filter((c) => c.hop_dong_id === null);
  let phongs: string[], nguoiIds: string[];
  if (ds.length) {
    phongs = ds.filter((c) => c.nguoi_loai === 'phong').map((c) => c.nguoi_gia_tri);
    nguoiIds = ds.filter((c) => c.nguoi_loai === 'nguoi').map((c) => c.nguoi_gia_tri);
  } else {
    const cau = await docCauHinhQuyTrinh(org);
    phongs = cau.roles.filter((r) => r.kichHoat).map((r) => r.key as string);
    const { data: q } = await sb.from('tt_quyen').select('user_id').eq('org_id', org).eq('quyen', 'kich_hoat');
    nguoiIds = ((q ?? []) as any[]).map((x) => x.user_id as string);
  }
  if (!phongs.length && !nguoiIds.length) phongs = ['ceo'];
  return { phongs: Array.from(new Set(phongs)), nguoiIds: Array.from(new Set(nguoiIds)) };
}
