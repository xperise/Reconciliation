import { supabaseAdmin } from '@/lib/supabase/admin';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { PhongBanBang } from './phong-ban-bang';

export const dynamic = 'force-dynamic';

/** Mục Phòng ban: danh sách phòng, và trong mỗi phòng có những ai, với chức vụ và vai trò. */
export default async function PhongBanPage() {
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const [{ data: roles }, { data: tv }, { data: buoc }] = await Promise.all([
    sb.from('tt_role').select('key, ten, thu_tu').eq('org_id', org).order('thu_tu').order('key'),
    sb.from('tt_thanh_vien').select('user_id, phong_ban, chuc_vu, vai_tro, profiles(email, full_name)').eq('org_id', org),
    sb.from('tt_buoc_quy_trinh').select('role_key').eq('org_id', org),
  ]);
  const soBuoc = new Map<string, number>();
  for (const b of (buoc ?? []) as any[]) soBuoc.set(b.role_key, (soBuoc.get(b.role_key) ?? 0) + 1);
  const ds = ((roles ?? []) as any[]).map((r) => ({
    key: r.key as string, ten: r.ten as string, soBuoc: soBuoc.get(r.key) ?? 0,
    nguoi: ((tv ?? []) as any[]).filter((t) => t.phong_ban === r.key).map((t) => ({
      ten: (t.profiles?.full_name || t.profiles?.email || t.user_id) as string, email: (t.profiles?.email ?? '') as string,
      chucVu: (t.chuc_vu ?? '') as string, vaiTro: (t.vai_tro ?? 'user') as string,
    })),
  }));
  return <PhongBanBang ds={ds} />;
}
