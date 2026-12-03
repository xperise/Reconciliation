import { supabaseAdmin } from '@/lib/supabase/admin';
import { chuoiChinhSach } from '@/lib/tuan-thu/chinh-sach-quy-tac';
import { PageHeader } from '@/components/PageHeader';
import { nguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { idTheoEmail, xetNguoiDuyetCap } from '@/lib/tuan-thu/duyet-luong';
import { DeXuatBang, type DeXuatDong } from './bang';

export const dynamic = 'force-dynamic';

/** Đề xuất sửa quy tắc: việc cần tôi duyệt, và đề xuất của tôi. */
export default async function Page() {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem.</p>;
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const { data: dxs } = await sb.from('tt_de_xuat_quy_tac').select('*').eq('org_id', org).order('created_at', { ascending: false }).limit(200);
  const list = (dxs ?? []) as any[];
  const qtIds = [...new Set(list.map((d) => d.quy_tac_id).filter(Boolean))];
  const { data: qts } = qtIds.length ? await sb.from('tt_quy_tac').select('id, ma, noi_dung, hop_dong_id, tt_hop_dong(ma_khach)').in('id', qtIds) : { data: [] as any[] };
  const qtMap = new Map(((qts ?? []) as any[]).map((q) => [q.id, q]));
  const csIds = [...new Set(list.map((d) => d.chinh_sach_id).filter(Boolean))];
  const { data: css } = csIds.length ? await sb.from('tt_chinh_sach_quy_tac').select('id, cap, so_cap').in('id', csIds) : { data: [] as any[] };
  const csMap = new Map(((css ?? []) as any[]).map((c) => [c.id, c]));
  const dong: DeXuatDong[] = [];
  for (const d of list) {
    if (d.trang_thai !== 'cho_duyet') { if (d.nguoi_de_xuat_id === n.id) dong.push(await dong_(d, false)); continue; }
    const { data: dy } = await sb.from('tt_de_xuat_quy_tac_duyet').select('*').eq('de_xuat_id', d.id);
    const dyAll = (dy ?? []) as any[];
    const daQd = dyAll.some((r) => r.cap === d.cap_cho && (r.vong ?? 1) === (d.vong ?? 1) && r.nguoi_duyet === n.email);
    const x = await xetNguoiDuyetCap(org, n, chuoiChinhSach((csMap.get(d.chinh_sach_id)?.cap ?? []) as any[], csMap.get(d.chinh_sach_id)?.so_cap), d.cap_cho, d.nguoi_de_xuat_id,
      (so) => idTheoEmail(dyAll.filter((r) => r.cap === so && r.quyet_dinh === 'dong_y').map((r) => r.nguoi_duyet)));
    const toiDuocDuyet = x.choPhep && !daQd;
    if (toiDuocDuyet || d.nguoi_de_xuat_id === n.id) dong.push(await dong_(d, toiDuocDuyet, x.capTruoc));
  }
  async function dong_(d: any, choToi: boolean, capTruoc: number | null = null): Promise<DeXuatDong> {
    const qt: any = qtMap.get(d.quy_tac_id);
    const nguoiId = n!.id;
    return { id: d.id, hanhDong: d.hanh_dong === 'xoa' ? 'xoa' : 'sua', ma: qt?.ma ?? d.ma_quy_tac ?? '', khach: qt?.tt_hop_dong?.ma_khach ?? '', noiDungCu: qt?.noi_dung ?? '', noiDungMoi: d.noi_dung_moi, noiDungMoiGoc: d.noi_dung_moi, giaTri: d.gia_tri_moi ?? '', canCu: d.can_cu_moi ?? '', nguoiDeXuat: d.nguoi_de_xuat, trangThai: d.trang_thai, capCho: d.cap_cho, tongCap: d.tong_cap, lyDo: d.ly_do ?? '', choToi, capTruoc, laCuaToi: d.nguoi_de_xuat_id === nguoiId };
  }
  return (
    <>
      <PageHeader eyebrow="Khách hàng & Hợp đồng" title="Đề xuất sửa / xoá quy tắc" description="Việc cần bạn duyệt và đề xuất bạn đã gửi. Đồng ý ở đủ cấp thì quy tắc được cập nhật (hoặc bị xoá với đề xuất xoá)." />
      <DeXuatBang ds={dong} />
    </>
  );
}
