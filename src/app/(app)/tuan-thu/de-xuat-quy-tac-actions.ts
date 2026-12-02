'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { capDaQua } from '@/lib/tuan-thu/duyet-cap';
import { thongBaoNguoi, thongBaoPhong } from '@/lib/tuan-thu/thong-bao';
import { writeAudit } from '@/lib/audit';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };

/** Người được duyệt ở một cấp: người cụ thể, hoặc mọi thành viên của phòng. */
export async function nguoiDuocDuyetCap(org: string, cap: any): Promise<string[]> {
  const sb = supabaseAdmin();
  if (cap.loai === 'nguoi') return [cap.gia_tri];
  const { data } = await sb.from('tt_thanh_vien').select('user_id').eq('org_id', org).eq('phong_ban', cap.gia_tri);
  return ((data ?? []) as any[]).map((x) => x.user_id);
}

/** Báo người duyệt của cấp hiện tại của một đề xuất (chuông và email). */
export async function thongBaoCapHienTai(org: string, deXuatId: string) {
  const sb = supabaseAdmin();
  const { data: dx } = await sb.from('tt_de_xuat_quy_tac').select('chinh_sach_id, cap_cho, quy_tac_id, nguoi_de_xuat').eq('id', deXuatId).single();
  if (!dx?.chinh_sach_id) return;
  const { data: cs } = await sb.from('tt_chinh_sach_quy_tac').select('cap').eq('id', dx.chinh_sach_id).single();
  const cap = ((cs?.cap ?? []) as any[]).find((c) => c.so === dx.cap_cho);
  if (!cap) return;
  const { data: qt } = await sb.from('tt_quy_tac').select('ma').eq('id', dx.quy_tac_id).single();
  const viec = { tieuDe: `Đề xuất sửa quy tắc ${qt?.ma ?? ''} chờ bạn duyệt`, noiDung: `Người đề xuất: ${dx.nguoi_de_xuat}. Mở Việc của tôi để xem và quyết định.`, lienKet: '/tuan-thu/viec', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId };
  if (cap.loai === 'nguoi') {
    const { data: pf } = await sb.from('profiles').select('id, email').eq('id', cap.gia_tri).maybeSingle();
    await thongBaoNguoi([{ id: cap.gia_tri, email: (pf as any)?.email ?? null }], viec);
  }
  else await thongBaoPhong(org, [cap.gia_tri], viec);
}

/** Người duyệt quyết định một đề xuất ở cấp hiện tại: đồng ý, từ chối, hoặc trả về người đề xuất. */
export async function quyetDinhDeXuatQuyTac(deXuatId: string, quyetDinh: 'dong_y' | 'tu_choi' | 'tra_ve', lyDo: string): Promise<KQ> {
  try {
    const n = await nguoiTT();
    if (!n) throw new Error('Chưa có quyền Tuân thủ.');
    if (quyetDinh !== 'dong_y' && !lyDo.trim()) throw new Error('Ghi lý do khi từ chối hoặc trả về.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx } = await sb.from('tt_de_xuat_quy_tac').select('*').eq('org_id', org).eq('id', deXuatId).single();
    if (!dx || dx.trang_thai !== 'cho_duyet') throw new Error('Đề xuất không còn chờ duyệt.');
    if (dx.nguoi_de_xuat_id === n.id) throw new Error('Không tự duyệt đề xuất của chính mình.');
    const { data: cs } = await sb.from('tt_chinh_sach_quy_tac').select('cap').eq('id', dx.chinh_sach_id).maybeSingle();
    const cap = ((cs?.cap ?? []) as any[]).find((c) => c.so === dx.cap_cho);
    if (!cap) throw new Error('Chính sách của đề xuất không còn; chỉ admin xử lý.');
    const duoc = await nguoiDuocDuyetCap(org, cap);
    const laAdmin = n.laAdmin || coQuyen(n, 'quan_tri');
    if (!duoc.includes(n.id) && !laAdmin) throw new Error('Bạn không thuộc người được duyệt ở cấp này.');
    await sb.from('tt_de_xuat_quy_tac_duyet').insert({ org_id: org, de_xuat_id: deXuatId, cap: dx.cap_cho, vong: dx.vong, nguoi_duyet: n.email, quyet_dinh: quyetDinh, ly_do: lyDo.trim() || null });
    if (quyetDinh === 'tu_choi' || quyetDinh === 'tra_ve') {
      await sb.from('tt_de_xuat_quy_tac').update({ trang_thai: quyetDinh === 'tu_choi' ? 'tu_choi' : 'tra_ve', ly_do: lyDo.trim(), quyet_luc: new Date().toISOString() }).eq('id', deXuatId);
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: `tuan_thu.de_xuat_quy_tac.${quyetDinh}`, entity: 'tt_de_xuat_quy_tac', entityId: deXuatId, after: { ly_do: lyDo.trim() } });
      revalidatePath('/tuan-thu/de-xuat-quy-tac');
      return { ok: true, thongBao: quyetDinh === 'tu_choi' ? 'Đã từ chối đề xuất.' : 'Đã trả về người đề xuất.' };
    }
    // Đồng ý: đếm đồng ý ở cấp này
    const { data: dyRows } = await sb.from('tt_de_xuat_quy_tac_duyet').select('nguoi_duyet').eq('de_xuat_id', deXuatId).eq('cap', dx.cap_cho).eq('vong', dx.vong).eq('quyet_dinh', 'dong_y');
    const emailDuocDuyet = new Set<string>(); // đồng ý được theo email người duyệt; quy đổi về id khi tính
    const { data: pf } = await sb.from('profiles').select('id, email').in('id', duoc.length ? duoc : ['00000000-0000-0000-0000-000000000000']);
    for (const p of (pf ?? []) as any[]) if ((dyRows ?? []).some((r: any) => r.nguoi_duyet === p.email)) emailDuocDuyet.add(p.id);
    const kq = capDaQua(cap, duoc, dx.nguoi_de_xuat_id ?? '', Array.from(emailDuocDuyet));
    if (!kq.qua) {
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_quy_tac.dong_y', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
      return { ok: true, thongBao: 'Đã đồng ý. Còn người khác cần đồng ý ở cấp này.' };
    }
    if (dx.cap_cho < dx.tong_cap) {
      await sb.from('tt_de_xuat_quy_tac').update({ cap_cho: dx.cap_cho + 1 }).eq('id', deXuatId);
      await thongBaoCapHienTai(org, deXuatId);
      return { ok: true, thongBao: 'Đã qua cấp này, chuyển cấp tiếp theo.' };
    }
    // Hết cấp: áp dụng thay đổi vào quy tắc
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
    if (!noiDung.trim()) throw new Error('Nội dung không được để trống.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx } = await sb.from('tt_de_xuat_quy_tac').select('*').eq('org_id', org).eq('id', deXuatId).single();
    if (!dx || dx.trang_thai !== 'tra_ve') throw new Error('Chỉ gửi lại đề xuất đang bị trả về.');
    if (dx.nguoi_de_xuat_id !== n.id) throw new Error('Chỉ người đề xuất gửi lại.');
    const { error } = await sb.from('tt_de_xuat_quy_tac').update({ noi_dung_moi: noiDung.trim(), gia_tri_moi: giaTri.trim() || null, can_cu_moi: canCu.trim() || null, trang_thai: 'cho_duyet', cap_cho: 1, vong: (dx.vong ?? 1) + 1, ly_do: null, quyet_luc: null }).eq('id', deXuatId);
    if (error) throw new Error(error.message);
    await thongBaoCapHienTai(org, deXuatId);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_quy_tac.gui_lai', entity: 'tt_de_xuat_quy_tac', entityId: deXuatId });
    revalidatePath('/tuan-thu/de-xuat-quy-tac');
    return { ok: true, thongBao: 'Đã gửi lại đề xuất. Bắt đầu duyệt từ cấp 1.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}


/** Đề xuất sửa quy tắc đang chờ người này duyệt ở cấp hiện tại. */
export async function deXuatQuyTacChoNguoi(org: string, userId: string): Promise<string[]> {
  const sb = supabaseAdmin();
  const { data: dxs } = await sb.from('tt_de_xuat_quy_tac').select('id, chinh_sach_id, cap_cho').eq('org_id', org).eq('trang_thai', 'cho_duyet');
  const out: string[] = [];
  for (const d of (dxs ?? []) as any[]) {
    const { data: cs } = await sb.from('tt_chinh_sach_quy_tac').select('cap').eq('id', d.chinh_sach_id).maybeSingle();
    const cap = ((cs?.cap ?? []) as any[]).find((c) => c.so === d.cap_cho);
    if (!cap) continue;
    if ((await nguoiDuocDuyetCap(org, cap)).includes(userId)) out.push(d.id);
  }
  return out;
}
