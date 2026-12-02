import { supabaseAdmin } from '@/lib/supabase/admin';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { ChinhSachQuyTacBang } from './chinh-sach-quy-tac';
import { KichHoatChinhSach } from './kich-hoat-chinh-sach';
import { DuyetBangKe } from './duyet-bang-ke';
import { docCauHinhQuyTrinh } from '@/lib/tuan-thu/cau-hinh-db';

export const dynamic = 'force-dynamic';

/** Chính sách phê duyệt, tab Quy tắc: ai được sửa quy tắc của phòng nào, khách nào, và cần duyệt ra sao. */
export default async function ChinhSachPage() {
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const [{ data: cs }, { data: roles }, { data: tv }, { data: hds }, { data: kh }] = await Promise.all([
    sb.from('tt_chinh_sach_quy_tac').select('*').eq('org_id', org).order('created_at', { ascending: false }),
    sb.from('tt_role').select('key, ten').eq('org_id', org).order('thu_tu').order('key'),
    sb.from('tt_thanh_vien').select('user_id, phong_ban, profiles(email, full_name)').eq('org_id', org),
    sb.from('tt_hop_dong').select('id, ma_khach').eq('org_id', org).order('ma_khach'),
    sb.from('tt_chinh_sach_kich_hoat').select('id, hop_dong_id, nguoi_loai, nguoi_gia_tri').eq('org_id', org),
  ]);
  const cau = await docCauHinhQuyTrinh(org);
  const nguoi = ((tv ?? []) as any[]).map((t) => ({ id: t.user_id as string, ten: (t.profiles?.full_name || t.profiles?.email || t.user_id) as string, phong: t.phong_ban as string }));
  return (
    <div className="flex flex-col gap-6">
      <ChinhSachQuyTacBang
        dsChinhSach={(cs ?? []) as any[]}
        phongs={(roles ?? []) as any[]}
        nguoi={nguoi}
        khach={(hds ?? []) as any[]}
      />
      <DuyetBangKe buocDau={cau.buoc as any[]} roles={cau.roles.map((r: any) => ({ key: r.key, ten: r.ten, kichHoat: !!r.kichHoat }))} phongs={(roles ?? []) as any[]} nguoi={nguoi} />
      <KichHoatChinhSach ds={(kh ?? []) as any[]} phongs={(roles ?? []) as any[]} nguoi={nguoi} khach={(hds ?? []) as any[]} />
    </div>
  );
}
