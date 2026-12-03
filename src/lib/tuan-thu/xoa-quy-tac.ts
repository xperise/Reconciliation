import { supabaseAdmin } from '@/lib/supabase/admin';
import { writeAudit } from '@/lib/audit';

export const CAN_SQL_96 = 'Cần chạy SQL 96 (96_tuan_thu_xoa_quy_tac_theo_chinh_sach.sql) trên Supabase để xoá quy tắc qua duyệt.';

/** Hợp đồng còn lần chạy chưa gửi thì không xoá quy tắc (xoá giữa chừng làm sai kết quả kiểm tra). Ném lỗi nếu còn. */
export async function chanXoaKhiConLanChay(org: string, hopDongId: string) {
  const { count } = await supabaseAdmin().from('tt_lan_chay').select('id', { count: 'exact', head: true }).eq('org_id', org).eq('hop_dong_id', hopDongId).neq('buoc', 'da_gui');
  if (count) throw new Error(`Hợp đồng còn ${count} lần chạy chưa gửi; xoá quy tắc có thể làm sai kết quả kiểm tra. Hoàn tất hoặc xoá các lần chạy đó trước.`);
}

/** Xoá hẳn một quy tắc + ghi audit (dùng cho xoá trực tiếp và cho đề xuất xoá đã duyệt đủ). */
export async function xoaQuyTacThat(org: string, qt: any, nguoi: { id: string; email: string | null }, ghiChu?: Record<string, unknown>) {
  await chanXoaKhiConLanChay(org, qt.hop_dong_id);
  const { error } = await supabaseAdmin().from('tt_quy_tac').delete().eq('org_id', org).eq('id', qt.id);
  if (error) throw new Error(error.message);
  await writeAudit({ actorId: nguoi.id, actorEmail: nguoi.email, action: 'tuan_thu.xoa_quy_tac', entity: 'tt_quy_tac', entityId: qt.id, before: { hop_dong_id: qt.hop_dong_id, ma: qt.ma, noi_dung: qt.noi_dung, gia_tri: qt.gia_tri, can_cu: qt.can_cu, phong_ban: qt.phong_ban }, after: ghiChu });
}
