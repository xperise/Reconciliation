import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { BangHangLoat, type Dong } from './bang';

export const dynamic = 'force-dynamic';

/** Xem và sửa hàng loạt thông tin liên hệ, PM, SLA của mọi khách (lấy từ Master Data). */
export default async function Page() {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem.</p>;
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const { data: hds } = await sb.from('tt_hop_dong').select('id, ma_khach, trang_thai, group_id, billing_groups(*)').eq('org_id', org).order('ma_khach');
  const ds: Dong[] = ((hds ?? []) as any[]).map((h) => {
    const g = h.billing_groups ?? {};
    return {
      hop_dong_id: h.id, ma_khach: h.ma_khach, trang_thai: h.trang_thai ?? '', group_id: h.group_id ?? null, ten_nhom: g.ten_nhom ?? null,
      pm: g.pm ?? '', email_l1: g.email_l1 ?? '', email_l2: g.email_l2 ?? '', email_l3: g.email_l3 ?? '', email_ke_toan: g.email_ke_toan ?? '',
      email_pm: g.email_pm ?? '', email_high_level: g.email_high_level ?? '', email_cc: g.email_cc ?? '',
      ngay_gui_bang_ke_thuc_te: g.ngay_gui_bang_ke_thuc_te ?? '', sla_chap_nhan_thuc_te: g.sla_chap_nhan_thuc_te ?? '',
      sla_phan_hoi_dieu_chinh: g.sla_phan_hoi_dieu_chinh ?? '', sla_ky_bien_ban: g.sla_ky_bien_ban ?? '', sla_hstt: g.sla_hstt ?? '',
      payment_term: g.payment_term ?? '', ho_so_thanh_toan: g.ho_so_thanh_toan ?? '',
    };
  });
  const duocSua = !!(n.laAdmin || n.phong_ban === 'ke_toan');
  return (
    <>
      <PageHeader eyebrow="Khách hàng & Hợp đồng" title="Thông tin liên hệ & SLA hàng loạt"
        description="Xem và sửa cùng lúc email đầu mối, PM và SLA của mọi khách. Một lần bấm lưu cho tất cả." />
      <p className="mb-3 text-[12px]"><Link href="/tuan-thu/quy-tac" className="underline">← Khách hàng & Hợp đồng</Link></p>
      <div className="card card-pad"><BangHangLoat ds={ds} duocSua={duocSua} /></div>
    </>
  );
}
