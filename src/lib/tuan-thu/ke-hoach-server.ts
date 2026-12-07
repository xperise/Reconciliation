import { supabaseAdmin } from '@/lib/supabase/admin';
import { cauHinhAdmin, type CauHinhAdmin } from './corporate-api';
import { cauHinhBeautiful, type CauHinhBeautiful } from './beautiful-api';
import { lapKeHoach, type KeHoach, type SuaTay } from './ke-hoach-cau-hinh';

export type NhatKyCauHinh = { luc: string; loai: string; khoa: string | null; gia_tri_cu: any; gia_tri_moi: any; ket_qua: any; thanh_cong: boolean | null; ly_do: string | null; nguoi_email: string | null };
export type KetQuaKeHoach = {
  kh: KeHoach | null;
  admin: CauHinhAdmin | null; loiAdmin: string | null;
  bt: CauHinhBeautiful | null; loiBt: string | null;
  nhat: NhatKyCauHinh[];
  /** false = chưa chạy SQL 100: chưa sửa tay / ghi log được. */
  coBang: boolean;
  phienBan: number | null;
};

const chuLoi = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Đọc mọi thứ để lập kế hoạch cấu hình một hợp đồng: tham số máy mới nhất, cấu hình hiện tại trên Admin và Beautiful,
 * giá trị sửa tay, nhật ký. Lỗi nguồn nào chỉ ghi ở nguồn đó, không làm hỏng trang.
 */
export async function docKeHoach(org: string, hd: { id: string; corporate_id?: string | null; ngay_ky?: string | null; ten_khach?: string | null; so_hop_dong?: string | null }): Promise<KetQuaKeHoach> {
  const sb = supabaseAdmin();
  const [{ data: bo }, sua, nhat] = await Promise.all([
    sb.from('tt_bo_quy_tac').select('phien_ban, tham_so, hieu_luc_tu').eq('org_id', org).eq('hop_dong_id', hd.id).order('phien_ban', { ascending: false }).limit(1),
    sb.from('tt_cau_hinh_sua').select('khoa, gia_tri, ly_do, nguoi_email, luc').eq('org_id', org).eq('hop_dong_id', hd.id),
    sb.from('tt_cau_hinh_nhat_ky').select('luc, loai, khoa, gia_tri_cu, gia_tri_moi, ket_qua, thanh_cong, ly_do, nguoi_email').eq('org_id', org).eq('hop_dong_id', hd.id).order('luc', { ascending: false }).limit(80),
  ]);
  const coBang = !sua.error && !nhat.error;
  let admin: CauHinhAdmin | null = null, bt: CauHinhBeautiful | null = null, loiAdmin: string | null = null, loiBt: string | null = null;
  if (hd.corporate_id) {
    [admin, bt] = await Promise.all([
      cauHinhAdmin(hd.corporate_id).catch((e) => { loiAdmin = chuLoi(e); return null; }),
      cauHinhBeautiful(hd.corporate_id).catch((e) => { loiBt = chuLoi(e); return null; }),
    ]);
  }
  const ban = (bo ?? [])[0];
  const dsSua: Record<string, SuaTay> = Object.fromEntries(((coBang ? sua.data : []) ?? []).map((x: any) => [x.khoa, { gia_tri: x.gia_tri, nguoi_email: x.nguoi_email, luc: x.luc, ly_do: x.ly_do }]));
  const kh = ban?.tham_so ? lapKeHoach(ban.tham_so, { ...hd, hieu_luc_tu: ban.hieu_luc_tu }, admin, bt, dsSua) : null;
  return { kh, admin, loiAdmin, bt, loiBt, nhat: ((coBang ? nhat.data : []) ?? []) as NhatKyCauHinh[], coBang, phienBan: ban?.phien_ban ?? null };
}
