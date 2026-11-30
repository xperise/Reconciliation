'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, NguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { writeAudit } from '@/lib/audit';
import { AGENT_CHUNG, MAC_DINH_CHUNG, MaAgentChung } from '@/lib/tuan-thu/agent-chung';
import { nguoiQuanTri, thongBaoNguoi } from '@/lib/tuan-thu/thong-bao';

const TEN_AGENT = (ma: string) => (MAC_DINH_CHUNG as any)[ma]?.ten ?? ma;

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };

async function nguoiCuaEmail(email: string | null): Promise<{ id: string; email: string | null }[]> {
  if (!email) return [];
  const { data } = await supabaseAdmin().from('profiles').select('id, email').eq('email', email).limit(1);
  return (data ?? []).map((p: any) => ({ id: p.id, email: p.email ?? null }));
}

/** Quyền với agent dùng chung: admin (sửa, duyệt), phòng được phân quyền (đề xuất), hoặc không. */
export async function quyenAgentChung(n: NguoiTT | null, ma: string): Promise<'admin' | 'de_xuat' | null> {
  if (!n) return null;
  if (n.laAdmin || coQuyen(n, 'quan_tri')) return 'admin';
  if (!n.phong_ban) return null;
  const { data } = await supabaseAdmin().from('tt_agent_chung_quyen').select('phong_ban').eq('org_id', await toChucHienTai()).eq('ma', ma).eq('phong_ban', n.phong_ban).maybeSingle();
  return data ? 'de_xuat' : null;
}

/** Ghi một phiên bản mới của agent dùng chung (phiên bản tăng 1). */
async function taoPhienBan(org: string, ma: string, noiDung: string, lyDo: string, email: string | null) {
  const sb = supabaseAdmin();
  const { data: cu } = await sb.from('tt_agent_chung').select('phien_ban, ten, mo_ta').eq('org_id', org).eq('ma', ma).order('phien_ban', { ascending: false }).limit(1).maybeSingle();
  const { ten, mo_ta } = cu ?? { ten: ma, mo_ta: '' };
  const { error } = await sb.from('tt_agent_chung').insert({ org_id: org, ma, phien_ban: (cu?.phien_ban ?? 0) + 1, ten, mo_ta, noi_dung: noiDung.trim(), ly_do: lyDo.trim() || null, nguoi_email: email });
  if (error) throw new Error(error.message);
}

function kiemMa(ma: string): MaAgentChung {
  if (!(AGENT_CHUNG as readonly string[]).includes(ma)) throw new Error('Không có agent dùng chung này.');
  return ma as MaAgentChung;
}

/** Phòng được phân quyền gửi đề xuất sửa skill agent dùng chung. Admin duyệt sau. */
export async function deXuatAgentChung(ma: string, noiDung: string, lyDo: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    const m = kiemMa(ma);
    const q = await quyenAgentChung(n, m);
    if (!n || q !== 'de_xuat' && q !== 'admin') return { ok: false, loi: 'Phòng của bạn chưa được phân quyền đề xuất sửa agent này.' };
    if (!noiDung.trim()) return { ok: false, loi: 'Nội dung chỉ dẫn không được để trống.' };
    if (!lyDo.trim()) return { ok: false, loi: 'Ghi lý do đề xuất.' };
    const { error } = await supabaseAdmin().from('tt_agent_chung_de_xuat').insert({ org_id: await toChucHienTai(), ma: m, noi_dung_moi: noiDung.trim(), ly_do: lyDo.trim(), phong_ban: n.phong_ban ?? 'admin', nguoi_email: n.email });
    if (error) throw new Error(error.message);
    await thongBaoNguoi(await nguoiQuanTri(await toChucHienTai()), { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(m)}" chờ duyệt`, noiDung: `${n.phong_ban ?? 'admin'} · ${lyDo.trim().slice(0, 200)}`, lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat' });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã gửi đề xuất. Admin sẽ duyệt.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Admin sửa trực tiếp: thành phiên bản mới ngay. */
export async function suaAgentChungTrucTiep(ma: string, noiDung: string, lyDo: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    const m = kiemMa(ma);
    if (!n || (await quyenAgentChung(n, m)) !== 'admin') return { ok: false, loi: 'Chỉ admin sửa agent dùng chung.' };
    if (!noiDung.trim()) return { ok: false, loi: 'Nội dung chỉ dẫn không được để trống.' };
    await taoPhienBan(await toChucHienTai(), m, noiDung, lyDo, n.email);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_agent_chung', entity: 'tt_agent_chung', entityId: m, after: { lyDo } });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã lưu thành phiên bản mới.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Admin duyệt đề xuất: tạo phiên bản mới từ nội dung đề xuất. */
export async function duyetDeXuatAgentChung(id: number, lyDo: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return { ok: false, loi: 'Chỉ admin duyệt đề xuất.' };
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx } = await sb.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).eq('id', id).single();
    if (!dx || dx.trang_thai !== 'cho_duyet') return { ok: false, loi: 'Đề xuất không còn chờ duyệt.' };
    await taoPhienBan(org, dx.ma, dx.noi_dung_moi, `Đề xuất của ${dx.phong_ban}: ${dx.ly_do}`, n.email);
    await sb.from('tt_agent_chung_de_xuat').update({ trang_thai: 'duyet', ly_do_duyet: lyDo.trim() || null, nguoi_duyet: n.email, duyet_luc: new Date().toISOString() }).eq('org_id', org).eq('id', id);
    await thongBaoNguoi(await nguoiCuaEmail(dx.nguoi_email), { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" đã được duyệt`, noiDung: lyDo.trim() || 'Đã thành phiên bản mới.', lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.duyet_de_xuat_agent_chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id), after: { ma: dx.ma, phong: dx.phong_ban } });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã duyệt và tạo phiên bản mới.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

export async function tuChoiDeXuatAgentChung(id: number, lyDo: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return { ok: false, loi: 'Chỉ admin từ chối đề xuất.' };
    if (!lyDo.trim()) return { ok: false, loi: 'Ghi lý do từ chối.' };
    const { error } = await supabaseAdmin().from('tt_agent_chung_de_xuat').update({ trang_thai: 'tu_choi', ly_do_duyet: lyDo.trim(), nguoi_duyet: n.email, duyet_luc: new Date().toISOString() }).eq('org_id', await toChucHienTai()).eq('id', id).eq('trang_thai', 'cho_duyet');
    if (error) throw new Error(error.message);
    const { data: dx } = await supabaseAdmin().from('tt_agent_chung_de_xuat').select('ma, nguoi_email').eq('org_id', await toChucHienTai()).eq('id', id).single();
    if (dx) await thongBaoNguoi(await nguoiCuaEmail(dx.nguoi_email), { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" bị từ chối`, noiDung: lyDo.trim(), lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã từ chối đề xuất.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Admin chọn phòng nào được đề xuất sửa từng agent dùng chung. */
export async function luuQuyenAgentChung(ma: string, phongs: string[]): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return { ok: false, loi: 'Chỉ admin phân quyền agent dùng chung.' };
    const m = kiemMa(ma);
    const org = await toChucHienTai();
    const sb = supabaseAdmin();
    const { data: roles } = await sb.from('tt_role').select('key').eq('org_id', org);
    const hop = new Set((roles ?? []).map((r: any) => r.key));
    if (phongs.some((p) => !hop.has(p))) return { ok: false, loi: 'Có phòng không nằm trong cấu hình.' };
    await sb.from('tt_agent_chung_quyen').delete().eq('org_id', org).eq('ma', m);
    if (phongs.length) { const { error } = await sb.from('tt_agent_chung_quyen').insert(phongs.map((p) => ({ org_id: org, ma: m, phong_ban: p }))); if (error) throw new Error(error.message); }
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.phan_quyen_agent_chung', entity: 'tt_agent_chung_quyen', entityId: m, after: { phongs } });
    revalidatePath('/tuan-thu/cau-hinh');
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã lưu phân quyền.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}
