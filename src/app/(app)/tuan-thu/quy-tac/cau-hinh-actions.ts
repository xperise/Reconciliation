'use server';

/**
 * Cấu hình Admin và Beautiful của một hợp đồng (07/12/2026).
 *  - Sửa trực tiếp cột "Sẽ đặt" từng dòng (lưu tt_cau_hinh_sua, log tt_cau_hinh_nhat_ky: ai, lúc, giá trị cũ / mới, lý do).
 *  - Đặt lên Beautiful: gửi POST /ledger/corporate-pricing (phí, chiết khấu) và POST /ledger/corporate-terms (kỳ & hoá đơn)
 *    đúng payload kế hoạch lập; chỉ khi hợp đồng đã kích hoạt. Beautiful chỉ thêm phiên bản mới, không ghi đè phiên bản cũ.
 *  - Đặt lên Admin: gọi các mutation của Corporate API cho đúng một công ty (hợp đồng, công nợ, gói riêng + gán, ngày xuất bảng kê);
 *    cần biến TT_CHO_GHI_ADMIN=1. Ghi nhật ký giá trị cũ, lệnh đã gửi, kết quả.
 *  - Ai được bấm hai nút: Cấu hình → Chính sách phê duyệt → Ai được đặt cấu hình (SQL 101, `quyenDatCauHinh`).
 *  - Mỗi lần bấm chỉ đặt cho một hợp đồng / một công ty; không có đặt hàng loạt.
 */
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { coQuyen, nguoiTT, type NguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { themOrg } from '@/lib/tuan-thu/to-chuc';
import { writeAudit } from '@/lib/audit';
import { docKeHoach } from '@/lib/tuan-thu/ke-hoach-server';
import { kiemGiaTri } from '@/lib/tuan-thu/ke-hoach-cau-hinh';
import { themGiaPhi, themKyHoaDon } from '@/lib/tuan-thu/beautiful-api';
import { choGhiAdmin, ghiCauHinhAdmin, CHO_GHI_ADMIN_ENV } from '@/lib/tuan-thu/corporate-api';
import { quyenDatCauHinh } from '@/lib/tuan-thu/quyen-dat-cau-hinh';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };
const CAN_SQL = 'Cần chạy SQL 100 (100_tuan_thu_cau_hinh_beautiful.sql) trên Supabase.';
const loiDb = (m: string) => (/tt_cau_hinh_|does not exist|schema cache/i.test(m) ? CAN_SQL : m);
const lam = async (fn: () => Promise<KQ>): Promise<KQ> => { try { return await fn(); } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; } };

/** Ai được sửa cột "Sẽ đặt": admin, quyền quản trị, quyền kích hoạt hợp đồng, phòng Kế toán, người được đặt cấu hình. */
async function duocSuaCauHinh(org: string, n: NguoiTT, hopDongId: string) {
  if (n.laAdmin || coQuyen(n, 'quan_tri') || coQuyen(n, 'kich_hoat') || n.phong_ban === 'ke_toan') return true;
  const q = await quyenDatCauHinh(org, n, hopDongId);   // người được đặt thì cũng được sửa cột Sẽ đặt
  return q.beautiful || q.admin;
}

async function hopDong(org: string, id: string) {
  const { data } = await supabaseAdmin().from('tt_hop_dong').select('id, corporate_id, ngay_ky, ten_khach, so_hop_dong, trang_thai, ma_khach').eq('org_id', org).eq('id', id).maybeSingle();
  if (!data) throw new Error('Không tìm thấy hợp đồng.');
  return data;
}

export async function suaCauHinh(hopDongId: string, khoa: string, giaTriJson: string, lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    const org = await toChucHienTai();
    if (!n || !(await duocSuaCauHinh(org, n, hopDongId))) throw new Error('Bạn không có quyền sửa cấu hình.');
    const hd = await hopDong(org, hopDongId);
    const r = await docKeHoach(org, hd);
    if (!r.coBang) throw new Error(CAN_SQL);
    const m = r.kh?.muc.find((x) => x.khoa === khoa);
    if (!m) throw new Error('Không tìm thấy dòng cấu hình.');
    let v: any; try { v = JSON.parse(giaTriJson); } catch { throw new Error('Giá trị không đúng định dạng.'); }
    if (typeof v === 'string') v = v.trim();
    const e = kiemGiaTri(m, v);
    if (e) throw new Error(`${m.truong}: ${e}`);
    if (JSON.stringify(v) === JSON.stringify(m.gia_tri)) return { ok: true, thongBao: 'Không có thay đổi.' };
    const sb = supabaseAdmin();
    const { error } = await sb.from('tt_cau_hinh_sua').upsert(themOrg({ hop_dong_id: hopDongId, khoa, gia_tri: v, ly_do: lyDo.trim() || null, nguoi_email: n.email, luc: new Date().toISOString() }, org), { onConflict: 'hop_dong_id,khoa' });
    if (error) throw new Error(loiDb(error.message));
    await sb.from('tt_cau_hinh_nhat_ky').insert(themOrg({ hop_dong_id: hopDongId, loai: 'sua', khoa, gia_tri_cu: m.gia_tri, gia_tri_moi: v, ly_do: lyDo.trim() || null, nguoi_email: n.email }, org));
    revalidatePath(`/tuan-thu/quy-tac/${hopDongId}`);
    return { ok: true, thongBao: 'Đã lưu.' };
  });
}

/** Bỏ giá trị sửa tay: dòng quay về giá trị theo hợp đồng / mặc định. */
export async function boSuaCauHinh(hopDongId: string, khoa: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    const org = await toChucHienTai();
    if (!n || !(await duocSuaCauHinh(org, n, hopDongId))) throw new Error('Bạn không có quyền sửa cấu hình.');
    const sb = supabaseAdmin();
    const { data: cu, error } = await sb.from('tt_cau_hinh_sua').select('gia_tri').eq('org_id', org).eq('hop_dong_id', hopDongId).eq('khoa', khoa).maybeSingle();
    if (error) throw new Error(loiDb(error.message));
    if (!cu) return { ok: true, thongBao: 'Dòng này chưa sửa tay.' };
    await sb.from('tt_cau_hinh_sua').delete().eq('org_id', org).eq('hop_dong_id', hopDongId).eq('khoa', khoa);
    await sb.from('tt_cau_hinh_nhat_ky').insert(themOrg({ hop_dong_id: hopDongId, loai: 'bo_sua', khoa, gia_tri_cu: cu.gia_tri, gia_tri_moi: null, nguoi_email: n.email }, org));
    revalidatePath(`/tuan-thu/quy-tac/${hopDongId}`);
    return { ok: true, thongBao: 'Đã bỏ sửa tay.' };
  });
}

/** Đẩy phí, chiết khấu, kỳ & hoá đơn lên Beautiful theo kế hoạch hiện tại (lập lại ngay lúc bấm để dùng số mới nhất). */
export async function datLenBeautiful(hopDongId: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n) throw new Error('Chưa đăng nhập.');
    const org = await toChucHienTai();
    const hd = await hopDong(org, hopDongId);
    if (!(await quyenDatCauHinh(org, n, hopDongId)).beautiful) throw new Error('Bạn không có quyền đặt lên Beautiful cho khách này (Cấu hình → Chính sách phê duyệt → Ai được đặt cấu hình).');
    if (hd.trang_thai !== 'hieu_luc') throw new Error('Hợp đồng chưa kích hoạt: kích hoạt rồi mới đặt cấu hình lên Beautiful.');
    const r = await docKeHoach(org, hd);
    if (!r.coBang) throw new Error(CAN_SQL);
    if (r.loiBt) throw new Error(`Không đọc được Beautiful: ${r.loiBt}`);
    if (!r.kh) throw new Error('Hợp đồng chưa có tham số.');
    const { ky, gia_phi, loi } = r.kh.day;
    if (loi.length) throw new Error(loi.join(' '));
    if (!ky && !gia_phi) return { ok: true, thongBao: 'Beautiful đã đúng: không có gì cần đặt.' };
    const sb = supabaseAdmin();
    const ghi = (khoa: string, gui: unknown, kq: unknown, ok: boolean) =>
      sb.from('tt_cau_hinh_nhat_ky').insert(themOrg({ hop_dong_id: hopDongId, loai: 'day_beautiful', khoa, gia_tri_moi: gui, ket_qua: kq, thanh_cong: ok, nguoi_email: n.email }, org));
    const xong: string[] = [];
    // Phí, chiết khấu trước (Beautiful kiểm nhiều nhất, một transaction); rồi kỳ & hoá đơn
    if (gia_phi) {
      const body = { ...gia_phi, created_by: n.email };
      try {
        const kq = await themGiaPhi(body);
        await ghi('gia_phi', body, kq, true);
        if (kq.fees) xong.push(`phí từ ${body.effective_from}`);
        if (kq.rebates) xong.push(`chiết khấu từ ${body.effective_from}`);
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        await ghi('gia_phi', body, { loi: m }, false);
        throw new Error(`Đặt phí / chiết khấu lỗi, chưa ghi gì: ${m}`);
      }
    }
    if (ky) {
      const body = { ...ky, created_by: n.email };
      try {
        const kq = await themKyHoaDon(body);
        await ghi('ky', body, kq, true);
        xong.push(`kỳ & hoá đơn từ ${body.effective_from}`);
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        await ghi('ky', body, { loi: m }, false);
        throw new Error(`${xong.length ? `Đã đặt ${xong.join(', ')}; ` : ''}đặt kỳ & hoá đơn lỗi: ${m}`);
      }
    }
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.dat_cau_hinh_beautiful', entity: 'tt_hop_dong', entityId: hd.ma_khach, after: { xong } });
    revalidatePath(`/tuan-thu/quy-tac/${hopDongId}`);
    return { ok: true, thongBao: `Đã đặt lên Beautiful: ${xong.join(', ')}.` };
  });
}

/** Ghi cấu hình Admin của đúng một công ty (hợp đồng này) theo kế hoạch hiện tại, lập lại ngay lúc bấm. */
export async function datLenAdmin(hopDongId: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n) throw new Error('Chưa đăng nhập.');
    const org = await toChucHienTai();
    const hd = await hopDong(org, hopDongId);
    const q = await quyenDatCauHinh(org, n, hopDongId);
    if (!q.admin) throw new Error('Bạn không có quyền đặt lên Admin cho khách này (Cấu hình → Chính sách phê duyệt → Ai được đặt cấu hình).');
    if (!q.coBang) throw new Error('Cần chạy SQL 101 (101_tuan_thu_ai_dat_cau_hinh.sql) trên Supabase.');
    if (!choGhiAdmin()) throw new Error(`Chưa bật ghi lên Admin: đặt biến ${CHO_GHI_ADMIN_ENV}=1 (thử trên staging trước).`);
    if (hd.trang_thai !== 'hieu_luc') throw new Error('Hợp đồng chưa kích hoạt: kích hoạt rồi mới đặt cấu hình lên Admin.');
    if (!hd.corporate_id) throw new Error('Hợp đồng chưa liên kết corporate_id.');
    const r = await docKeHoach(org, hd);
    if (!r.coBang) throw new Error(CAN_SQL);
    if (r.loiAdmin) throw new Error(`Không đọc được Admin: ${r.loiAdmin}`);
    if (!r.kh) throw new Error('Hợp đồng chưa có tham số.');
    const { admin: goi, loi_admin } = r.kh.day;
    if (loi_admin.length) throw new Error(loi_admin.join(' '));
    if (!goi) return { ok: true, thongBao: 'Admin đã đúng: không có gì cần đặt.' };
    // Chụp giá trị cũ của các dòng Admin để đối chiếu / hoàn tác tay
    const cu = Object.fromEntries(r.kh.muc.filter((m) => m.noi === 'Admin').map((m) => [m.khoa, m.hien_tai]));
    const kq = await ghiCauHinhAdmin(hd.corporate_id, goi);
    await supabaseAdmin().from('tt_cau_hinh_nhat_ky').insert(themOrg({ hop_dong_id: hopDongId, loai: 'day_admin', khoa: 'admin', gia_tri_cu: cu, gia_tri_moi: goi,
      ket_qua: { buoc: kq.buoc, ...(kq.loi ? { loi: kq.loi } : {}) }, thanh_cong: !kq.loi, nguoi_email: n.email }, org));
    const xong = kq.buoc.filter((b) => !b.loi).map((b) => b.buoc);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.dat_cau_hinh_admin', entity: 'tt_hop_dong', entityId: hd.ma_khach, after: { xong, loi: kq.loi } });
    revalidatePath(`/tuan-thu/quy-tac/${hopDongId}`);
    if (kq.loi) throw new Error(`${xong.length ? `Đã ghi: ${xong.join(', ')}. ` : ''}Lỗi ở bước ${kq.buoc[kq.buoc.length - 1]?.buoc ?? ''}: ${kq.loi}`);
    return { ok: true, thongBao: `Đã đặt lên Admin: ${xong.join(', ')}.` };
  });
}
