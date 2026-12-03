'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { writeAudit } from '@/lib/audit';
import { quetThamChieu } from '@/lib/tuan-thu/chuyen-viec-db';
import { idAdminToChuc, laNgung } from '@/lib/tuan-thu/nguoi-ngung';
import { thongBaoNguoi } from '@/lib/tuan-thu/thong-bao';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };
const VAI_TRO = ['user', 'admin', 'ke_toan'] as const;
type VaiTro = (typeof VAI_TRO)[number];

async function admin() {
  const n = await nguoiTT();
  if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) throw new Error('Chỉ admin quản lý người dùng.');
  return n;
}

const khoaTu = (ten: string) => ten.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Tạo phòng ban mới trong tổ chức (khi chọn tên chưa có). */
export async function taoPhongBan(ten: string): Promise<KQ> {
  try {
    const n = await admin();
    const t = ten.trim();
    if (!t) throw new Error('Nhập tên phòng ban.');
    const key = khoaTu(t);
    if (!key) throw new Error('Tên phòng ban không hợp lệ.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: cu } = await sb.from('tt_role').select('key, thu_tu').eq('org_id', org);
    if ((cu ?? []).some((r: any) => r.key === key)) return { ok: true, thongBao: 'Phòng ban đã có.' };
    const thuTu = Math.max(0, ...((cu ?? []) as any[]).map((r) => r.thu_tu ?? 0)) + 1;
    const { error } = await sb.from('tt_role').insert({ org_id: org, key, ten: t, thu_tu: thuTu, kich_hoat: false });
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tao_phong_ban', entity: 'tt_role', entityId: key, after: { ten: t } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: `Đã tạo phòng ban ${t}.` };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Ghi chức vụ mới vào danh sách của tổ chức (nếu chưa có). */
async function bamChucVu(org: string, chucVu: string) {
  const t = chucVu.trim();
  if (!t) return null;
  await supabaseAdmin().from('tt_chuc_vu').upsert({ org_id: org, ten: t }, { onConflict: 'org_id,ten' });
  return t;
}

/** Lưu thông tin người dùng trong Tuân thủ: họ tên, phòng chính, chức vụ, vai trò. Email không đổi. */
export async function luuNguoiDung(userId: string, ho: { ten: string; phong: string; chucVu: string; vaiTro: string }): Promise<KQ> {
  try {
    const n = await admin();
    if (!(VAI_TRO as readonly string[]).includes(ho.vaiTro)) throw new Error('Vai trò hệ thống không hợp lệ.');
    const vaiTro = ho.vaiTro as VaiTro;
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    if (!ho.phong) throw new Error('Chọn phòng ban chính.');
    const { data: pb } = await sb.from('tt_role').select('key').eq('org_id', org).eq('key', ho.phong).maybeSingle();
    if (!pb) throw new Error('Phòng ban không có trong tổ chức.');
    if (ho.ten.trim()) await sb.from('profiles').update({ full_name: ho.ten.trim() }).eq('id', userId);
    const chucVu = await bamChucVu(org, ho.chucVu);
    const { data: co } = await sb.from('tt_thanh_vien').select('user_id').eq('user_id', userId).eq('org_id', org).maybeSingle();
    if (co) {
      const { error } = await sb.from('tt_thanh_vien').update({ phong_ban: ho.phong, chuc_vu: chucVu, vai_tro: vaiTro }).eq('user_id', userId).eq('org_id', org);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from('tt_thanh_vien').insert({ user_id: userId, org_id: org, phong_ban: ho.phong, chuc_vu: chucVu, vai_tro: vaiTro });
      if (error) throw new Error(error.message);
    }
    // Quyền quản trị Tuân thủ theo vai trò Admin
    await sb.from('tt_quyen').delete().eq('user_id', userId).eq('org_id', org).eq('quyen', 'quan_tri');
    if (vaiTro === 'admin') await sb.from('tt_quyen').insert({ user_id: userId, org_id: org, quyen: 'quan_tri' });
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_nguoi_dung', entity: 'tt_thanh_vien', entityId: userId, after: { phong: ho.phong, chuc_vu: chucVu, vai_tro: vaiTro } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã lưu.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Gỡ người dùng khỏi Tuân thủ (không xoá tài khoản trong Xperise). */
export async function goNguoiDungKhoiTuanThu(userId: string): Promise<KQ> {
  try {
    const n = await admin();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    if (userId === n.id) throw new Error('Không thể gỡ chính mình.');
    // Không gỡ người đang được chỉ định duyệt việc chờ: phải chuyển việc trước
    const { deXuatAgentChoToi } = await import('../agent/chung-actions');
    const { data: pf } = await sb.from('profiles').select('email').eq('id', userId).maybeSingle();
    const agentCho = await deXuatAgentChoToi(org, { id: userId, email: (pf as any)?.email ?? '', laAdmin: false, quyen: [], phong_ban: null } as any);
    const { deXuatQuyTacChoNguoi } = await import('../de-xuat-quy-tac-actions');
    const quyTacCho = await deXuatQuyTacChoNguoi(org, userId);
    const tc = await quetThamChieu(org, userId, null);
    const tong = agentCho.length + quyTacCho.length + tc.tong;
    if (tong > 0) throw new Error(`Người này đang được chỉ định đích danh ở ${tong} chỗ (${[agentCho.length + quyTacCho.length ? `${agentCho.length + quyTacCho.length} đề xuất chờ` : '', ...tc.chiTiet.map((x) => `${x.nhan}: ${x.so}`)].filter(Boolean).join('; ')}). Bấm "Chuyển việc" để giao cho người khác trước khi gỡ, hoặc bấm "Ngưng" để việc tạm về admin.`);
    await sb.from('tt_quyen').delete().eq('user_id', userId).eq('org_id', org);
    const { error } = await sb.from('tt_thanh_vien').delete().eq('user_id', userId).eq('org_id', org);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.go_nguoi_dung', entity: 'tt_thanh_vien', entityId: userId });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã gỡ khỏi Tuân thủ.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Đổi tên hiển thị của phòng ban (mã phòng không đổi, vì mã đang được dùng trong bước duyệt và quy tắc). */
export async function doiTenPhongBan(key: string, tenMoi: string): Promise<KQ> {
  try {
    const n = await admin();
    const t = tenMoi.trim();
    if (!t) throw new Error('Tên phòng ban không được để trống.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { error } = await sb.from('tt_role').update({ ten: t }).eq('org_id', org).eq('key', key);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.doi_ten_phong_ban', entity: 'tt_role', entityId: key, after: { ten: t } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã đổi tên phòng ban.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Xoá phòng ban. Chỉ khi không còn người nào thuộc phòng và không được dùng trong quy trình duyệt. */
export async function xoaPhongBan(key: string): Promise<KQ> {
  try {
    const n = await admin();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { count: nguoi } = await sb.from('tt_thanh_vien').select('user_id', { count: 'exact', head: true }).eq('org_id', org).eq('phong_ban', key);
    if (nguoi) throw new Error(`Còn ${nguoi} người trong phòng này. Chuyển họ sang phòng khác trước.`);
    const { count: buoc } = await sb.from('tt_buoc_quy_trinh').select('key', { count: 'exact', head: true }).eq('org_id', org).eq('role_key', key);
    if (buoc) throw new Error(`Phòng này đang được dùng trong ${buoc} bước duyệt. Gỡ khỏi chuỗi bước trước.`);
    const { error } = await sb.from('tt_role').delete().eq('org_id', org).eq('key', key);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_phong_ban', entity: 'tt_role', entityId: key });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã xoá phòng ban.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

const loiSql92 = (m: string) => (/ngung/.test(m) ? 'Cần chạy SQL 92 (92_tuan_thu_nguoi_ngung.sql).' : m);
const LIEN_KET_NGUOI_DUNG = '/tuan-thu/cau-hinh';

/**
 * Ngưng (người đã nghỉ) hoặc kích hoạt lại một người trong Tuân thủ. Người ngưng không vào được Tuân thủ,
 * không nhận việc; cấp duyệt chỉ định họ tự chuyển về admin, bước bảng kê chỉ định họ về cả phòng.
 * Ngưng xong báo admin số chỗ đang chỉ định đích danh người này để chuyển hẳn cho người khác.
 */
export async function ngungNguoiDung(userId: string, ngung: boolean): Promise<KQ> {
  try {
    const n = await admin();
    if (userId === n.id && ngung) throw new Error('Không thể ngưng chính mình.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: tv, error: e0 } = await sb.from('tt_thanh_vien').select('user_id').eq('user_id', userId).eq('org_id', org).maybeSingle();
    if (e0) throw new Error(e0.message);
    if (!tv) throw new Error('Người này chưa ở trong Tuân thủ.');
    const { error } = await sb.from('tt_thanh_vien').update({ ngung, ngung_luc: ngung ? new Date().toISOString() : null }).eq('user_id', userId).eq('org_id', org);
    if (error) throw new Error(loiSql92(error.message));
    const { data: pf } = await sb.from('profiles').select('email, full_name').eq('id', userId).maybeSingle();
    const ten = (pf as any)?.full_name || (pf as any)?.email || userId;
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: ngung ? 'tuan_thu.ngung_nguoi_dung' : 'tuan_thu.kich_hoat_nguoi_dung', entity: 'tt_thanh_vien', entityId: userId });
    let thongBao = ngung ? `Đã ngưng ${ten}.` : `Đã kích hoạt lại ${ten}.`;
    if (ngung) {
      const tc = await quetThamChieu(org, userId, null);
      const ids = (await idAdminToChuc(org));
      const { data: ad } = ids.length ? await sb.from('profiles').select('id, email').in('id', ids) : { data: [] as any[] };
      const chiTiet = tc.chiTiet.map((x) => `• ${x.nhan}: ${x.so}`).join('\n');
      await thongBaoNguoi(((ad ?? []) as any[]).map((a) => ({ id: a.id, email: a.email ?? null })), {
        tieuDe: `${ten} đã ngưng trong Tuân thủ${tc.tong ? ` — ${tc.tong} chỗ duyệt tạm chuyển về admin` : ''}`,
        noiDung: tc.tong
          ? `Các cấp duyệt chỉ định đích danh người này tạm do admin duyệt; bước bảng kê chỉ định người này về cả phòng của bước.\n${chiTiet}\nMở Cấu hình → Người dùng, bấm "Chuyển việc" để giao hẳn cho người khác.`
          : 'Người này không còn được chỉ định đích danh ở chuỗi duyệt nào.',
        lienKet: LIEN_KET_NGUOI_DUNG, entity: 'tt_thanh_vien', entityId: userId,
      });
      if (tc.tong) thongBao += ` ${tc.tong} chỗ chỉ định đích danh tạm chuyển về admin (đã báo admin).`;
    }
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Số chỗ đang chỉ định đích danh một người (để hiện trước khi chuyển việc). */
export async function demViecNguoi(userId: string): Promise<{ ok: true; tong: number; chiTiet: { nhan: string; so: number }[] } | { ok: false; loi: string }> {
  try {
    await admin();
    const r = await quetThamChieu(await toChucHienTai(), userId, null);
    return { ok: true, ...r };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/**
 * Chuyển việc: thay người `tuId` bằng `denId` ở mọi chuỗi duyệt, chính sách và bước bảng kê
 * (đề xuất đang chờ, lần chạy chưa gửi, cấu hình mặc định và riêng theo khách). Báo người nhận.
 */
export async function chuyenViecNguoi(tuId: string, denId: string): Promise<KQ> {
  try {
    const n = await admin();
    if (!denId || tuId === denId) throw new Error('Chọn người nhận khác người cần chuyển.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: den } = await sb.from('tt_thanh_vien').select('*, profiles(email, full_name, is_active)').eq('user_id', denId).eq('org_id', org).maybeSingle();
    if (!den) throw new Error('Người nhận chưa ở trong Tuân thủ.');
    if (laNgung(den as any)) throw new Error('Người nhận đang ngưng.');
    const r = await quetThamChieu(org, tuId, denId);
    const { data: pf } = await sb.from('profiles').select('email, full_name').eq('id', tuId).maybeSingle();
    const tenTu = (pf as any)?.full_name || (pf as any)?.email || tuId;
    const tenDen = (den as any).profiles?.full_name || (den as any).profiles?.email || denId;
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.chuyen_viec_nguoi', entity: 'tt_thanh_vien', entityId: tuId, after: { den: denId, tong: r.tong, chi_tiet: r.chiTiet } });
    if (r.tong) await thongBaoNguoi([{ id: denId, email: (den as any).profiles?.email ?? null }], {
      tieuDe: `Bạn được giao việc duyệt của ${tenTu}`,
      noiDung: r.chiTiet.map((x) => `• ${x.nhan}: ${x.so}`).join('\n') + '\nMở Việc của tôi để xem việc đang chờ.',
      lienKet: '/tuan-thu/viec', entity: 'tt_thanh_vien', entityId: tuId,
    });
    revalidatePath('/tuan-thu', 'layout');
    return { ok: true, thongBao: r.tong ? `Đã chuyển ${r.tong} chỗ từ ${tenTu} sang ${tenDen} (đã báo ${tenDen}).` : `${tenTu} không được chỉ định đích danh ở đâu; không có gì để chuyển.` };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}
