import { supabaseAdmin } from '@/lib/supabase/admin';
import { diaChiApp, ghiLoiEmail } from './dia-chi-app';
import { pushNotify } from '@/lib/notify';
import { sendMail } from '@/lib/google/gmail';
import { fmtVnd, nhanThang } from './db';
import { PhongBan, TEN_PHONG_BAN } from './types';
import { laBuocCuoiDuyet } from './cau-hinh';
import { docCauHinhLanChay } from './cau-hinh-db';

/**
 * Báo cho head của từng phòng ban (chuông + email nội bộ). Không bao giờ ném lỗi ra ngoài:
 * thông báo hỏng không được làm gãy luồng duyệt.
 */
export async function baoChoPhongBan(lanId: string, pbs: PhongBan[], suKien: 'xu_ly' | 'cho_ceo' | 'chan' | 'go_chan', ghiChu?: string) {
  try {
    const sb = supabaseAdmin();
    const { data: lc } = await sb.from('tt_lan_chay').select('*, tt_hop_dong(ma_khach)').eq('id', lanId).single();
    if (!lc) return;
    const cauHinh = await docCauHinhLanChay(lc);
    const ky = `${(lc as any).tt_hop_dong?.ma_khach} ${nhanThang(lc.thang, lc.dot)}`;
    const link = `/tuan-thu/chay/${lanId}`;
    const appUrl = diaChiApp();
    const { data: cb } = await sb.from('tt_canh_bao').select('phong_ban, muc_do, noi_dung, so_tien').eq('lan_chay_id', lanId);
    const { data: tv } = await sb.from('tt_thanh_vien').select('*, profiles(email, is_active)').eq('org_id', lc.org_id).in('phong_ban', pbs);
    for (const t of (tv ?? []) as any[]) {
      if ((t.ngung === true || t.profiles?.is_active === false)) continue; // người đã ngưng (SQL 92) không nhận việc
      const pb = t.phong_ban as PhongBan;
      const cua = (cb ?? []).filter((c: any) => c.phong_ban === pb && c.muc_do !== 'theo_doi');
      const chan = cua.filter((c: any) => c.muc_do === 'chan_gui').length;
      const tieuDe = suKien === 'xu_ly' ? `Bảng kê ${ky}: ${cua.length} cảnh báo thuộc ${TEN_PHONG_BAN[pb]}${chan ? ` (${chan} chặn gửi)` : ''}`
        : suKien === 'cho_ceo' ? (laBuocCuoiDuyet(cauHinh, pb) ? `Bảng kê ${ky} chờ CEO duyệt` : `Bảng kê ${ky} đã chuyển CEO — chặn ngay nếu cần`)
        : suKien === 'chan' ? `Bảng kê ${ky} đang bị chặn` : `Bảng kê ${ky} đã gỡ chặn`;
      const noiDung = suKien === 'xu_ly'
        ? cua.slice(0, 5).map((c: any) => `• ${c.noi_dung}${c.so_tien != null ? ` (${fmtVnd(c.so_tien)}đ)` : ''}`).join('\n') + (cua.length ? '\nKhông cần duyệt; chỉ chặn hoặc trả về nếu cần kiểm soát.' : '')
        : ghiChu ?? '';
      await pushNotify({ tieuDe, noiDung, muc: suKien === 'chan' || chan ? 'canh_bao' : 'info', lienKet: link, userId: t.user_id, entity: 'tt_lan_chay', entityId: lanId });
      const email = t.profiles?.email;
      if (email && (suKien !== 'xu_ly' || cua.length)) {
        await sendMail({ to: email, subject: `[Tuân thủ bảng kê] ${tieuDe}`,
          html: `<p>${tieuDe}</p>${noiDung ? `<pre style="font-family:Arial;white-space:pre-wrap">${noiDung.replace(/</g, '&lt;')}</pre>` : ''}<p><a href="${appUrl}${link}">Mở lần chạy</a></p>` }).catch(ghiLoiEmail('thông báo'));
      }
    }
    // CEO (chức vụ) và người được cấp quyền xem báo cáo: nhận việc cần quyết
    const coChanGui = (cb ?? []).some((c: any) => c.muc_do === 'chan_gui');
    const canBaoCeo = suKien === 'cho_ceo' || suKien === 'chan' || suKien === 'go_chan' || (suKien === 'xu_ly' && coChanGui);
    if (canBaoCeo) {
      const daBao = new Set((tv ?? []).map((t: any) => t.user_id));
      const [{ data: ceo }, { data: qs }] = await Promise.all([
        sb.from('tt_thanh_vien').select('*, profiles(email, is_active)').eq('org_id', lc.org_id).eq('phong_ban', 'ceo'),
        sb.from('tt_quyen').select('user_id').eq('org_id', lc.org_id).in('quyen', ['xem_bao_cao', 'quan_tri']),
      ]);
      const tieuDeCeo = suKien === 'xu_ly' ? `Bảng kê ${ky} có cảnh báo chặn gửi`
        : suKien === 'cho_ceo' ? `Bảng kê ${ky} chờ CEO duyệt`
        : suKien === 'chan' ? `Bảng kê ${ky} đang bị chặn` : `Bảng kê ${ky} đã gỡ chặn`;
      for (const r of [...(ceo ?? []), ...(qs ?? [])] as any[]) {
        if (daBao.has(r.user_id) || (r.ngung === true || r.profiles?.is_active === false)) continue;
        daBao.add(r.user_id);
        await pushNotify({ tieuDe: tieuDeCeo, noiDung: ghiChu ?? '', muc: suKien === 'xu_ly' ? 'canh_bao' : (suKien === 'chan' ? 'canh_bao' : 'info'), lienKet: link, userId: r.user_id, entity: 'tt_lan_chay', entityId: lanId });
      }
      // Email cho CEO (chức vụ) khi có việc cần quyết; các trường hợp khác chỉ có chuông trong app
      if (suKien === 'cho_ceo' || suKien === 'chan' || suKien === 'go_chan') {
        const daGuiEmail = new Set((tv ?? []).filter((t: any) => t.profiles?.email).map((t: any) => t.user_id));
        for (const r of (ceo ?? []) as any[]) {
          const email = r.profiles?.email;
          if (!email || daGuiEmail.has(r.user_id) || (r.ngung === true || r.profiles?.is_active === false)) continue;
          await sendMail({ to: email, subject: `[Tuân thủ bảng kê] ${tieuDeCeo}`,
            html: `<p>${tieuDeCeo}</p><p><a href="${appUrl}${link}">Mở lần chạy</a></p>` }).catch(ghiLoiEmail('thông báo'));
        }
      }
    }
  } catch (e) { console.error('[tuan-thu thong bao]', e); }
}

/**
 * Việc mới cho một hoặc nhiều phòng: chuông trong app và email cho từng người thuộc phòng đó.
 * Dùng cho việc không gắn với bước của bảng kê: bảng kê mới, đề xuất sửa đổi, quy tắc chờ chốt.
 */
export async function thongBaoPhong(orgId: string, roles: string[], việc: { tieuDe: string; noiDung?: string; lienKet: string; entity?: string; entityId?: string }) {
  if (!roles.length) return;
  try {
    const sb = supabaseAdmin();
    const { data: tv } = await sb.from('tt_thanh_vien').select('*, profiles(email, is_active)').eq('org_id', orgId).in('phong_ban', roles);
    const daGui = new Set<string>();
    const appUrl = diaChiApp();
    for (const t of (tv ?? []) as any[]) {
      if (daGui.has(t.user_id) || (t.ngung === true || t.profiles?.is_active === false)) continue;
      daGui.add(t.user_id);
      await pushNotify({ tieuDe: việc.tieuDe, noiDung: việc.noiDung, muc: 'info', lienKet: việc.lienKet, userId: t.user_id, entity: việc.entity, entityId: việc.entityId });
      const email = t.profiles?.email;
      if (email) await sendMail({ to: email, subject: `[Tuân thủ bảng kê] ${việc.tieuDe}`,
        html: `<p>${việc.tieuDe}</p>${việc.noiDung ? `<pre style="font-family:Arial;white-space:pre-wrap">${việc.noiDung.replace(/</g, '&lt;')}</pre>` : ''}<p><a href="${appUrl}${việc.lienKet}">Mở việc</a></p>` }).catch(ghiLoiEmail('thông báo'));
    }
  } catch (e) { console.error('[thong bao phong]', e); }
}

/** Người quản trị Tuân thủ của tổ chức: vai trò admin của ứng dụng hoặc được cấp quyền quản trị. */
export async function nguoiQuanTri(orgId: string): Promise<{ id: string; email: string | null }[]> {
  const sb = supabaseAdmin();
  const { data: mem } = await sb.from('tt_nguoi_to_chuc').select('user_id').eq('org_id', orgId);
  const ids = (mem ?? []).map((m: any) => m.user_id);
  if (!ids.length) return [];
  const { data: pf } = await sb.from('profiles').select('id, email, role').in('id', ids);
  const { data: q } = await sb.from('tt_quyen').select('user_id').eq('org_id', orgId).eq('quyen', 'quan_tri');
  const quanTri = new Set((q ?? []).map((x: any) => x.user_id));
  return (pf ?? []).filter((p: any) => p.role === 'admin' || quanTri.has(p.id)).map((p: any) => ({ id: p.id, email: p.email ?? null }));
}

/** Gửi một việc cho những người cụ thể (chuông + email). */
export async function thongBaoNguoi(nguoi: { id: string; email: string | null }[], việc: { tieuDe: string; noiDung?: string; lienKet: string; entity?: string; entityId?: string }) {
  const appUrl = diaChiApp();
  for (const u of nguoi) {
    try {
      await pushNotify({ tieuDe: việc.tieuDe, noiDung: việc.noiDung, muc: 'info', lienKet: việc.lienKet, userId: u.id, entity: việc.entity, entityId: việc.entityId });
      if (u.email) await sendMail({ to: u.email, subject: `[Tuân thủ bảng kê] ${việc.tieuDe}`,
        html: `<p>${việc.tieuDe}</p>${việc.noiDung ? `<p>${việc.noiDung.replace(/</g, '&lt;')}</p>` : ''}<p><a href="${appUrl}${việc.lienKet}">Mở việc</a></p>` }).catch(ghiLoiEmail('thông báo'));
    } catch (e) { console.error('[thong bao nguoi]', e); }
  }
}

/**
 * Báo người duyệt của một cấp { loai, gia_tri }. Người đã ngưng (SQL 92) không nhận; cấp không còn ai
 * thì báo admin của tổ chức, ghi rõ việc được chuyển về admin.
 */
export async function thongBaoCap(org: string, cap: { loai?: string; gia_tri?: string }, việc: { tieuDe: string; noiDung?: string; lienKet: string; entity?: string; entityId?: string }) {
  try {
    const { nguoiCuaCap } = await import('./nguoi-ngung');
    const { ds, veAdmin } = await nguoiCuaCap(org, cap);
    if (!ds.length) return;
    const { data: pf } = await supabaseAdmin().from('profiles').select('id, email').in('id', ds);
    const email = new Map(((pf ?? []) as any[]).map((p) => [p.id, p.email ?? null]));
    const v = veAdmin ? { ...việc, noiDung: `${việc.noiDung ?? ''}${việc.noiDung ? '\n' : ''}Người duyệt của cấp này đã ngưng hoạt động nên việc chuyển cho admin. Có thể chuyển hẳn cho người khác ở Cấu hình → Người dùng.` } : việc;
    await thongBaoNguoi(ds.map((id) => ({ id, email: email.get(id) ?? null })), v);
  } catch (e) { console.error('[thong bao cap]', e); }
}
