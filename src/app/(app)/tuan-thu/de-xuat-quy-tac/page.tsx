import { supabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/PageHeader';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { nguoiDuocDuyetCap } from '../de-xuat-quy-tac-actions';
import { DeXuatBang, type DeXuatDong } from './bang';

export const dynamic = 'force-dynamic';

/** Đề xuất sửa quy tắc: việc cần tôi duyệt, và đề xuất của tôi. */
export default async function Page() {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem.</p>;
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const { data: dxs } = await sb.from('tt_de_xuat_quy_tac').select('id, quy_tac_id, nguoi_de_xuat, nguoi_de_xuat_id, noi_dung_moi, gia_tri_moi, can_cu_moi, chinh_sach_id, cap_cho, tong_cap, trang_thai, ly_do, created_at').eq('org_id', org).order('created_at', { ascending: false }).limit(200);
  const list = (dxs ?? []) as any[];
  const qtIds = [...new Set(list.map((d) => d.quy_tac_id))];
  const { data: qts } = qtIds.length ? await sb.from('tt_quy_tac').select('id, ma, noi_dung, hop_dong_id, tt_hop_dong(ma_khach)').in('id', qtIds) : { data: [] as any[] };
  const qtMap = new Map(((qts ?? []) as any[]).map((q) => [q.id, q]));
  const csIds = [...new Set(list.map((d) => d.chinh_sach_id).filter(Boolean))];
  const { data: css } = csIds.length ? await sb.from('tt_chinh_sach_quy_tac').select('id, cap').in('id', csIds) : { data: [] as any[] };
  const csMap = new Map(((css ?? []) as any[]).map((c) => [c.id, c]));
  const dong: DeXuatDong[] = [];
  for (const d of list) {
    if (d.trang_thai !== 'cho_duyet') { if (d.nguoi_de_xuat_id === n.id) dong.push(await dong_(d, false)); continue; }
    const cap = ((csMap.get(d.chinh_sach_id)?.cap ?? []) as any[]).find((c) => c.so === d.cap_cho);
    const duoc = cap ? await nguoiDuocDuyetCap(org, cap) : [];
    const toiDuocDuyet = (duoc.includes(n.id) && d.nguoi_de_xuat_id !== n.id) || ((n.laAdmin || coQuyen(n, 'quan_tri')) && d.nguoi_de_xuat_id !== n.id);
    if (toiDuocDuyet || d.nguoi_de_xuat_id === n.id) dong.push(await dong_(d, toiDuocDuyet));
  }
  async function dong_(d: any, choToi: boolean): Promise<DeXuatDong> {
    const qt: any = qtMap.get(d.quy_tac_id);
    const nguoiId = n!.id;
    return { id: d.id, ma: qt?.ma ?? '', khach: qt?.tt_hop_dong?.ma_khach ?? '', noiDungCu: qt?.noi_dung ?? '', noiDungMoi: d.noi_dung_moi, noiDungMoiGoc: d.noi_dung_moi, giaTri: d.gia_tri_moi ?? '', canCu: d.can_cu_moi ?? '', nguoiDeXuat: d.nguoi_de_xuat, trangThai: d.trang_thai, capCho: d.cap_cho, tongCap: d.tong_cap, lyDo: d.ly_do ?? '', choToi, laCuaToi: d.nguoi_de_xuat_id === nguoiId };
  }
  return (
    <>
      <PageHeader eyebrow="Khách hàng & Hợp đồng" title="Đề xuất sửa quy tắc" description="Việc cần bạn duyệt và đề xuất bạn đã gửi. Đồng ý ở đủ cấp thì quy tắc được cập nhật." />
      <DeXuatBang ds={dong} />
    </>
  );
}
