import { supabaseAdmin } from '@/lib/supabase/admin';

/**
 * Agent dùng chung: chỉ dẫn (skill) có phiên bản, lưu trong tt_agent_chung (SQL 69).
 * Không có dòng trong bảng thì dùng chỉ dẫn mặc định dưới đây, để hệ thống không bao giờ thiếu chỉ dẫn.
 */
export const AGENT_CHUNG = ['ghep_cot', 'trich_hop_dong', 'doc_hop_dong'] as const;
export type MaAgentChung = (typeof AGENT_CHUNG)[number];

export const MAC_DINH_CHUNG: Record<MaAgentChung, { ten: string; mo_ta: string; noi_dung: string }> = {
  ghep_cot: { ten: 'Ghép cột mẫu bảng kê', mo_ta: 'Gợi ý ghép cột mẫu bảng kê với cột file raw khi upload mẫu.', noi_dung: 'Bạn ghép cột bảng kê của khách với cột của file raw hệ thống. Chỉ ghép khi chắc chắn cùng ý nghĩa; không chắc thì để "".' },
  trich_hop_dong: { ten: 'Trích thông tin khi thêm hợp đồng', mo_ta: 'Điền sẵn form thêm hợp đồng từ file PDF.', noi_dung: 'Bạn trích thông tin từ hợp đồng khách hàng (tiếng Việt) để điền sẵn một biểu mẫu.\nChỉ dùng nội dung văn bản. Không suy đoán. Không tìm thấy thì ghi null.\nTrả về DUY NHẤT một đối tượng JSON, không có chữ nào khác, không có markdown.' },
  doc_hop_dong: { ten: 'Đọc hợp đồng (chung)', mo_ta: 'Chỉ dẫn chung khi agent đọc hợp đồng, trước chỉ dẫn riêng của từng phòng.', noi_dung: 'Bạn là agent pháp chế - vận hành của Xperise (Công ty Cổ phần Universal Travel Solutions Network). Đọc hợp đồng khách hàng để hệ thống kiểm bảng kê gửi khách tuân thủ đúng hợp đồng. Chỉ dựa trên văn bản; không suy đoán. Trả lời tiếng Việt.' },
};

/** Chỉ dẫn đang dùng và số phiên bản của một agent dùng chung. Không có trong database thì phiên bản 0 (mặc định trong mã). */
export async function skillChungVersion(ma: MaAgentChung, orgId: string): Promise<{ noi_dung: string; phien_ban: number }> {
  try {
    const { data } = await supabaseAdmin().from('tt_agent_chung').select('noi_dung, phien_ban').eq('org_id', orgId).eq('ma', ma).order('phien_ban', { ascending: false }).limit(1).maybeSingle();
    if (data?.noi_dung?.trim()) return { noi_dung: data.noi_dung, phien_ban: data.phien_ban };
  } catch { /* bảng chưa có (chưa chạy SQL 69): dùng mặc định */ }
  return { noi_dung: MAC_DINH_CHUNG[ma].noi_dung, phien_ban: 0 };
}

/** Chỉ dẫn đang dùng của một agent dùng chung. */
export async function skillChung(ma: MaAgentChung, orgId: string): Promise<string> {
  return (await skillChungVersion(ma, orgId)).noi_dung;
}

/** Phiên bản đang dùng của mọi agent dùng chung, ghi vào lần chạy khi tạo. */
export async function pinAgentChung(orgId: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const ma of AGENT_CHUNG) out[ma] = (await skillChungVersion(ma, orgId)).phien_ban;
  return out;
}

/**
 * Chỉ dẫn đúng phiên bản đã ghim cho lần chạy. Nếu phiên bản đã ghim không còn trong database
 * (hoặc ghim là 0 = mặc định trong mã), dùng đúng bản đó nếu có, không thì dùng mặc định.
 */
export async function skillChungTai(ma: MaAgentChung, orgId: string, phienBan: number | undefined): Promise<string> {
  if (!phienBan) return MAC_DINH_CHUNG[ma].noi_dung;
  try {
    const { data } = await supabaseAdmin().from('tt_agent_chung').select('noi_dung').eq('org_id', orgId).eq('ma', ma).eq('phien_ban', phienBan).maybeSingle();
    if (data?.noi_dung?.trim()) return data.noi_dung;
  } catch { /* bảng chưa có */ }
  return MAC_DINH_CHUNG[ma].noi_dung;
}
