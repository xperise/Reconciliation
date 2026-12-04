'use server';

/**
 * Quy tắc chung cho mọi khách (SQL 88). Đề xuất → duyệt theo cấp (chính sách theo loại thay đổi; chưa cấu hình thì admin duyệt)
 * → áp dụng: ghi phiên bản, khách đang kế thừa theo bản mới, khách có bản riêng cùng mã thì giữ riêng và được cảnh báo.
 */
import { SO_CAP_TOI_DA } from '@/lib/tuan-thu/so-cap';
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen, duocLam, type NguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { writeAudit } from '@/lib/audit';
import { capDaQua } from '@/lib/tuan-thu/duyet-cap';
import { capCho, capCanDuyetTiep, chonChuoiThamSo, type CapThamSo } from '@/lib/tuan-thu/chuoi-tham-so';
import { capCanDuyetTruoc, quyetCuaVong, xetCapLienTiep, duocDeXuatChung, duocSuaTrucTiep, type NguoiSuaTrucTiep, goiYNangChung, noiDungCua, viecKhiApChung, TEN_LOAI_CHUNG, type CanhBaoChung, type LoaiThayDoiChung, type QuyTacChung } from '@/lib/tuan-thu/quy-tac-chung';
import { nguoiDuocDuyetCap } from '../de-xuat-quy-tac-actions';
import { thongBaoNguoi, thongBaoPhong, thongBaoCap } from '@/lib/tuan-thu/thong-bao';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };
type SB = ReturnType<typeof supabaseAdmin>;

const CAN_SQL = 'Cần chạy SQL 88 (88_tuan_thu_quy_tac_chung.sql) trên Supabase.';
const loiDb = (m: string) => (/tra_ve|\bvong\b|quyet_dinh_check|trang_thai_check/i.test(m) ? 'Cần chạy SQL 93 (93_tuan_thu_quy_tac_chung_tra_ve.sql) trên Supabase.' : /sua_truc_tiep/i.test(m) ? 'Cần chạy SQL 89 (89_tuan_thu_quy_tac_chung_sua_truc_tiep.sql) trên Supabase.' : /tt_quy_tac_chung|tt_de_xuat_quy_tac_chung|tt_chinh_sach_quy_tac_chung|chung_id|canh_bao_chung|does not exist|schema cache/i.test(m) ? CAN_SQL : m);
const lam = async (fn: () => Promise<KQ>): Promise<KQ> => {
  try { return await fn(); } catch (e) { return { ok: false, loi: loiDb(e instanceof Error ? e.message : String(e)) }; }
};
const LOAI: LoaiThayDoiChung[] = ['them', 'sua', 'sua_nho', 'bo'];
const laQuanTri = (n: NguoiTT) => n.laAdmin || coQuyen(n, 'quan_tri');

export type DeXuatChungNhap = {
  loai: LoaiThayDoiChung; ma: string; phong_ban: string; nhom?: string; noi_dung?: string; gia_tri?: string; can_cu?: string;
  cach_kiem?: string; muc_do?: string; ly_do?: string; tu_quy_tac_id?: string | null;
};

/** Gửi đề xuất thêm / sửa / sửa nhỏ / bỏ một quy tắc chung. Ai cũng gửi được trong phòng của mình; admin cho mọi phòng. */
export async function deXuatQuyTacChung(x: DeXuatChungNhap): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n) throw new Error('Tài khoản chưa được cấp quyền.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    if (!LOAI.includes(x.loai)) throw new Error('Loại thay đổi không hợp lệ.');
    const ma = x.ma.trim().toUpperCase();
    if (!ma) throw new Error('Thiếu mã quy tắc.');
    const { data: hienTai, error: eHt } = await sb.from('tt_quy_tac_chung').select('*').eq('org_id', org).eq('ma', ma).maybeSingle();
    if (eHt) throw new Error(eHt.message);
    if (x.loai === 'them' && hienTai) throw new Error(`Mã ${ma} đã có trong bộ chung; dùng "Sửa nội dung".`);
    if (x.loai !== 'them' && !hienTai) throw new Error(`Mã ${ma} chưa có trong bộ chung.`);
    const phong = hienTai?.phong_ban ?? x.phong_ban;
    if (!duocDeXuatChung(n, phong)) throw new Error('Bạn chỉ đề xuất được quy tắc chung của phòng mình.');
    if (x.loai !== 'bo' && !String(x.noi_dung ?? '').trim()) throw new Error('Nội dung quy tắc không được để trống.');
    const { count } = await sb.from('tt_de_xuat_quy_tac_chung').select('id', { count: 'exact', head: true }).eq('org_id', org).eq('ma', ma).in('trang_thai', ['cho', 'tra_ve']);
    if (count) throw new Error(`Mã ${ma} đang có đề xuất chờ duyệt hoặc bị trả về; xử lý xong rồi gửi tiếp.`);

    // Danh sách khách đang có quy tắc giống (khi nâng từ quy tắc riêng của một khách)
    let khachCo: string[] = [];
    if (x.tu_quy_tac_id) {
      const { data: goc } = await sb.from('tt_quy_tac').select('hop_dong_id, ma, phong_ban, noi_dung, gia_tri').eq('org_id', org).eq('id', x.tu_quy_tac_id).maybeSingle();
      if (goc) {
        const { data: cung } = await sb.from('tt_quy_tac').select('hop_dong_id, ma, phong_ban, noi_dung, gia_tri').eq('org_id', org).eq('ma', goc.ma);
        khachCo = goiYNangChung(goc as any, (cung ?? []) as any[], new Set(), 0).khach;
      }
    }
    const noiDung = x.loai === 'bo' ? noiDungCua(hienTai as any) : {
      ma, phong_ban: phong, nhom: x.nhom?.trim() || hienTai?.nhom || null, noi_dung: String(x.noi_dung).trim(), gia_tri: x.gia_tri?.trim() || null,
      can_cu: x.can_cu?.trim() || null, cach_kiem: x.cach_kiem || hienTai?.cach_kiem || 'head_xem', muc_do: x.muc_do || hienTai?.muc_do || 'giai_trinh',
    };
    const chuoi = await chuoiChung(sb, org, x.loai);
    const { data: dx, error } = await sb.from('tt_de_xuat_quy_tac_chung').insert({
      org_id: org, loai: x.loai, ...noiDung, ma, phong_ban: phong, ly_do: x.ly_do?.trim() || null, tu_quy_tac_id: x.tu_quy_tac_id || null,
      khach_co: khachCo, nguoi_de_xuat_id: n.id, nguoi_de_xuat: n.email, chuoi: chuoi.cap.length ? chuoi.cap : null, cap_cho: 1, tong_cap: chuoi.cap.length,
    }).select('*').single();
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_quy_tac_chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: dx.id, after: { loai: x.loai, ma, khach_co: khachCo.length } });

    if (!chuoi.canDuyet) {
      await apDung(sb, org, dx, n.email, 'Loại thay đổi này không cần duyệt');
      return { ok: true, thongBao: `${TEN_LOAI_CHUNG[x.loai]} ${ma}: không cần duyệt — đã có hiệu lực.` };
    }
    if (duocSuaTrucTiep(n, chuoi.suaTrucTiep)) {
      await apDung(sb, org, dx, n.email, 'Người được sửa trực tiếp');
      return { ok: true, thongBao: `${TEN_LOAI_CHUNG[x.loai]} ${ma}: bạn được sửa trực tiếp — đã có hiệu lực.` };
    }
    if (chuoi.cap.length) {
      const tiep = capCanDuyetTiep(chuoi.cap, 1);
      for (const c of tiep.chiBaoTin) await baoCap(org, dx.id, c, true);
      if (!tiep.cap) {
        await apDung(sb, org, dx, n.email, 'Mọi cấp chỉ nhận thông tin');
        return { ok: true, thongBao: `${ma}: các cấp chỉ nhận thông tin — đã có hiệu lực.` };
      }
      await sb.from('tt_de_xuat_quy_tac_chung').update({ cap_cho: tiep.cap.so }).eq('id', dx.id);
      await baoCap(org, dx.id, tiep.cap, false);
      revalidatePath('/tuan-thu/cau-hinh');
      return { ok: true, thongBao: `Đã gửi đề xuất, chờ cấp ${tiep.cap.so} duyệt.` };
    }
    await baoAdmin(org, dx.id);
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã gửi đề xuất, chờ admin duyệt (loại này chưa cấu hình chuỗi duyệt).' };
  });
}

/** Đồng ý / không đồng ý một đề xuất quy tắc chung ở cấp hiện tại (hoặc admin khi loại chưa cấu hình chuỗi). */
export async function duyetQuyTacChung(id: string, quyetDinh: 'dong_y' | 'khong_dong_y' | 'tra_ve', yKien: string, traVeDen: 'cap_truoc' | 'nguoi_de_xuat' = 'nguoi_de_xuat'): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n) throw new Error('Tài khoản chưa được cấp quyền.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx, error } = await sb.from('tt_de_xuat_quy_tac_chung').select('*').eq('org_id', org).eq('id', id).single();
    if (error || !dx) throw new Error(error?.message ?? 'Không tìm thấy đề xuất.');
    if (dx.trang_thai !== 'cho') throw new Error('Đề xuất không còn chờ duyệt.');
    if (quyetDinh !== 'dong_y' && !yKien.trim()) throw new Error(quyetDinh === 'tra_ve' ? 'Trả về thì ghi lý do.' : 'Không đồng ý thì ghi lý do.');
    if (quyetDinh === 'tra_ve' && !('vong' in dx)) throw new Error('Cần chạy SQL 93 (93_tuan_thu_quy_tac_chung_tra_ve.sql) để trả về.');
    const chuoi = (Array.isArray(dx.chuoi) ? dx.chuoi : []) as CapThamSo[];
    const admin = laQuanTri(n);

    if (!chuoi.length) {
      if (!admin) throw new Error('Đề xuất này chờ admin duyệt.');
      if (quyetDinh === 'tra_ve' && traVeDen === 'cap_truoc') throw new Error('Đề xuất chỉ có một cấp (admin); chỉ trả về được người đề xuất.');
      await ghiQuyetDinh(sb, org, dx, 1, n, quyetDinh, yKien, quyetDinh === 'tra_ve' ? traVeDen : null);
      if (quyetDinh === 'tra_ve') return await traVe(sb, org, dx, n, yKien, null);
      if (quyetDinh !== 'dong_y') return await tuChoi(sb, org, dx, n, yKien);
      await apDung(sb, org, dx, n.email, yKien.trim() || null);
      return { ok: true, thongBao: `Đã duyệt — quy tắc chung ${dx.ma} có hiệu lực.` };
    }

    const cap = chuoi.find((c) => c.so === dx.cap_cho);
    if (!cap) throw new Error('Chuỗi duyệt không còn cấp này; admin xử lý.');
    if (dx.nguoi_de_xuat_id === n.id) throw new Error('Không tự duyệt đề xuất của chính mình.');
    const { data: dyAll } = await sb.from('tt_de_xuat_quy_tac_chung_duyet').select('*').eq('de_xuat_id', id);
    const truoc = capCanDuyetTruoc(chuoi, dx.cap_cho);
    const daTruoc = truoc ? ((dyAll ?? []) as any[]).filter((r) => r.cap === truoc.so && r.quyet_dinh === 'dong_y').map((r) => r.nguoi_id).filter(Boolean) : [];
    const xet = xetCapLienTiep(await nguoiDuocDuyetCap(org, cap), dx.nguoi_de_xuat_id, daTruoc, n.id, admin);
    if (!xet.choPhep) throw new Error(xet.lyDo ?? 'Bạn không duyệt được cấp này.');
    if (quyetDinh === 'tra_ve' && traVeDen === 'cap_truoc' && !truoc) throw new Error('Đang ở cấp đầu; chỉ trả về được người đề xuất.');
    await ghiQuyetDinh(sb, org, dx, dx.cap_cho, n, quyetDinh, yKien + (xet.ngoaiLe ? ' [admin duyệt thay: cấp không còn người khác]' : ''), quyetDinh === 'tra_ve' ? traVeDen : null);
    if (quyetDinh === 'tra_ve') return await traVe(sb, org, dx, n, yKien, traVeDen === 'cap_truoc' ? truoc : null);
    if (quyetDinh !== 'dong_y') return await tuChoi(sb, org, dx, n, yKien);
    const { data: dy } = await sb.from('tt_de_xuat_quy_tac_chung_duyet').select('*').eq('de_xuat_id', id).eq('cap', dx.cap_cho).eq('quyet_dinh', 'dong_y');
    const dongY = quyetCuaVong((dy ?? []) as any[], dx.vong).map((r) => r.nguoi_id).filter(Boolean);
    const kq = capDaQua(capCho(cap), xet.duoc, dx.nguoi_de_xuat_id ?? '', dongY);
    const quaNho = !kq.qua && admin && (!xet.duoc.length || xet.ngoaiLe);
    if (!kq.qua && !quaNho) { revalidatePath('/tuan-thu/cau-hinh'); return { ok: true, thongBao: 'Đã đồng ý. Còn người khác cần đồng ý ở cấp này.' }; }
    const tiep = capCanDuyetTiep(chuoi, dx.cap_cho + 1);
    for (const c of tiep.chiBaoTin) await baoCap(org, id, c, true);
    if (tiep.cap) {
      await sb.from('tt_de_xuat_quy_tac_chung').update({ cap_cho: tiep.cap.so }).eq('id', id);
      await baoCap(org, id, tiep.cap, false);
      revalidatePath('/tuan-thu/cau-hinh');
      return { ok: true, thongBao: `Đã qua cấp ${dx.cap_cho}, chuyển cấp ${tiep.cap.so}.` };
    }
    await apDung(sb, org, dx, n.email, null);
    return { ok: true, thongBao: `Đủ người duyệt — quy tắc chung ${dx.ma} có hiệu lực.` };
  });
}

/**
 * Trả về: `capVe` có giá trị → cấp đó duyệt lại (vòng mới, quyết định cũ giữ làm lịch sử);
 * null → về người đề xuất (trạng thái 'tra_ve'), người đề xuất sửa rồi gửi lại.
 */
async function traVe(sb: SB, org: string, dx: any, n: NguoiTT, yKien: string, capVe: CapThamSo | null): Promise<KQ> {
  const vong = (dx.vong ?? 1) + 1;
  const lyDo = yKien.trim();
  if (capVe) {
    const { error } = await sb.from('tt_de_xuat_quy_tac_chung').update({ cap_cho: capVe.so, vong }).eq('org_id', org).eq('id', dx.id);
    if (error) throw new Error(error.message);
    await thongBaoCap(org, capVe, { tieuDe: `Đề xuất quy tắc chung ${dx.ma} được trả về cấp bạn`, noiDung: `Cấp ${dx.cap_cho} trả về: ${lyDo}. Xem và duyệt lại.`, lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: dx.id });
  } else {
    const { error } = await sb.from('tt_de_xuat_quy_tac_chung').update({ trang_thai: 'tra_ve', ly_do_quyet: lyDo, vong }).eq('org_id', org).eq('id', dx.id);
    if (error) throw new Error(error.message);
    if (dx.nguoi_de_xuat_id) await thongBaoNguoi([{ id: dx.nguoi_de_xuat_id, email: dx.nguoi_de_xuat }], { tieuDe: `Đề xuất quy tắc chung ${dx.ma} được trả về bạn`, noiDung: `Lý do: ${lyDo}. Sửa rồi gửi lại ở Cấu hình → Quy tắc chung (hoặc Việc của tôi).`, lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: dx.id });
  }
  await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tra_ve_quy_tac_chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: dx.id, after: { ma: dx.ma, cap: dx.cap_cho, ve: capVe ? `cap_${capVe.so}` : 'nguoi_de_xuat', ly_do: lyDo } });
  revalidatePath('/tuan-thu/cau-hinh');
  return { ok: true, thongBao: capVe ? `Đã trả về cấp ${capVe.so}.` : 'Đã trả về người đề xuất.' };
}

/** Người đề xuất sửa đề xuất bị trả về rồi gửi lại: duyệt lại từ cấp đầu (vòng mới). */
export async function guiLaiQuyTacChung(id: string, x: { noi_dung?: string; gia_tri?: string; can_cu?: string; ly_do?: string }): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n) throw new Error('Tài khoản chưa được cấp quyền.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: dx, error } = await sb.from('tt_de_xuat_quy_tac_chung').select('*').eq('org_id', org).eq('id', id).single();
    if (error || !dx) throw new Error(error?.message ?? 'Không tìm thấy đề xuất.');
    if (dx.trang_thai !== 'tra_ve') throw new Error('Đề xuất không ở trạng thái trả về.');
    if (dx.nguoi_de_xuat_id !== n.id && !laQuanTri(n)) throw new Error('Chỉ người đề xuất gửi lại được.');
    const p: Record<string, unknown> = { trang_thai: 'cho', ly_do_quyet: null, vong: (dx.vong ?? 1) + 1 };
    if (dx.loai !== 'bo') {
      const nd = String(x.noi_dung ?? dx.noi_dung ?? '').trim();
      if (!nd) throw new Error('Nội dung quy tắc không được để trống.');
      p.noi_dung = nd; p.gia_tri = (x.gia_tri ?? dx.gia_tri ?? '').trim() || null; p.can_cu = (x.can_cu ?? dx.can_cu ?? '').trim() || null;
    }
    if (x.ly_do !== undefined) p.ly_do = x.ly_do.trim() || null;
    const chuoi = (Array.isArray(dx.chuoi) ? dx.chuoi : []) as CapThamSo[];
    const tiep = chuoi.length ? capCanDuyetTiep(chuoi, 1) : null;
    if (tiep?.cap) p.cap_cho = tiep.cap.so;
    const { error: eu } = await sb.from('tt_de_xuat_quy_tac_chung').update(p).eq('org_id', org).eq('id', id);
    if (eu) throw new Error(eu.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.gui_lai_quy_tac_chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: id, after: { ma: dx.ma, ...p } });
    if (tiep?.cap) await baoCap(org, id, tiep.cap, false);
    else await baoAdmin(org, id);
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã gửi lại đề xuất.' };
  });
}

/**
 * Phòng sở hữu xử lý cảnh báo "bản chung trùng / khác với bản riêng" trên một quy tắc của khách:
 *  - gop: dùng bản chung (kế thừa từ nay, nội dung theo bản chung; giữ căn cứ của hợp đồng).
 *  - giu_rieng: giữ bản riêng; không cảnh báo lại cho tới khi bản chung có phiên bản mới.
 */
export async function xuLyCanhBaoChung(quyTacId: string, chon: 'gop' | 'giu_rieng'): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n) throw new Error('Tài khoản chưa được cấp quyền.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: q, error } = await sb.from('tt_quy_tac').select('*').eq('org_id', org).eq('id', quyTacId).single();
    if (error || !q) throw new Error(error?.message ?? 'Không tìm thấy quy tắc.');
    if (!duocLam(n, q.phong_ban)) throw new Error('Chỉ phòng sở hữu quy tắc (hoặc admin) xử lý cảnh báo này.');
    const cb = q.canh_bao_chung as CanhBaoChung | null;
    if (!cb || cb.da_xu_ly) throw new Error('Quy tắc không có cảnh báo chờ xử lý.');
    const luc = new Date().toISOString();
    if (chon === 'giu_rieng') {
      await capNhat(sb, org, quyTacId, { canh_bao_chung: { ...cb, da_xu_ly: 'giu_rieng', nguoi: n.email, xu_ly_luc: luc } });
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.giu_rieng_quy_tac', entity: 'tt_quy_tac', entityId: quyTacId, after: { hop_dong_id: q.hop_dong_id, ma: q.ma, chung_phien_ban: cb.phien_ban } });
      revalidatePath('/tuan-thu/quy-tac', 'layout');
      return { ok: true, thongBao: `Giữ bản riêng ${q.ma}.` };
    }
    if (cb.loai === 'bo') throw new Error('Bản chung đã bỏ; không gộp được. Giữ riêng hoặc xoá quy tắc.');
    const { data: c } = await sb.from('tt_quy_tac_chung').select('*').eq('org_id', org).eq('id', cb.chung_id).maybeSingle();
    if (!c) throw new Error('Bản chung không còn; chọn giữ riêng.');
    const moi = { ...noiDungCua(c as any), can_cu: q.can_cu || c.can_cu || null, chung_id: c.id, chung_phien_ban: c.phien_ban, canh_bao_chung: null };
    await capNhat(sb, org, quyTacId, moi);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.gop_quy_tac_chung', entity: 'tt_quy_tac', entityId: quyTacId,
      before: { hop_dong_id: q.hop_dong_id, ma: q.ma, noi_dung: q.noi_dung, gia_tri: q.gia_tri }, after: { hop_dong_id: q.hop_dong_id, ma: q.ma, noi_dung: moi.noi_dung, gia_tri: moi.gia_tri, chung_phien_ban: c.phien_ban } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `${q.ma} dùng bản chung v${c.phien_ban}.` };
  });
}

/** Lưu chính sách cho một loại thay đổi quy tắc chung (admin): cần duyệt, các cấp, và người được sửa trực tiếp (SQL 89). */
export async function luuChinhSachQuyTacChung(loai: LoaiThayDoiChung, canDuyet: boolean, cap: CapThamSo[], suaTrucTiep: NguoiSuaTrucTiep[] = []): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n || !laQuanTri(n)) throw new Error('Chỉ admin cấu hình chính sách quy tắc chung.');
    if (!LOAI.includes(loai)) throw new Error('Loại thay đổi không hợp lệ.');
    const sach = cap.filter((c) => c.gia_tri).slice(0, SO_CAP_TOI_DA).map((c, i) => ({ so: i + 1, loai: c.loai, gia_tri: c.gia_tri, cach: c.cach ?? 'any', can: c.can !== false }));
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const tt = Array.from(new Map(suaTrucTiep.filter((x) => x?.gia_tri && (x.loai === 'phong' || x.loai === 'nguoi')).map((x) => [`${x.loai}:${x.gia_tri}`, { loai: x.loai, gia_tri: x.gia_tri }])).values());
    const dong = { org_id: org, loai, can_duyet: canDuyet, cap: sach, nguoi_luu: n.email, updated_at: new Date().toISOString() };
    let { error } = await sb.from('tt_chinh_sach_quy_tac_chung').upsert({ ...dong, sua_truc_tiep: tt }, { onConflict: 'org_id,loai' });
    // Chưa chạy SQL 89: không đặt người sửa trực tiếp thì vẫn lưu được phần còn lại
    if (error && /sua_truc_tiep/i.test(error.message) && !tt.length) ({ error } = await sb.from('tt_chinh_sach_quy_tac_chung').upsert(dong, { onConflict: 'org_id,loai' }));
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_chinh_sach_quy_tac_chung', entity: 'tt_chinh_sach_quy_tac_chung', entityId: loai, after: { can_duyet: canDuyet, cap: sach, sua_truc_tiep: tt } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: `Đã lưu chính sách "${TEN_LOAI_CHUNG[loai]}".` };
  });
}

// ---------- nội bộ ----------

/** Chuỗi duyệt của một loại thay đổi: chưa cấu hình thì cần duyệt, không cấp (admin duyệt). Kèm người được sửa trực tiếp (SQL 89; chưa chạy thì trống). */
async function chuoiChung(sb: SB, org: string, loai: LoaiThayDoiChung) {
  const { data, error } = await sb.from('tt_chinh_sach_quy_tac_chung').select('*').eq('org_id', org).eq('loai', loai).maybeSingle();
  if (error) throw new Error(error.message);
  return { ...chonChuoiThamSo(data as any, [], '', loai), suaTrucTiep: (Array.isArray((data as any)?.sua_truc_tiep) ? (data as any).sua_truc_tiep : []) as NguoiSuaTrucTiep[] };
}

async function ghiQuyetDinh(sb: SB, org: string, dx: any, cap: number, n: NguoiTT, quyetDinh: string, yKien: string, traVeDen: string | null = null) {
  const dong: Record<string, unknown> = { org_id: org, de_xuat_id: dx.id, cap, nguoi_id: n.id, nguoi_email: n.email, quyet_dinh: quyetDinh, y_kien: yKien.trim() || null };
  if ('vong' in dx) { dong.vong = dx.vong ?? 1; if (traVeDen) dong.tra_ve_den = traVeDen; } // SQL 93
  const { error } = await sb.from('tt_de_xuat_quy_tac_chung_duyet').insert(dong);
  if (error) throw new Error(error.message.includes('duplicate') ? 'Bạn đã quyết định ở cấp này rồi.' : error.message);
}

async function tuChoi(sb: SB, org: string, dx: any, n: NguoiTT, yKien: string): Promise<KQ> {
  await sb.from('tt_de_xuat_quy_tac_chung').update({ trang_thai: 'tu_choi', ly_do_quyet: yKien.trim() || null, quyet_luc: new Date().toISOString() }).eq('org_id', org).eq('id', dx.id);
  await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tu_choi_quy_tac_chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: dx.id, after: { ma: dx.ma, ly_do: yKien.trim() } });
  if (dx.nguoi_de_xuat_id) await thongBaoNguoi([{ id: dx.nguoi_de_xuat_id, email: dx.nguoi_de_xuat }], { tieuDe: `Đề xuất quy tắc chung ${dx.ma} không được đồng ý`, noiDung: yKien.trim(), lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: dx.id });
  revalidatePath('/tuan-thu/cau-hinh');
  return { ok: true, thongBao: 'Đề xuất bị từ chối.' };
}

async function capNhat(sb: SB, org: string, id: string, p: Record<string, unknown>) {
  const { error } = await sb.from('tt_quy_tac').update(p).eq('org_id', org).eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Áp dụng đề xuất đã đủ duyệt: ghi bản chung (phiên bản +1) và lịch sử, rồi đưa tới các hợp đồng đang chờ chốt / đang hiệu lực:
 * khách kế thừa theo bản mới (hoặc tách riêng khi bỏ), khách chưa có mã thì thêm kế thừa (khi thêm mới),
 * khách có bản riêng cùng mã thì giữ riêng và được cảnh báo (mỗi phòng một thông báo).
 */
async function apDung(sb: SB, org: string, dx: any, nguoi: string | null, ghiChu: string | null) {
  const luc = new Date().toISOString();
  const loai = dx.loai as LoaiThayDoiChung;
  const nd = noiDungCua(dx);
  const { data: cu } = await sb.from('tt_quy_tac_chung').select('*').eq('org_id', org).eq('ma', dx.ma).maybeSingle();
  let c: QuyTacChung;
  if (loai === 'them') {
    if (cu) throw new Error(`Mã ${dx.ma} đã có trong bộ chung.`);
    const { data, error } = await sb.from('tt_quy_tac_chung').insert({ org_id: org, ...nd, phien_ban: 1, nguoi_cap_nhat: nguoi }).select('*').single();
    if (error) throw new Error(error.message);
    c = data as any;
  } else {
    if (!cu) throw new Error(`Mã ${dx.ma} không còn trong bộ chung.`);
    if (loai === 'bo') {
      c = { ...(cu as any), phien_ban: cu.phien_ban + 1 };
    } else {
      const { data, error } = await sb.from('tt_quy_tac_chung').update({ ...nd, phien_ban: cu.phien_ban + 1, nguoi_cap_nhat: nguoi, updated_at: luc }).eq('org_id', org).eq('id', cu.id).select('*').single();
      if (error) throw new Error(error.message);
      c = data as any;
    }
  }
  await sb.from('tt_quy_tac_chung_lich_su').insert({ org_id: org, ma: c.ma, phien_ban: c.phien_ban, hanh_dong: loai, phong_ban: c.phong_ban, noi_dung: c.noi_dung, gia_tri: c.gia_tri ?? null,
    can_cu: c.can_cu ?? null, cach_kiem: c.cach_kiem ?? null, muc_do: c.muc_do ?? null, de_xuat_id: dx.id, nguoi, ghi_chu: ghiChu });
  await sb.from('tt_de_xuat_quy_tac_chung').update({ trang_thai: 'da_duyet', quyet_luc: luc }).eq('org_id', org).eq('id', dx.id);

  // Đưa tới các hợp đồng
  const { data: hds } = await sb.from('tt_hop_dong').select('id, ma_khach').eq('org_id', org).in('trang_thai', ['cho_chot', 'hieu_luc']);
  const { data: qts } = await sb.from('tt_quy_tac').select('id, hop_dong_id, ma, phong_ban, noi_dung, gia_tri, can_cu, chung_id, chung_phien_ban, canh_bao_chung').eq('org_id', org).eq('ma', c.ma);
  const viec = viecKhiApChung(c, loai, ((hds ?? []) as any[]).map((h) => h.id), (qts ?? []) as any[], luc);
  const ndMoi = noiDungCua(c);
  const baoPhong = new Map<string, number>();
  for (const v of viec) {
    if (v.kieu === 'cap_nhat_ke_thua') {
      const q = ((qts ?? []) as any[]).find((x) => x.id === v.id);
      await capNhat(sb, org, v.id, { ...ndMoi, can_cu: q?.can_cu || ndMoi.can_cu, chung_phien_ban: c.phien_ban });
    } else if (v.kieu === 'them_ke_thua') {
      const { error } = await sb.from('tt_quy_tac').insert({ org_id: org, hop_dong_id: v.hop_dong_id, ...ndMoi, chot: 'dong_y', chot_y_kien: `Kế thừa quy tắc chung v${c.phien_ban}`, chot_luc: luc, chung_id: c.id, chung_phien_ban: c.phien_ban });
      if (error && !error.message.includes('duplicate')) throw new Error(error.message);
    } else if (v.kieu === 'tach_rieng') {
      await capNhat(sb, org, v.id, { chung_id: null, chung_phien_ban: null, canh_bao_chung: v.canh_bao });
      baoPhong.set(v.phong_ban, (baoPhong.get(v.phong_ban) ?? 0) + 1);
    } else {
      await capNhat(sb, org, v.id, { canh_bao_chung: v.canh_bao });
      baoPhong.set(v.phong_ban, (baoPhong.get(v.phong_ban) ?? 0) + 1);
    }
  }
  if (loai === 'bo' && cu) await sb.from('tt_quy_tac_chung').delete().eq('org_id', org).eq('id', cu.id);
  for (const [phong, so] of Array.from(baoPhong)) {
    await thongBaoPhong(org, [phong], {
      tieuDe: loai === 'bo' ? `Quy tắc chung ${c.ma} đã bỏ — ${so} khách chuyển thành quy tắc riêng` : `Quy tắc chung ${c.ma} v${c.phien_ban}: ${so} khách đang có bản riêng cùng mã`,
      noiDung: 'Bản riêng của khách được giữ. Khi review, chọn gộp vào bản chung hoặc giữ riêng.', lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung#canh-bao', entity: 'tt_quy_tac_chung', entityId: c.id,
    });
  }
  if (dx.nguoi_de_xuat_id) await thongBaoNguoi([{ id: dx.nguoi_de_xuat_id, email: dx.nguoi_de_xuat }], { tieuDe: `Quy tắc chung ${c.ma} đã có hiệu lực (v${c.phien_ban})`, lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung', entity: 'tt_quy_tac_chung', entityId: c.id });
  await writeAudit({ actorId: dx.nguoi_de_xuat_id ?? null, actorEmail: nguoi, action: 'tuan_thu.ap_dung_quy_tac_chung', entity: 'tt_quy_tac_chung', entityId: c.ma,
    before: cu ? noiDungCua(cu as any) : null, after: loai === 'bo' ? null : { ...ndMoi, phien_ban: c.phien_ban }, note: `${TEN_LOAI_CHUNG[loai]} · ${viec.length} quy tắc khách bị ảnh hưởng` });
  revalidatePath('/tuan-thu/cau-hinh'); revalidatePath('/tuan-thu/quy-tac', 'layout');
}

async function baoCap(org: string, id: string, c: { loai: 'phong' | 'nguoi'; gia_tri: string }, chiBaoTin: boolean) {
  if (!c?.gia_tri) return;
  const viec = chiBaoTin
    ? { tieuDe: 'Thông tin: có đề xuất quy tắc chung', noiDung: 'Bạn ở cấp chỉ nhận thông tin.', lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: id }
    : { tieuDe: 'Đề xuất quy tắc chung chờ bạn duyệt', noiDung: 'Mở Quy tắc chung để xem và quyết định.', lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: id };
  await thongBaoCap(org, c, viec);
}

/** Báo admin (quyền quản trị trong tổ chức, hoặc admin ứng dụng) khi đề xuất chờ admin duyệt. */
async function baoAdmin(org: string, id: string) {
  const sb = supabaseAdmin();
  const { data: q } = await sb.from('tt_quyen').select('user_id').eq('org_id', org).eq('quyen', 'quan_tri');
  const ids = ((q ?? []) as any[]).map((x) => x.user_id as string);
  const { data: pf } = await sb.from('profiles').select('id, email, role').or(`role.eq.admin${ids.length ? `,id.in.(${ids.join(',')})` : ''}`);
  const ds = ((pf ?? []) as any[]).map((x) => ({ id: x.id as string, email: (x.email ?? null) as string | null }));
  if (ds.length) await thongBaoNguoi(ds, { tieuDe: 'Đề xuất quy tắc chung chờ admin duyệt', lienKet: '/tuan-thu/cau-hinh?tab=quy-tac-chung', entity: 'tt_de_xuat_quy_tac_chung', entityId: id });
}
