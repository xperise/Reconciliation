'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { capDaQua } from '@/lib/tuan-thu/duyet-cap';
import { thongBaoCap, thongBaoNguoi } from '@/lib/tuan-thu/thong-bao';
import { capCanDuyetTruoc, xetCapLienTiep } from '@/lib/tuan-thu/quy-tac-chung';
import { chuoiChinhSach } from '@/lib/tuan-thu/chinh-sach-quy-tac';
import { capCanDuyetTiep, capCho } from '@/lib/tuan-thu/chuoi-tham-so';
import { chenCoDuPhong, idTheoEmail } from '@/lib/tuan-thu/duyet-luong';
import { writeAudit } from '@/lib/audit';
import { nguoiCuaCap } from '@/lib/tuan-thu/nguoi-ngung';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };

/**
 * Người được duyệt ở một cấp: người cụ thể, hoặc mọi thành viên đang hoạt động của phòng.
 * Người đã ngưng (SQL 92) bị bỏ; cấp không còn ai → admin của tổ chức (người nghỉ thì việc về admin).
 */
export async function nguoiDuocDuyetCap(org: string, cap: any): Promise<string[]> {
  return (await nguoiCuaCap(org, cap)).ds;
}

/** Báo người duyệt của cấp hiện tại của một đề xuất (chuông và email). */
export async function thongBaoCapHienTai(org: string, deXuatId: string) {
  const sb = supabaseAdmin();
  const { data: dx } = await sb.from('tt_de_xuat_quy_tac').select('*').eq('id', deXuatId).single();
  if (!dx?.chinh_sach_id) return;
  const { data: cs } = await sb.from('tt_chinh_sach_quy_tac').select('cap, so_cap').eq('id', dx.chinh_sach_id).single();
  const cap = chuoiChinhSach((cs?.cap ?? []) as any[], cs?.so_cap).find((c) => c.so === dx.cap_cho);
  if (!cap) return;
  const { data: qt } = dx.quy_tac_id ? await sb.from('tt_quy_tac').select('ma').eq('id', dx.quy_tac_id).maybeSingle() : { data: null };
  const viec = { tieuDe: `Đề xuất ${dx.hanh_dong === 'xoa' ? 'xoá' : 'sửa'} quy tắc ${qt?.ma ?? dx.ma_quy_tac ?? ''} chờ bạn duyệt`, noiDung: `Người đề xuất: ${dx.nguoi_de_xuat}. Mở Việc của tôi để xem và quyết định.`, lienKet: '/tuan-thu/viec', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId };
  await thongBaoCap(org, cap, viec);
}

/**
 * Người duyệt quyết định một đề xuất ở cấp hiện tại: đồng ý, từ chối, hoặc trả về (cấp trước / người đề xuất, có lý do).
 * Không ai duyệt hai cấp liên tiếp.
 */
export async function quyetDinhDeXuatQuyTac(deXuatId: string, quyetDinh: 'dong_y' | 'tu_choi' | 'tra_ve', lyDo: string, traVeDen: 'cap_truoc' | 'nguoi_de_xuat' = 'nguoi_de_xuat'): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n) throw new Error('Chưa có quyền Tuân thủ.');
    if (quyetDinh !== 'dong_y' && !lyDo.trim()) throw new Error('Ghi lý do khi từ chối hoặc trả về.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx } = await sb.from('tt_de_xuat_quy_tac').select('*').eq('org_id', org).eq('id', deXuatId).single();
    if (!dx || dx.trang_thai !== 'cho_duyet') throw new Error('Đề xuất không còn chờ duyệt.');
    if (dx.nguoi_de_xuat_id === n.id) throw new Error('Không tự duyệt đề xuất của chính mình.');
    const { data: cs } = await sb.from('tt_chinh_sach_quy_tac').select('cap, so_cap').eq('id', dx.chinh_sach_id).maybeSingle();
    const dsCap = chuoiChinhSach((cs?.cap ?? []) as any[], cs?.so_cap);
    const cap = dsCap.find((c) => c.so === dx.cap_cho);
    if (!cap) throw new Error('Chính sách của đề xuất không còn; chỉ admin xử lý.');
    const laAdmin = n.laAdmin || coQuyen(n, 'quan_tri');
    const { data: dyAll } = await sb.from('tt_de_xuat_quy_tac_duyet').select('*').eq('de_xuat_id', deXuatId);
    const truoc = capCanDuyetTruoc(dsCap, dx.cap_cho);
    const daTruoc = truoc ? await idTheoEmail(((dyAll ?? []) as any[]).filter((r) => r.cap === truoc.so && r.quyet_dinh === 'dong_y').map((r) => r.nguoi_duyet)) : [];
    const xet = xetCapLienTiep(await nguoiDuocDuyetCap(org, cap), dx.nguoi_de_xuat_id, daTruoc, n.id, laAdmin);
    if (!xet.choPhep) throw new Error(xet.lyDo ?? 'Bạn không duyệt được cấp này.');
    const veCapTruoc = quyetDinh === 'tra_ve' && traVeDen === 'cap_truoc';
    if (veCapTruoc && !truoc) throw new Error('Đang ở cấp đầu; chỉ trả về được người đề xuất.');
    const { error: eIns } = await chenCoDuPhong('tt_de_xuat_quy_tac_duyet', { org_id: org, de_xuat_id: deXuatId, cap: dx.cap_cho, vong: dx.vong, nguoi_duyet: n.email, quyet_dinh: quyetDinh, ly_do: (lyDo.trim() + (xet.ngoaiLe ? ' [admin duyệt thay: cấp không còn người khác]' : '')) || null, tra_ve_den: quyetDinh === 'tra_ve' ? traVeDen : null }, ['tra_ve_den']);
    if (eIns) throw new Error(eIns.message);
    if (veCapTruoc && truoc) {
      await sb.from('tt_de_xuat_quy_tac').update({ cap_cho: truoc.so, vong: (dx.vong ?? 1) + 1 }).eq('id', deXuatId);
      await thongBaoCap(org, truoc, { tieuDe: `Đề xuất ${dx.hanh_dong === 'xoa' ? 'xoá' : 'sửa'} quy tắc ${dx.ma_quy_tac ?? ''} được trả về cấp bạn`, noiDung: `Cấp ${dx.cap_cho} trả về: ${lyDo.trim()}. Xem và duyệt lại.`, lienKet: '/tuan-thu/viec', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_quy_tac.tra_ve', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId, after: { ve: `cap_${truoc.so}`, ly_do: lyDo.trim() } });
      revalidatePath('/tuan-thu/de-xuat-quy-tac');
      return { ok: true, thongBao: `Đã trả về cấp ${truoc.so}.` };
    }
    if (quyetDinh === 'tu_choi' || quyetDinh === 'tra_ve') {
      await sb.from('tt_de_xuat_quy_tac').update({ trang_thai: quyetDinh === 'tu_choi' ? 'tu_choi' : 'tra_ve', ly_do: lyDo.trim(), quyet_luc: new Date().toISOString() }).eq('id', deXuatId);
      if (dx.nguoi_de_xuat_id) await thongBaoNguoi([{ id: dx.nguoi_de_xuat_id, email: dx.nguoi_de_xuat }], { tieuDe: `Đề xuất ${dx.hanh_dong === 'xoa' ? 'xoá' : 'sửa'} quy tắc ${dx.ma_quy_tac ?? ''} ${quyetDinh === 'tu_choi' ? 'bị từ chối' : 'được trả về bạn'}`, noiDung: `Lý do: ${lyDo.trim()}`, lienKet: '/tuan-thu/viec?tab=de-xuat', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: `tuan_thu.de_xuat_quy_tac.${quyetDinh}`, entity: 'tt_de_xuat_quy_tac', entityId: deXuatId, after: { ly_do: lyDo.trim() } });
      revalidatePath('/tuan-thu/de-xuat-quy-tac');
      return { ok: true, thongBao: quyetDinh === 'tu_choi' ? 'Đã từ chối đề xuất.' : 'Đã trả về người đề xuất.' };
    }
    // Đồng ý: đếm đồng ý ở cấp này trong vòng hiện tại (bỏ người đã duyệt cấp trước)
    const { data: dyRows } = await sb.from('tt_de_xuat_quy_tac_duyet').select('nguoi_duyet').eq('de_xuat_id', deXuatId).eq('cap', dx.cap_cho).eq('vong', dx.vong).eq('quyet_dinh', 'dong_y');
    const dongY = await idTheoEmail(((dyRows ?? []) as any[]).map((r) => r.nguoi_duyet));
    const kq = capDaQua(capCho(cap), xet.duoc, dx.nguoi_de_xuat_id ?? '', dongY);
    if (!kq.qua && !xet.ngoaiLe && !(laAdmin && !xet.duoc.length)) {
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_quy_tac.dong_y', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
      return { ok: true, thongBao: 'Đã đồng ý. Còn người khác cần đồng ý ở cấp này.' };
    }
    // Cấp tiếp: bỏ qua (và báo tin) các cấp chỉ nhận thông tin
    const tiep = capCanDuyetTiep(dsCap, dx.cap_cho + 1);
    for (const c of tiep.chiBaoTin) await thongBaoCap(org, c, { tieuDe: `Thông tin: đề xuất ${dx.hanh_dong === 'xoa' ? 'xoá' : 'sửa'} quy tắc ${dx.ma_quy_tac ?? ''} đã qua cấp ${dx.cap_cho}`, noiDung: 'Bạn ở cấp chỉ nhận thông tin, không cần quyết định.', lienKet: '/tuan-thu/viec?tab=de-xuat', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
    if (tiep.cap) {
      await sb.from('tt_de_xuat_quy_tac').update({ cap_cho: tiep.cap.so }).eq('id', deXuatId);
      await thongBaoCapHienTai(org, deXuatId);
      revalidatePath('/tuan-thu/de-xuat-quy-tac');
      return { ok: true, thongBao: `Đã qua cấp ${dx.cap_cho}, chuyển cấp ${tiep.cap.so}.` };
    }
    // Hết cấp: áp dụng thay đổi vào quy tắc (đề xuất xoá → xoá quy tắc, SQL 96)
    if (dx.hanh_dong === 'xoa') {
      const { xoaQuyTacThat } = await import('@/lib/tuan-thu/xoa-quy-tac');
      const { data: qtXoa } = dx.quy_tac_id ? await sb.from('tt_quy_tac').select('*').eq('org_id', org).eq('id', dx.quy_tac_id).maybeSingle() : { data: null };
      if (qtXoa) await xoaQuyTacThat(org, qtXoa, { id: n.id, email: n.email }, { de_xuat: deXuatId, nguoi_de_xuat: dx.nguoi_de_xuat });
      await sb.from('tt_de_xuat_quy_tac').update({ trang_thai: 'da_duyet', quyet_luc: new Date().toISOString() }).eq('id', deXuatId);
      if (dx.nguoi_de_xuat_id) await thongBaoNguoi([{ id: dx.nguoi_de_xuat_id, email: dx.nguoi_de_xuat }], { tieuDe: `Đề xuất xoá quy tắc ${dx.ma_quy_tac ?? ''} đã được duyệt`, noiDung: qtXoa ? 'Quy tắc đã bị xoá.' : 'Quy tắc đã không còn từ trước.', lienKet: '/tuan-thu/viec?tab=de-xuat', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
      revalidatePath('/tuan-thu/quy-tac', 'layout'); revalidatePath('/tuan-thu/de-xuat-quy-tac');
      return { ok: true, thongBao: 'Đã duyệt đủ. Quy tắc đã bị xoá.' };
    }
    const { error } = await sb.from('tt_quy_tac').update({ noi_dung: dx.noi_dung_moi, gia_tri: dx.gia_tri_moi, can_cu: dx.can_cu_moi }).eq('org_id', org).eq('id', dx.quy_tac_id);
    if (error) throw new Error(error.message);
    await sb.from('tt_de_xuat_quy_tac').update({ trang_thai: 'da_duyet', quyet_luc: new Date().toISOString() }).eq('id', deXuatId);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_quy_tac.da_duyet', entity: 'tt_quy_tac', entityId: dx.quy_tac_id, after: { de_xuat: deXuatId } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: 'Đã duyệt đủ. Quy tắc đã được cập nhật.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}


/** Người đề xuất chỉnh và gửi lại đề xuất đã bị trả về. Bắt đầu lại từ cấp 1 với vòng mới. */
export async function guiLaiDeXuatQuyTac(deXuatId: string, noiDung: string, giaTri: string, canCu: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n) throw new Error('Chưa có quyền Tuân thủ.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx } = await sb.from('tt_de_xuat_quy_tac').select('*').eq('org_id', org).eq('id', deXuatId).single();
    if (!dx || dx.trang_thai !== 'tra_ve') throw new Error('Chỉ gửi lại đề xuất đang bị trả về.');
    if (dx.hanh_dong === 'xoa') { noiDung = dx.noi_dung_moi; giaTri = dx.gia_tri_moi ?? ''; canCu = dx.can_cu_moi ?? ''; if (!dx.quy_tac_id) throw new Error('Quy tắc không còn; không cần gửi lại.'); }
    if (!noiDung.trim()) throw new Error('Nội dung không được để trống.');
    if (dx.nguoi_de_xuat_id !== n.id) throw new Error('Chỉ người đề xuất gửi lại.');
    const { data: csGl } = await sb.from('tt_chinh_sach_quy_tac').select('cap, so_cap').eq('id', dx.chinh_sach_id).maybeSingle();
    const dau = capCanDuyetTiep(chuoiChinhSach((csGl?.cap ?? []) as any[], csGl?.so_cap), 1).cap;
    if (!dau) throw new Error('Chính sách của đề xuất không còn cấp cần duyệt; admin xử lý.');
    const { error } = await sb.from('tt_de_xuat_quy_tac').update({ noi_dung_moi: noiDung.trim(), gia_tri_moi: giaTri.trim() || null, can_cu_moi: canCu.trim() || null, trang_thai: 'cho_duyet', cap_cho: dau.so, vong: (dx.vong ?? 1) + 1, ly_do: null, quyet_luc: null }).eq('id', deXuatId);
    if (error) throw new Error(error.message);
    await thongBaoCapHienTai(org, deXuatId);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_quy_tac.gui_lai', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
    revalidatePath('/tuan-thu/de-xuat-quy-tac');
    return { ok: true, thongBao: `Đã gửi lại đề xuất. Bắt đầu duyệt từ cấp ${dau.so}.` };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}


/** Đề xuất sửa quy tắc đang chờ người này duyệt ở cấp hiện tại. */
export async function deXuatQuyTacChoNguoi(org: string, userId: string): Promise<string[]> {
  const sb = supabaseAdmin();
  const { data: dxs } = await sb.from('tt_de_xuat_quy_tac').select('id, chinh_sach_id, cap_cho').eq('org_id', org).eq('trang_thai', 'cho_duyet');
  const out: string[] = [];
  for (const d of (dxs ?? []) as any[]) {
    const { data: cs } = await sb.from('tt_chinh_sach_quy_tac').select('cap, so_cap').eq('id', d.chinh_sach_id).maybeSingle();
    const cap = chuoiChinhSach((cs?.cap ?? []) as any[], cs?.so_cap).find((c) => c.so === d.cap_cho);
    if (!cap) continue;
    if ((await nguoiDuocDuyetCap(org, cap)).includes(userId)) out.push(d.id);
  }
  return out;
}
