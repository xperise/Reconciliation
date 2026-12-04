import { supabaseAdmin } from '@/lib/supabase/admin';
import type { NguoiTT } from '@/lib/tuan-thu/db';
import { nguoiCuaCap } from '@/lib/tuan-thu/nguoi-ngung';
import { capCanDuyetTruoc, quyetCuaVong, xetCapLienTiep } from '@/lib/tuan-thu/quy-tac-chung';

/** Một đề xuất quy tắc chung kèm việc của người đang xem: chờ họ duyệt (và cấp trước để trả về), hoặc họ gửi lại được. */
export type DongChung = { d: any; choToi: boolean; capTruoc: number | null; guiLai: boolean };

/** Đánh dấu từng đề xuất (đã đọc kèm `tt_de_xuat_quy_tac_chung_duyet`) theo người đang xem. Chỉ chạy phía server. */
export async function danhDauDeXuatChung(org: string, n: NguoiTT, dxs: any[]): Promise<DongChung[]> {
  const admin = n.laAdmin || n.quyen.includes('quan_tri');
  return Promise.all(dxs.map(async (d) => {
    let choToi = false, capTruoc: number | null = null;
    if (d.trang_thai === 'cho') {
      const chuoi = (Array.isArray(d.chuoi) ? d.chuoi : []) as any[];
      if (!chuoi.length) choToi = admin;
      else {
        const cap = chuoi.find((c) => c.so === d.cap_cho);
        const qd = (d.tt_de_xuat_quy_tac_chung_duyet ?? []) as any[];
        const daQuyet = quyetCuaVong(qd, d.vong).some((x) => x.cap === d.cap_cho && x.nguoi_id === n.id);
        const truoc = capCanDuyetTruoc(chuoi, d.cap_cho);
        capTruoc = truoc?.so ?? null;
        const daTruoc = truoc ? qd.filter((x) => x.cap === truoc.so && x.quyet_dinh === 'dong_y').map((x) => x.nguoi_id) : [];
        choToi = !!cap && d.nguoi_de_xuat_id !== n.id && !daQuyet && xetCapLienTiep((await nguoiCuaCap(org, cap)).ds, d.nguoi_de_xuat_id, daTruoc, n.id, admin).choPhep;
      }
    }
    const guiLai = d.trang_thai === 'tra_ve' && (d.nguoi_de_xuat_id === n.id || admin);
    return { d, choToi, capTruoc, guiLai };
  }));
}

/**
 * Đề xuất quy tắc chung liên quan tới người này (Việc của tôi): chờ họ duyệt, họ phải sửa và gửi lại, và đề xuất
 * họ gửi đang chờ. Kèm bản chung hiện tại của các mã đó và tên phòng. Chưa chạy SQL 88 → null.
 */
export async function dsDeXuatChungCuaToi(org: string, n: NguoiTT): Promise<{ dong: DongChung[]; chung: any[]; phongs: { key: string; ten: string }[] } | null> {
  const sb = supabaseAdmin();
  const { data: dxs, error } = await sb.from('tt_de_xuat_quy_tac_chung').select('*, tt_de_xuat_quy_tac_chung_duyet(*)').eq('org_id', org).in('trang_thai', ['cho', 'tra_ve']).order('created_at', { ascending: false });
  if (error) return null;
  const dong = (await danhDauDeXuatChung(org, n, (dxs ?? []) as any[])).filter((x) => x.choToi || x.guiLai || x.d.nguoi_de_xuat_id === n.id);
  if (!dong.length) return { dong, chung: [], phongs: [] };
  const [{ data: chung }, { data: roles }] = await Promise.all([
    sb.from('tt_quy_tac_chung').select('ma, phien_ban, noi_dung, gia_tri').eq('org_id', org).in('ma', [...new Set(dong.map((x) => x.d.ma))]),
    sb.from('tt_role').select('key, ten').eq('org_id', org),
  ]);
  return { dong, chung: (chung ?? []) as any[], phongs: ((roles ?? []) as any[]).map((r) => ({ key: r.key, ten: r.ten || r.key })) };
}
