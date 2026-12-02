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
    const orgId = await toChucHienTai();
    const { data: chuoi } = await supabaseAdmin().from('tt_agent_chung_chuoi').select('cap').eq('org_id', orgId).eq('ma', m).maybeSingle();
    const tongCap = ((chuoi?.cap ?? []) as any[]).length;
    const { data: moi, error } = await supabaseAdmin().from('tt_agent_chung_de_xuat').insert({ org_id: orgId, ma: m, noi_dung_moi: noiDung.trim(), ly_do: lyDo.trim(), phong_ban: n.phong_ban ?? 'admin', nguoi_email: n.email, cap_cho: 1, tong_cap: tongCap, vong: 1 }).select('id').single();
    if (error) throw new Error(error.message);
    if (tongCap > 0 && moi) await thongBaoCapAgent(orgId, moi.id);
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
    if (!n) return { ok: false, loi: 'Chưa có quyền.' };
    const { data: dxc } = await supabaseAdmin().from('tt_agent_chung_de_xuat').select('tong_cap').eq('id', id).maybeSingle();
    if ((dxc?.tong_cap ?? 0) > 0) return quyetDinhCapAgent(n, id, 'dong_y', lyDo);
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


/** Quyết định ở cấp hiện tại của đề xuất agent dùng chung (có chuỗi cấp). */
export async function quyetDinhCapAgent(n: NguoiTT, id: number, quyetDinh: 'dong_y' | 'tu_choi' | 'tra_ve', lyDo: string): Promise<KQ> {
  const { capDaQua } = await import('@/lib/tuan-thu/duyet-cap');
  const { nguoiDuocDuyetCap } = await import('../de-xuat-quy-tac-actions');
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const { data: dx } = await sb.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).eq('id', id).single();
  if (!dx || dx.trang_thai !== 'cho_duyet') return { ok: false, loi: 'Đề xuất không còn chờ duyệt.' };
  if (quyetDinh !== 'dong_y' && !lyDo.trim()) return { ok: false, loi: 'Ghi lý do khi từ chối hoặc trả về.' };
  const { data: ch } = await sb.from('tt_agent_chung_chuoi').select('cap').eq('org_id', org).eq('ma', dx.ma).single();
  const cap = ((ch?.cap ?? []) as any[]).find((c) => c.so === dx.cap_cho);
  if (!cap) return { ok: false, loi: 'Chuỗi duyệt của agent không còn cấp này.' };
  const duoc = await nguoiDuocDuyetCap(org, cap);
  const laAdmin = n.laAdmin || coQuyen(n, 'quan_tri');
  if (!duoc.includes(n.id) && !laAdmin) return { ok: false, loi: 'Bạn không thuộc người duyệt ở cấp này.' };
  await sb.from('tt_agent_chung_duyet').insert({ org_id: org, de_xuat_id: id, cap: dx.cap_cho, vong: dx.vong, nguoi_duyet: n.email, quyet_dinh: quyetDinh, ly_do: lyDo.trim() || null });
  if (quyetDinh !== 'dong_y') {
    await sb.from('tt_agent_chung_de_xuat').update({ trang_thai: quyetDinh === 'tu_choi' ? 'tu_choi' : 'tra_ve', ly_do_duyet: lyDo.trim(), nguoi_duyet: n.email, duyet_luc: new Date().toISOString() }).eq('id', id);
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: quyetDinh === 'tu_choi' ? 'Đã từ chối.' : 'Đã trả về.' };
  }
  const { data: dy } = await sb.from('tt_agent_chung_duyet').select('nguoi_duyet').eq('de_xuat_id', id).eq('cap', dx.cap_cho).eq('vong', dx.vong).eq('quyet_dinh', 'dong_y');
  const { data: pf } = await sb.from('profiles').select('id, email').in('id', duoc.length ? duoc : ['00000000-0000-0000-0000-000000000000']);
  const dyId = ((pf ?? []) as any[]).filter((p) => (dy ?? []).some((r: any) => r.nguoi_duyet === p.email)).map((p) => p.id);
  const { data: pdx } = await sb.from('profiles').select('id').eq('email', dx.nguoi_email ?? '').maybeSingle();
  const kq = capDaQua(cap, duoc, (pdx as any)?.id ?? '', dyId);
  if (!kq.qua) { revalidatePath('/tuan-thu/agent'); return { ok: true, thongBao: 'Đã đồng ý. Còn người khác cần đồng ý ở cấp này.' }; }
  if (dx.cap_cho < dx.tong_cap) {
    await sb.from('tt_agent_chung_de_xuat').update({ cap_cho: dx.cap_cho + 1 }).eq('id', id);
    await thongBaoCapAgent(org, id);
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã qua cấp này, chuyển cấp tiếp theo.' };
  }
  await taoPhienBan(org, dx.ma, dx.noi_dung_moi, `Đề xuất của ${dx.phong_ban}: ${dx.ly_do}`, n.email);
  await sb.from('tt_agent_chung_de_xuat').update({ trang_thai: 'duyet', ly_do_duyet: lyDo.trim() || null, nguoi_duyet: n.email, duyet_luc: new Date().toISOString() }).eq('id', id);
  revalidatePath('/tuan-thu/agent');
  return { ok: true, thongBao: 'Đã duyệt đủ và tạo phiên bản mới.' };
}

/** Lưu chuỗi cấp duyệt đề xuất sửa của một agent. Mảng rỗng = admin duyệt như trước. */
export async function luuChuoiAgent(ma: string, cap: { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean }[]): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return { ok: false, loi: 'Chỉ admin cấu hình.' };
    const m = kiemMa(ma);
    if (cap.length > 3) return { ok: false, loi: 'Tối đa 3 cấp.' };
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_agent_chung_chuoi').upsert({ org_id: org, ma: m, cap }, { onConflict: 'org_id,ma' });
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_chuoi_agent', entity: 'tt_agent_chung_chuoi', entityId: m, after: { so_cap: cap.length } });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã lưu.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Báo người duyệt của cấp hiện tại của đề xuất agent dùng chung (chuông và email). */
export async function thongBaoCapAgent(org: string, id: number) {
  const { thongBaoNguoi, thongBaoPhong } = await import('@/lib/tuan-thu/thong-bao');
  const { nguoiDuocDuyetCap } = await import('../de-xuat-quy-tac-actions');
  const sb = supabaseAdmin();
  const { data: dx } = await sb.from('tt_agent_chung_de_xuat').select('ma, cap_cho, phong_ban').eq('id', id).single();
  if (!dx) return;
  const { data: ch } = await sb.from('tt_agent_chung_chuoi').select('cap').eq('org_id', org).eq('ma', dx.ma).maybeSingle();
  const cap = ((ch?.cap ?? []) as any[]).find((c) => c.so === dx.cap_cho);
  if (!cap) return;
  const viec = { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" chờ bạn duyệt`, noiDung: `Từ ${dx.phong_ban}. Mở Quản lý Agent để xem và quyết định.`, lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) };
  if (cap.loai === 'nguoi') {
    const { data: pf } = await sb.from('profiles').select('id, email').eq('id', cap.gia_tri).maybeSingle();
    await thongBaoNguoi([{ id: cap.gia_tri, email: (pf as any)?.email ?? null }], viec);
  } else await thongBaoPhong(org, [cap.gia_tri], viec);
  void nguoiDuocDuyetCap;
}

/** Đề xuất agent đang chờ người này duyệt ở cấp hiện tại (để hiện trong Việc của tôi). */
export async function deXuatAgentChoToi(org: string, n: NguoiTT): Promise<{ id: number; ma: string; cap: number }[]> {
  const { nguoiDuocDuyetCap } = await import('../de-xuat-quy-tac-actions');
  const sb = supabaseAdmin();
  const { data: dxs } = await sb.from('tt_agent_chung_de_xuat').select('id, ma, cap_cho, tong_cap, nguoi_email').eq('org_id', org).eq('trang_thai', 'cho_duyet').gt('tong_cap', 0);
  const out: { id: number; ma: string; cap: number }[] = [];
  const admin = n.laAdmin || n.quyen.includes('quan_tri');
  for (const d of (dxs ?? []) as any[]) {
    if (d.nguoi_email === n.email) continue;
    const { data: ch } = await sb.from('tt_agent_chung_chuoi').select('cap').eq('org_id', org).eq('ma', d.ma).maybeSingle();
    const cap = ((ch?.cap ?? []) as any[]).find((c) => c.so === d.cap_cho);
    if (!cap) continue;
    const duoc = await nguoiDuocDuyetCap(org, cap);
    if (duoc.includes(n.id) || admin) out.push({ id: d.id, ma: d.ma, cap: d.cap_cho });
  }
  return out;
}
