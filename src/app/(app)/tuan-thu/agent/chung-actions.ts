'use server';

import { SO_CAP_TOI_DA } from '@/lib/tuan-thu/so-cap';
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, NguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { writeAudit } from '@/lib/audit';
import { AGENT_CHUNG, MAC_DINH_CHUNG, MaAgentChung } from '@/lib/tuan-thu/agent-chung';
import { nguoiQuanTri, thongBaoCap, thongBaoNguoi } from '@/lib/tuan-thu/thong-bao';
import { CAN_SQL_95, chenCoDuPhong, idTheoEmail } from '@/lib/tuan-thu/duyet-luong';
import { duocSuaTrucTiep, type NguoiSuaTrucTiep } from '@/lib/tuan-thu/quy-tac-chung';

const CAN_SQL_99 = 'Cần chạy SQL 99 (99_tuan_thu_agent_chung_sua_truc_tiep.sql) trên Supabase để đặt người sửa trực tiếp.';

const TEN_AGENT = (ma: string) => (MAC_DINH_CHUNG as any)[ma]?.ten ?? ma;

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };

async function nguoiCuaEmail(email: string | null): Promise<{ id: string; email: string | null }[]> {
  if (!email) return [];
  const { data } = await supabaseAdmin().from('profiles').select('id, email').eq('email', email).limit(1);
  return (data ?? []).map((p: any) => ({ id: p.id, email: p.email ?? null }));
}

/**
 * Quyền với agent dùng chung: admin (sửa, duyệt), được sửa trực tiếp không cần duyệt (SQL 99: phòng / người cụ thể),
 * phòng được phân quyền (đề xuất), hoặc không.
 */
export async function quyenAgentChung(n: NguoiTT | null, ma: string): Promise<'admin' | 'truc_tiep' | 'de_xuat' | null> {
  if (!n) return null;
  if (n.laAdmin || coQuyen(n, 'quan_tri')) return 'admin';
  const org = await toChucHienTai();
  // select('*'): cột sua_truc_tiep chỉ có sau SQL 99
  const { data: ch } = await supabaseAdmin().from('tt_agent_chung_chuoi').select('*').eq('org_id', org).eq('ma', ma).maybeSingle();
  if (duocSuaTrucTiep(n, ((ch as any)?.sua_truc_tiep ?? []) as NguoiSuaTrucTiep[])) return 'truc_tiep';
  if (!n.phong_ban) return null;
  const { data } = await supabaseAdmin().from('tt_agent_chung_quyen').select('phong_ban').eq('org_id', org).eq('ma', ma).eq('phong_ban', n.phong_ban).maybeSingle();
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
    if (!n || !q) return { ok: false, loi: 'Phòng của bạn chưa được phân quyền đề xuất sửa agent này.' };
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

/** Admin, hoặc người được sửa trực tiếp (SQL 99), sửa: thành phiên bản mới ngay. Người không phải admin sửa thì báo admin. */
export async function suaAgentChungTrucTiep(ma: string, noiDung: string, lyDo: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    const m = kiemMa(ma);
    const q = await quyenAgentChung(n, m);
    if (!n || (q !== 'admin' && q !== 'truc_tiep')) return { ok: false, loi: 'Bạn không được sửa trực tiếp agent này; hãy gửi đề xuất.' };
    if (!noiDung.trim()) return { ok: false, loi: 'Nội dung chỉ dẫn không được để trống.' };
    if (q === 'truc_tiep' && !lyDo.trim()) return { ok: false, loi: 'Ghi lý do sửa.' };
    const org = await toChucHienTai();
    await taoPhienBan(org, m, noiDung, lyDo, n.email);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_agent_chung', entity: 'tt_agent_chung', entityId: m, after: { lyDo, truc_tiep: q === 'truc_tiep' } });
    if (q === 'truc_tiep') await thongBaoNguoi(await nguoiQuanTri(org), { tieuDe: `Agent "${TEN_AGENT(m)}" vừa được sửa trực tiếp`, noiDung: `${n.full_name || n.email} (được sửa không cần duyệt) · ${lyDo.trim().slice(0, 200)}`, lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung' });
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
    if ((dxc?.tong_cap ?? 0) > 0) return await quyetDinhCapAgent(n, id, 'dong_y', lyDo);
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
    if (n) {
      const { data: dxc } = await supabaseAdmin().from('tt_agent_chung_de_xuat').select('tong_cap').eq('org_id', await toChucHienTai()).eq('id', id).maybeSingle();
      if ((dxc?.tong_cap ?? 0) > 0) return await quyetDinhCapAgent(n, id, 'tu_choi', lyDo);
    }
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


/**
 * Người duyệt quyết định đề xuất sửa agent dùng chung: đồng ý, từ chối, trả về (cấp trước / người đề xuất, có lý do).
 * Có chuỗi cấp → theo cấp (không duyệt hai cấp liên tiếp); chưa có chuỗi → admin quyết.
 */
export async function quyetDinhDeXuatAgent(id: number, quyetDinh: 'dong_y' | 'tu_choi' | 'tra_ve', lyDo: string, traVeDen: 'cap_truoc' | 'nguoi_de_xuat' = 'nguoi_de_xuat'): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n) return { ok: false, loi: 'Chưa có quyền.' };
    const { data: dxc } = await supabaseAdmin().from('tt_agent_chung_de_xuat').select('tong_cap').eq('org_id', await toChucHienTai()).eq('id', id).maybeSingle();
    if ((dxc?.tong_cap ?? 0) > 0) return await quyetDinhCapAgent(n, id, quyetDinh, lyDo, traVeDen);
    if (quyetDinh === 'dong_y') return duyetDeXuatAgentChung(id, lyDo);
    if (quyetDinh === 'tu_choi') return tuChoiDeXuatAgentChung(id, lyDo);
    if (!(n.laAdmin || coQuyen(n, 'quan_tri'))) return { ok: false, loi: 'Chỉ admin quyết định đề xuất này.' };
    if (!lyDo.trim()) return { ok: false, loi: 'Trả về thì ghi lý do.' };
    if (traVeDen === 'cap_truoc') return { ok: false, loi: 'Đề xuất chỉ có một cấp (admin); chỉ trả về được người đề xuất.' };
    return await traVeNguoiDeXuatAgent(n, id, lyDo);
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

async function traVeNguoiDeXuatAgent(n: NguoiTT, id: number, lyDo: string): Promise<KQ> {
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const { data: dx, error } = await sb.from('tt_agent_chung_de_xuat').update({ trang_thai: 'tra_ve', ly_do_duyet: lyDo.trim(), nguoi_duyet: n.email, duyet_luc: new Date().toISOString() }).eq('org_id', org).eq('id', id).eq('trang_thai', 'cho_duyet').select('ma, nguoi_email').maybeSingle();
  if (error) throw new Error(/check/i.test(error.message) ? CAN_SQL_95 : error.message);
  if (!dx) throw new Error('Đề xuất không còn chờ duyệt.');
  await thongBaoNguoi(await nguoiCuaEmail(dx.nguoi_email), { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" được trả về bạn`, noiDung: `Lý do: ${lyDo.trim()}. Sửa rồi gửi lại ở Quản lý Agent → Agent chung.`, lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
  await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tra_ve_de_xuat_agent_chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id), after: { ly_do: lyDo.trim() } });
  revalidatePath('/tuan-thu/agent');
  return { ok: true, thongBao: 'Đã trả về người đề xuất.' };
}

/** Người đề xuất sửa nội dung đề xuất agent bị trả về rồi gửi lại: duyệt lại từ cấp đầu, vòng mới. */
export async function guiLaiDeXuatAgentChung(id: number, noiDung: string, lyDo: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n) return { ok: false, loi: 'Chưa có quyền.' };
    if (!noiDung.trim()) return { ok: false, loi: 'Nội dung chỉ dẫn không được để trống.' };
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx } = await sb.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).eq('id', id).single();
    if (!dx || dx.trang_thai !== 'tra_ve') return { ok: false, loi: 'Chỉ gửi lại đề xuất đang bị trả về.' };
    if (dx.nguoi_email !== n.email) return { ok: false, loi: 'Chỉ người đề xuất gửi lại.' };
    const { data: chuoi } = await sb.from('tt_agent_chung_chuoi').select('cap').eq('org_id', org).eq('ma', dx.ma).maybeSingle();
    const tongCap = ((chuoi?.cap ?? []) as any[]).length;
    const { error } = await sb.from('tt_agent_chung_de_xuat').update({ noi_dung_moi: noiDung.trim(), ly_do: lyDo.trim() || dx.ly_do, trang_thai: 'cho_duyet', cap_cho: 1, tong_cap: tongCap, vong: (dx.vong ?? 1) + 1, ly_do_duyet: null, nguoi_duyet: null, duyet_luc: null }).eq('id', id);
    if (error) throw new Error(error.message);
    if (tongCap > 0) await thongBaoCapAgent(org, id);
    else await thongBaoNguoi(await nguoiQuanTri(org), { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" được gửi lại`, lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.gui_lai_de_xuat_agent_chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã gửi lại đề xuất.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Quyết định ở cấp hiện tại của đề xuất agent dùng chung (có chuỗi cấp). Nội bộ: `n` phải lấy từ phiên, không nhận từ client. */
async function quyetDinhCapAgent(n: NguoiTT, id: number, quyetDinh: 'dong_y' | 'tu_choi' | 'tra_ve', lyDo: string, traVeDen: 'cap_truoc' | 'nguoi_de_xuat' = 'nguoi_de_xuat'): Promise<KQ> {
  const { capDaQua } = await import('@/lib/tuan-thu/duyet-cap');
  const { nguoiDuocDuyetCap } = await import('../de-xuat-quy-tac-actions');
  const { capCanDuyetTruoc, xetCapLienTiep } = await import('@/lib/tuan-thu/quy-tac-chung');
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const { data: dx } = await sb.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).eq('id', id).single();
  if (!dx || dx.trang_thai !== 'cho_duyet') return { ok: false, loi: 'Đề xuất không còn chờ duyệt.' };
  if (quyetDinh !== 'dong_y' && !lyDo.trim()) return { ok: false, loi: 'Ghi lý do khi từ chối hoặc trả về.' };
  if (dx.nguoi_email === n.email) return { ok: false, loi: 'Không tự duyệt đề xuất của chính mình.' };
  const { data: ch } = await sb.from('tt_agent_chung_chuoi').select('cap').eq('org_id', org).eq('ma', dx.ma).single();
  const dsCap = (ch?.cap ?? []) as any[];
  const cap = dsCap.find((c) => c.so === dx.cap_cho);
  if (!cap) return { ok: false, loi: 'Chuỗi duyệt của agent không còn cấp này.' };
  const laAdmin = n.laAdmin || coQuyen(n, 'quan_tri');
  const { data: pdx } = await sb.from('profiles').select('id').eq('email', dx.nguoi_email ?? '').maybeSingle();
  const idDeXuat = (pdx as any)?.id ?? null;
  const { data: dyAll } = await sb.from('tt_agent_chung_duyet').select('*').eq('de_xuat_id', id);
  const truoc = capCanDuyetTruoc(dsCap, dx.cap_cho);
  const daTruoc = truoc ? await idTheoEmail(((dyAll ?? []) as any[]).filter((r) => r.cap === truoc.so && r.quyet_dinh === 'dong_y').map((r) => r.nguoi_duyet)) : [];
  const xet = xetCapLienTiep(await nguoiDuocDuyetCap(org, cap), idDeXuat, daTruoc, n.id, laAdmin);
  if (!xet.choPhep) return { ok: false, loi: xet.lyDo ?? 'Bạn không duyệt được cấp này.' };
  const veCapTruoc = quyetDinh === 'tra_ve' && traVeDen === 'cap_truoc';
  if (veCapTruoc && !truoc) return { ok: false, loi: 'Đang ở cấp đầu; chỉ trả về được người đề xuất.' };
  const { error: eIns } = await chenCoDuPhong('tt_agent_chung_duyet', { org_id: org, de_xuat_id: id, cap: dx.cap_cho, vong: dx.vong, nguoi_duyet: n.email, quyet_dinh: quyetDinh, ly_do: (lyDo.trim() + (xet.ngoaiLe ? ' [admin duyệt thay: cấp không còn người khác]' : '')) || null, tra_ve_den: quyetDinh === 'tra_ve' ? traVeDen : null }, ['tra_ve_den']);
  if (eIns) return { ok: false, loi: eIns.message };
  if (veCapTruoc && truoc) {
    await sb.from('tt_agent_chung_de_xuat').update({ cap_cho: truoc.so, vong: (dx.vong ?? 1) + 1 }).eq('id', id);
    await thongBaoCap(org, truoc, { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" được trả về cấp bạn`, noiDung: `Cấp ${dx.cap_cho} trả về: ${lyDo.trim()}. Xem và duyệt lại.`, lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: `Đã trả về cấp ${truoc.so}.` };
  }
  if (quyetDinh === 'tra_ve') return await traVeNguoiDeXuatAgent(n, id, lyDo);
  if (quyetDinh === 'tu_choi') {
    await sb.from('tt_agent_chung_de_xuat').update({ trang_thai: 'tu_choi', ly_do_duyet: lyDo.trim(), nguoi_duyet: n.email, duyet_luc: new Date().toISOString() }).eq('id', id);
    await thongBaoNguoi(await nguoiCuaEmail(dx.nguoi_email), { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" bị từ chối`, noiDung: lyDo.trim(), lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã từ chối.' };
  }
  const { data: dy } = await sb.from('tt_agent_chung_duyet').select('nguoi_duyet').eq('de_xuat_id', id).eq('cap', dx.cap_cho).eq('vong', dx.vong).eq('quyet_dinh', 'dong_y');
  const dyId = await idTheoEmail(((dy ?? []) as any[]).map((r) => r.nguoi_duyet));
  const kq = capDaQua(cap, xet.duoc, idDeXuat ?? '', dyId);
  if (!kq.qua && !xet.ngoaiLe && !(laAdmin && !xet.duoc.length)) { revalidatePath('/tuan-thu/agent'); return { ok: true, thongBao: 'Đã đồng ý. Còn người khác cần đồng ý ở cấp này.' }; }
  if (dx.cap_cho < dx.tong_cap) {
    await sb.from('tt_agent_chung_de_xuat').update({ cap_cho: dx.cap_cho + 1 }).eq('id', id);
    await thongBaoCapAgent(org, id);
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã qua cấp này, chuyển cấp tiếp theo.' };
  }
  await taoPhienBan(org, dx.ma, dx.noi_dung_moi, `Đề xuất của ${dx.phong_ban}: ${dx.ly_do}`, n.email);
  await sb.from('tt_agent_chung_de_xuat').update({ trang_thai: 'duyet', ly_do_duyet: lyDo.trim() || null, nguoi_duyet: n.email, duyet_luc: new Date().toISOString() }).eq('id', id);
  await thongBaoNguoi(await nguoiCuaEmail(dx.nguoi_email), { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" đã được duyệt`, noiDung: 'Đã thành phiên bản mới.', lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) });
  revalidatePath('/tuan-thu/agent');
  return { ok: true, thongBao: 'Đã duyệt đủ và tạo phiên bản mới.' };
}

/**
 * Lưu chuỗi cấp duyệt đề xuất sửa của một agent (mảng rỗng = admin duyệt như trước) và người được sửa trực tiếp
 * không cần duyệt (`suaTrucTiep`, SQL 99; không truyền = giữ nguyên).
 */
export async function luuChuoiAgent(ma: string, cap: { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean }[], suaTrucTiep?: NguoiSuaTrucTiep[]): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return { ok: false, loi: 'Chỉ admin cấu hình.' };
    const m = kiemMa(ma);
    if (cap.length > SO_CAP_TOI_DA) return { ok: false, loi: `Tối đa ${SO_CAP_TOI_DA} cấp.` };
    const org = await toChucHienTai();
    const tt = suaTrucTiep && Array.from(new Map(suaTrucTiep.filter((x) => x?.gia_tri && (x.loai === 'phong' || x.loai === 'nguoi')).map((x) => [`${x.loai}:${x.gia_tri}`, { loai: x.loai, gia_tri: x.gia_tri }])).values());
    const { error } = await supabaseAdmin().from('tt_agent_chung_chuoi').upsert({ org_id: org, ma: m, cap, ...(tt ? { sua_truc_tiep: tt } : {}) }, { onConflict: 'org_id,ma' });
    if (error) throw new Error(/sua_truc_tiep/.test(error.message) ? CAN_SQL_99 : error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_chuoi_agent', entity: 'tt_agent_chung_chuoi', entityId: m, after: { so_cap: cap.length, ...(tt ? { sua_truc_tiep: tt } : {}) } });
    revalidatePath('/tuan-thu/cau-hinh');
    revalidatePath('/tuan-thu/agent');
    return { ok: true, thongBao: 'Đã lưu.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Báo người duyệt của cấp hiện tại của đề xuất agent dùng chung (chuông và email). */
export async function thongBaoCapAgent(org: string, id: number) {
  const { thongBaoCap } = await import('@/lib/tuan-thu/thong-bao');
  const sb = supabaseAdmin();
  const { data: dx } = await sb.from('tt_agent_chung_de_xuat').select('ma, cap_cho, phong_ban').eq('id', id).single();
  if (!dx) return;
  const { data: ch } = await sb.from('tt_agent_chung_chuoi').select('cap').eq('org_id', org).eq('ma', dx.ma).maybeSingle();
  const cap = ((ch?.cap ?? []) as any[]).find((c) => c.so === dx.cap_cho);
  if (!cap) return;
  const viec = { tieuDe: `Đề xuất sửa agent "${TEN_AGENT(dx.ma)}" chờ bạn duyệt`, noiDung: `Từ ${dx.phong_ban}. Mở Quản lý Agent để xem và quyết định.`, lienKet: '/tuan-thu/agent?tab=chung', entity: 'tt_agent_chung_de_xuat', entityId: String(id) };
  await thongBaoCap(org, cap, viec);
}
