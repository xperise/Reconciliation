'use server';

/**
 * Cấu hình Admin và Beautiful của một hợp đồng (07/12/2026).
 *  - Sửa trực tiếp cột "Sẽ đặt" từng dòng (lưu tt_cau_hinh_sua, log tt_cau_hinh_nhat_ky: ai, lúc, giá trị cũ / mới, lý do).
 *  - Đặt lên Beautiful: gửi POST /ledger/corporate-pricing (phí, chiết khấu) và POST /ledger/corporate-terms (kỳ & hoá đơn)
 *    đúng payload kế hoạch lập; chỉ khi hợp đồng đã kích hoạt. Beautiful chỉ thêm phiên bản mới, không ghi đè phiên bản cũ.
 *  - Admin: chưa nối lệnh ghi (tên mutation đã dò, kiểu trả về và tác dụng phụ chưa thử trên staging); dòng Admin đặt tay trên admin.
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

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };
const CAN_SQL = 'Cần chạy SQL 100 (100_tuan_thu_cau_hinh_beautiful.sql) trên Supabase.';
const loiDb = (m: string) => (/tt_cau_hinh_|does not exist|schema cache/i.test(m) ? CAN_SQL : m);
const lam = async (fn: () => Promise<KQ>): Promise<KQ> => { try { return await fn(); } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; } };

/** Ai được sửa cột "Sẽ đặt": admin, quyền quản trị, quyền kích hoạt hợp đồng, phòng Kế toán. */
const duocSuaCauHinh = async (n: NguoiTT) => n.laAdmin || coQuyen(n, 'quan_tri') || coQuyen(n, 'kich_hoat') || n.phong_ban === 'ke_toan';
/** Ai được đẩy cấu hình lên Beautiful: admin, quyền quản trị, quyền kích hoạt hợp đồng. */
const duocDayCauHinh = async (n: NguoiTT) => n.laAdmin || coQuyen(n, 'quan_tri') || coQuyen(n, 'kich_hoat');

async function hopDong(org: string, id: string) {
  const { data } = await supabaseAdmin().from('tt_hop_dong').select('id, corporate_id, ngay_ky, ten_khach, so_hop_dong, trang_thai, ma_khach').eq('org_id', org).eq('id', id).maybeSingle();
  if (!data) throw new Error('Không tìm thấy hợp đồng.');
  return data;
}

export async function suaCauHinh(hopDongId: string, khoa: string, giaTriJson: string, lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n || !(await duocSuaCauHinh(n))) throw new Error('Bạn không có quyền sửa cấu hình.');
    const org = await toChucHienTai();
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
    if (!n || !(await duocSuaCauHinh(n))) throw new Error('Bạn không có quyền sửa cấu hình.');
    const org = await toChucHienTai();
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
    if (!n || !(await duocDayCauHinh(n))) throw new Error('Chỉ admin, người có quyền quản trị hoặc kích hoạt hợp đồng được đặt cấu hình.');
    const org = await toChucHienTai();
    const hd = await hopDong(org, hopDongId);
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
