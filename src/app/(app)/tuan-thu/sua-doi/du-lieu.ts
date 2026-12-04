import { supabaseAdmin } from '@/lib/supabase/admin';
import type { NguoiTT } from '@/lib/tuan-thu/db';
import { nguoiCuaCap } from '@/lib/tuan-thu/nguoi-ngung';
import { chuoiCuaDeXuat } from '@/lib/tuan-thu/chuoi-tham-so';
import { capCanDuyetTruoc, quyetCuaVong, xetCapLienTiep } from '@/lib/tuan-thu/quy-tac-chung';

/**
 * Một đề xuất đổi tham số trong Việc của tôi. `choToi`: người này quyết được ngay (theo cấp, hoặc theo phòng `pb`
 * khi đề xuất không có chuỗi). `guiLai`: đề xuất của họ bị trả về. Đề xuất của họ đang chờ thì chỉ để theo dõi.
 */
export type DongThamSo = { s: any; khach: string; choToi: boolean; capTruoc: number | null; guiLai: boolean; pb: string | null; laCuaToi: boolean; lyDoTraVe: string };

/** Đề xuất đổi tham số liên quan tới người này. Chỉ chạy phía server; đọc mọi thứ trong ba truy vấn. */
export async function dsDoiThamSoCuaToi(org: string, n: NguoiTT): Promise<DongThamSo[]> {
  const sb = supabaseAdmin();
  // select('*'): cột chuoi chỉ có sau SQL 86, vong sau SQL 95
  const { data: sds } = await sb.from('tt_sua_doi').select('*, tt_sua_doi_duyet(*), tt_hop_dong(ma_khach)').eq('org_id', org).in('trang_thai', ['cho_duyet', 'tra_ve']).order('created_at', { ascending: false });
  const ds = (sds ?? []) as any[];
  const loais = [...new Set(ds.filter((x) => x.tong_cap > 0).map((d) => d.loai))];
  const { data: lqs } = loais.length ? await sb.from('tt_quorum_loai').select('loai, cap').eq('org_id', org).in('loai', loais) : { data: [] as any[] };
  const admin = n.laAdmin || n.quyen.includes('quan_tri');
  const pb = n.phong_ban ?? null;
  const out = await Promise.all(ds.map(async (s): Promise<DongThamSo | null> => {
    const tatCa = (s.tt_sua_doi_duyet ?? []) as any[];
    const laCuaToi = s.de_xuat_boi === n.id;
    const traVe = tatCa.filter((x) => x.quyet_dinh === 'tra_ve').sort((a, b) => String(b.luc).localeCompare(String(a.luc)))[0];
    const goc = { s, khach: s.tt_hop_dong?.ma_khach ?? '', capTruoc: null as number | null, pb, laCuaToi, lyDoTraVe: traVe?.y_kien ?? '' };
    if (s.trang_thai === 'tra_ve') return laCuaToi ? { ...goc, choToi: false, guiLai: true } : null;
    const dy = quyetCuaVong(tatCa, s.vong);
    let choToi = false;
    if (s.tong_cap > 0) {
      const chuoi = chuoiCuaDeXuat(s, (((lqs ?? []) as any[]).find((x) => x.loai === s.loai)?.cap ?? []) as any[]);
      const cap = chuoi.find((c) => c.so === s.cap_cho);
      if (cap && !laCuaToi && !dy.some((x) => x.cap === s.cap_cho && x.nguoi === n.id)) {
        const truoc = capCanDuyetTruoc(chuoi, s.cap_cho);
        const daTruoc = truoc ? dy.filter((x) => x.cap === truoc.so && x.quyet_dinh === 'dong_y').map((x) => x.nguoi) : [];
        choToi = xetCapLienTiep((await nguoiCuaCap(org, cap)).ds, s.de_xuat_boi, daTruoc, n.id, admin).choPhep;
        goc.capTruoc = truoc?.so ?? null;
      }
    } else if (pb) {
      // Duyệt theo phòng (không có chuỗi): phòng mình chưa quyết trong vòng này
      choToi = !dy.some((x) => x.phong_ban === pb && x.cap === 0);
    }
    return choToi || laCuaToi ? { ...goc, choToi, guiLai: false } : null;
  }));
  return out.filter(Boolean) as DongThamSo[];
}
