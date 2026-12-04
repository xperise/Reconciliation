import { supabaseAdmin } from '@/lib/supabase/admin';
import type { NguoiTT } from '@/lib/tuan-thu/db';
import { idTheoEmail, mapIdTheoEmail, xetNguoiDuyetCap } from '@/lib/tuan-thu/duyet-luong';
import type { DeXuat } from './chung-panel';

/**
 * Dữ liệu đề xuất sửa agent dùng chung (chỉ chạy phía server; không để trong `chung-actions.ts` vì mọi hàm
 * export ở file 'use server' đều gọi được từ trình duyệt).
 */

/**
 * Đề xuất agent đang chờ người này duyệt ở cấp hiện tại: cùng luật với lúc quyết định, bỏ đề xuất đã quyết trong vòng này.
 * Đọc chuỗi, quyết định và người đề xuất của mọi đề xuất trong ba truy vấn (trước đây ba truy vấn cho mỗi đề xuất).
 */
export async function deXuatAgentChoToi(org: string, n: NguoiTT): Promise<{ id: number; ma: string; cap: number; capTruoc: number | null }[]> {
  const sb = supabaseAdmin();
  const { data: dxs } = await sb.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).eq('trang_thai', 'cho_duyet').gt('tong_cap', 0);
  const ds = ((dxs ?? []) as any[]).filter((d) => d.nguoi_email !== n.email);
  if (!ds.length) return [];
  const emails = [...new Set(ds.map((d) => d.nguoi_email).filter(Boolean))] as string[];
  const [{ data: chs }, { data: dys }, idDx] = await Promise.all([
    sb.from('tt_agent_chung_chuoi').select('ma, cap').eq('org_id', org).in('ma', [...new Set(ds.map((d) => d.ma))]),
    sb.from('tt_agent_chung_duyet').select('*').in('de_xuat_id', ds.map((d) => d.id)),
    mapIdTheoEmail(emails),
  ]);
  await mapIdTheoEmail(((dys ?? []) as any[]).map((r) => r.nguoi_duyet)); // nạp sẵn email người duyệt: một truy vấn
  const chuoi = new Map(((chs ?? []) as any[]).map((c) => [c.ma, (c.cap ?? []) as any[]]));
  const out: { id: number; ma: string; cap: number; capTruoc: number | null }[] = [];
  for (const d of ds) {
    const dyAll = ((dys ?? []) as any[]).filter((r) => r.de_xuat_id === d.id);
    if (dyAll.some((r) => r.cap === d.cap_cho && (r.vong ?? 1) === (d.vong ?? 1) && r.nguoi_duyet === n.email)) continue;
    const x = await xetNguoiDuyetCap(org, n, chuoi.get(d.ma) ?? [], d.cap_cho, idDx.get(d.nguoi_email) ?? null,
      (so) => idTheoEmail(dyAll.filter((r) => r.cap === so && r.quyet_dinh === 'dong_y').map((r) => r.nguoi_duyet)));
    if (x.choPhep) out.push({ id: d.id, ma: d.ma, cap: d.cap_cho, capTruoc: x.capTruoc });
  }
  return out;
}

/**
 * Đề xuất agent chung người này cần thấy: chờ họ quyết (theo chuỗi, hoặc admin khi chưa có chuỗi), của họ
 * (chờ / bị trả về), và — khi `caPhong` — đề xuất đang chờ của phòng họ (admin: mọi đề xuất đang chờ).
 */
export async function dsDeXuatAgent(org: string, n: NguoiTT, caPhong = true): Promise<DeXuat[]> {
  const sb = supabaseAdmin();
  const [choToiChuoi, { data: tatCa }] = await Promise.all([
    deXuatAgentChoToi(org, n).catch(() => []),
    sb.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).in('trang_thai', ['cho_duyet', 'tra_ve']).order('luc', { ascending: false }),
  ]);
  const laAdminChung = !!(n.laAdmin || n.quyen?.includes('quan_tri'));
  const mapCho = new Map(choToiChuoi.map((x) => [x.id, x]));
  const out: DeXuat[] = [];
  for (const d of (tatCa ?? []) as any[]) {
    const laCuaToi = d.nguoi_email === n.email;
    const theoChuoi = (d.tong_cap ?? 0) > 0;
    const cho = mapCho.get(d.id);
    const choToi = d.trang_thai === 'cho_duyet' && !laCuaToi && (theoChuoi ? !!cho : laAdminChung);
    const xem = laCuaToi || choToi || (caPhong && d.trang_thai === 'cho_duyet' && (laAdminChung || (!!n.phong_ban && d.phong_ban === n.phong_ban)));
    if (!xem) continue;
    out.push({ id: d.id, ma: d.ma, noi_dung_moi: d.noi_dung_moi, ly_do: d.ly_do, phong_ban: d.phong_ban, nguoi_email: d.nguoi_email, luc: d.luc, trangThai: d.trang_thai, capCho: d.cap_cho ?? 0, tongCap: d.tong_cap ?? 0, lyDoDuyet: d.ly_do_duyet ?? '', choToi, capTruoc: cho?.capTruoc ?? null, laCuaToi });
  }
  return out;
}
