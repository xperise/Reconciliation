import { supabaseAdmin } from '@/lib/supabase/admin';
import { docCauHinhQuyTrinh } from './cau-hinh-db';
import type { QuyTrinhCauHinh } from './cau-hinh';

export type GhimQuyTacChung = { ma: string; chung_id: string; phien_ban: number | null };

/**
 * Ghim vào lần chạy vừa tạo những gì có thể đổi sau đó (dùng cho cả tải tay và đồng bộ tự động):
 *  - chuỗi duyệt hiện hành của khách (SQL 90, `chuoi_duyet`);
 *  - phiên bản skill hiện tại của từng phòng (SQL 57, `skill_phien_ban`);
 *  - phiên bản quy tắc chung mà các quy tắc của khách đang kế thừa (SQL 97, `quy_tac_chung_ghim`).
 * Cột nào chưa có (migration chưa chạy) thì bỏ qua cột đó, không làm hỏng lần chạy. Trả cấu hình quy trình đã ghim.
 */
export async function ghimLanChay(org: string, lanChayId: string, hopDongId: string): Promise<QuyTrinhCauHinh> {
  const sb = supabaseAdmin();
  const cau = await docCauHinhQuyTrinh(org, hopDongId);
  const ghi = async (cot: string, giaTri: unknown) => {
    const { error } = await sb.from('tt_lan_chay').update({ [cot]: giaTri }).eq('org_id', org).eq('id', lanChayId);
    if (error && !error.message.includes(cot)) console.warn(`[tuan-thu] ghim ${cot}:`, error.message);
  };
  await ghi('chuoi_duyet', cau.buoc);
  const { skillHienHanh } = await import('./agent');
  const pins: Record<string, number> = {};
  for (const r of cau.roles) { try { pins[r.key] = (await skillHienHanh(r.key as any, org)).phien_ban; } catch { /* phòng chưa có skill */ } }
  await ghi('skill_phien_ban', pins);
  const { data: qts, error: eQt } = await sb.from('tt_quy_tac').select('ma, chung_id, chung_phien_ban').eq('org_id', org).eq('hop_dong_id', hopDongId).not('chung_id', 'is', null);
  if (!eQt) await ghi('quy_tac_chung_ghim', ((qts ?? []) as any[]).map((q): GhimQuyTacChung => ({ ma: q.ma, chung_id: q.chung_id, phien_ban: q.chung_phien_ban ?? null })));
  return cau;
}
