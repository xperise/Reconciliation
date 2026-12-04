import { supabaseAdmin } from '@/lib/supabase/admin';
import { docCauHinhQuyTrinh } from './cau-hinh-db';

/** Bốn loại thay đổi tham số mặc định (như seed của SQL 60). */
export const LOAI_THAY_DOI_MAC_DINH: { loai: string; ten: string }[] = [
  { loai: 'dieu_khoan_tien', ten: 'Điều khoản tiền (chiết khấu, phí)' },
  { loai: 'dinh_muc', ten: 'Định mức' },
  { loai: 'ky_thanh_toan', ten: 'Kỳ thanh toán' },
  { loai: 'mo_ta', ten: 'Mô tả, diễn đạt (không đổi số)' },
];

/**
 * Bảo đảm tổ chức có đủ các loại thay đổi mặc định trong `tt_quorum_loai`. SQL 60 chỉ seed cho tổ chức mặc định,
 * nên tổ chức khác không có loại nào: khung "Ai duyệt đổi tham số" trống và không đề xuất đổi tham số được.
 * Loại thiếu được thêm với mọi bước của cấu hình hiện tại tham gia quorum (như seed cũ), cần duyệt, chưa có chuỗi cấp.
 * Không ghi đè loại đã có. Lỗi (bảng chưa có…) thì bỏ qua. Chỉ chạy phía server.
 */
export async function damBaoLoaiThayDoi(org: string): Promise<void> {
  try {
    const sb = supabaseAdmin();
    const { data, error } = await sb.from('tt_quorum_loai').select('loai').eq('org_id', org);
    if (error) return;
    const co = new Set(((data ?? []) as any[]).map((x) => x.loai));
    const thieu = LOAI_THAY_DOI_MAC_DINH.filter((l) => !co.has(l.loai));
    if (!thieu.length) return;
    const buocKeys = (await docCauHinhQuyTrinh(org)).buoc.map((b) => b.key);
    await sb.from('tt_quorum_loai').upsert(thieu.map((l) => ({ org_id: org, loai: l.loai, ten: l.ten, buoc_keys: buocKeys })), { onConflict: 'org_id,loai', ignoreDuplicates: true });
  } catch { /* bỏ qua: trang vẫn hiển thị như cũ */ }
}
