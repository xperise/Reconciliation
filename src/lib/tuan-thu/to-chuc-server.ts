import { AsyncLocalStorage } from 'node:async_hooks';
import { cache } from 'react';
import { currentUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { TO_CHUC_KHONG_CO_ID, TO_CHUC_MAC_DINH_ID } from './to-chuc';

/**
 * Tổ chức đang làm việc (SQL 51).
 *  1. Việc chạy nền (cron) bọc trong `chayTrongToChuc(org, fn)` → tổ chức đó.
 *  2. Người đăng nhập có dòng trong tt_nguoi_to_chuc → tổ chức của họ.
 *  3. Không xác định được (chưa gán tổ chức, hoặc chạy nền không bọc):
 *     - hệ thống chỉ có MỘT tổ chức → tổ chức đó (giữ hành vi cũ);
 *     - có từ hai tổ chức → TO_CHUC_KHONG_CO_ID: đọc ra rỗng, ghi bị khoá ngoại chặn,
 *       không bao giờ ghi nhầm vào tổ chức mặc định. Không ném lỗi để khung trang chung không gãy.
 */
const ngCanh = new AsyncLocalStorage<string>();

/** Chạy `fn` trong một tổ chức xác định (cron, việc nền). Mọi lệnh `toChucHienTai()` bên trong trả về `org`. */
export function chayTrongToChuc<T>(org: string, fn: () => Promise<T>): Promise<T> {
  return ngCanh.run(org, fn);
}

export async function toChucHienTai(): Promise<string> {
  return ngCanh.getStore() ?? toChucTheoPhien();
}

const toChucTheoPhien = cache(async (): Promise<string> => {
  const sb = supabaseAdmin();
  const u = await currentUser();
  if (u) {
    const { data, error } = await sb.from('tt_nguoi_to_chuc').select('org_id').eq('user_id', u.id).limit(1).maybeSingle();
    if (error) throw new Error(`Không xác định được tổ chức: ${error.message}`);
    if (data?.org_id) return data.org_id as string;
  }
  return toChucDuNhat(u ? 'tài khoản chưa được gán tổ chức' : 'chạy nền không truyền tổ chức');
});

async function toChucDuNhat(lyDo: string): Promise<string> {
  const { data, error } = await supabaseAdmin().from('tt_to_chuc').select('id').limit(2);
  if (error || !data?.length) return TO_CHUC_MAC_DINH_ID; // chưa chạy SQL 50 / chưa có tổ chức nào: như trước
  if (data.length === 1) return data[0].id as string;
  console.warn(`[tuan-thu] không xác định được tổ chức (${lyDo}); có nhiều tổ chức nên không dùng mặc định.`);
  return TO_CHUC_KHONG_CO_ID;
}
