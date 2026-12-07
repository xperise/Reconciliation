import { damBaoLoaiThayDoi } from '@/lib/tuan-thu/loai-thay-doi';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { KichHoatChinhSach } from './kich-hoat-chinh-sach';
import { DatCauHinhChinhSach } from './dat-cau-hinh-chinh-sach';
import { DuyetBangKe } from './duyet-bang-ke';
import { AgentChungChinhSach, ThamSoChinhSach, ThamSoTheoKhach } from './agent-tham-so';
import { AGENT_CHUNG, MAC_DINH_CHUNG } from '@/lib/tuan-thu/agent-chung';
import { docCauHinhQuyTrinh } from '@/lib/tuan-thu/cau-hinh-db';

export const dynamic = 'force-dynamic';

/** Chính sách phê duyệt: duyệt bảng kê, agent chung, đổi tham số, kích hoạt, ai được đặt cấu hình lên Beautiful / Admin. (Chính sách sửa / xoá quy tắc theo khách đã bỏ cùng quy tắc 4 phòng — 07/12/2026.) */
export default async function ChinhSachPage() {
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const [{ data: roles }, { data: tv }, { data: hds }, { data: kh }] = await Promise.all([
    sb.from('tt_role').select('key, ten').eq('org_id', org).order('thu_tu').order('key'),
    sb.from('tt_thanh_vien').select('user_id, phong_ban, profiles(email, full_name)').eq('org_id', org),
    sb.from('tt_hop_dong').select('id, ma_khach').eq('org_id', org).order('ma_khach'),
    sb.from('tt_chinh_sach_kich_hoat').select('id, hop_dong_id, nguoi_loai, nguoi_gia_tri').eq('org_id', org),
  ]);
  const cau = await docCauHinhQuyTrinh(org);
  const { data: quyenAg } = await sb.from('tt_agent_chung_quyen').select('ma, phong_ban').eq('org_id', org);
  // select('*'): cột sua_truc_tiep chỉ có sau SQL 99 — dò riêng để báo
  const { data: chuoiAg } = await sb.from('tt_agent_chung_chuoi').select('*').eq('org_id', org);
  const { error: e99 } = await sb.from('tt_agent_chung_chuoi').select('sua_truc_tiep').limit(1);
  await damBaoLoaiThayDoi(org);
  const { data: loaiQ } = await sb.from('tt_quorum_loai').select('loai, ten, buoc_keys, can_duyet, cap').eq('org_id', org).order('loai');
  // Chuỗi duyệt bảng kê riêng theo khách (SQL 87)
  const { data: buocKhach, error: eBuocKhach } = await sb.from('tt_buoc_quy_trinh_khach').select('hop_dong_id, buoc').eq('org_id', org);
  // Chuỗi đổi tham số riêng theo khách (SQL 86); chưa chạy SQL thì báo trên màn hình
  const { data: chuoiKhach, error: eChuoiKhach } = await sb.from('tt_quorum_loai_khach').select('hop_dong_id, loai, can_duyet, cap').eq('org_id', org);
  // Ai được đặt cấu hình lên Beautiful / Admin (SQL 101)
  const { data: datCh, error: eDatCh } = await sb.from('tt_chinh_sach_dat_cau_hinh').select('id, noi, hop_dong_id, nguoi_loai, nguoi_gia_tri').eq('org_id', org);
  const nguoi = ((tv ?? []) as any[]).map((t) => ({ id: t.user_id as string, ten: (t.profiles?.full_name || t.profiles?.email || t.user_id) as string, phong: t.phong_ban as string }));
  return (
    <div className="flex flex-col gap-6">
      <DuyetBangKe buocDau={cau.buoc as any[]} roles={cau.roles.map((r: any) => ({ key: r.key, ten: r.ten, kichHoat: !!r.kichHoat }))} phongs={(roles ?? []) as any[]} nguoi={nguoi} khach={(hds ?? []) as any[]} rieng={((buocKhach ?? []) as any[]).map((x) => ({ hop_dong_id: x.hop_dong_id, buoc: (x.buoc ?? []) as any[] }))} thieuBang={!!eBuocKhach} />
      <AgentChungChinhSach
        ds={AGENT_CHUNG.map((ma) => ({ ma, ten: MAC_DINH_CHUNG[ma].ten, phongDuocDeXuat: ((quyenAg ?? []) as any[]).filter((x) => x.ma === ma).map((x) => x.phong_ban), cap: (((chuoiAg ?? []) as any[]).find((x) => x.ma === ma)?.cap ?? []) as any[], suaTrucTiep: (((chuoiAg ?? []) as any[]).find((x) => x.ma === ma)?.sua_truc_tiep ?? []) as any[] }))}
        thieuSql99={!!e99}
        phongs={(roles ?? []) as any[]}
        nguoi={nguoi}
      />
      <ThamSoChinhSach loai={((loaiQ ?? []) as any[]).map((x) => ({ loai: x.loai, ten: x.ten, buocKeys: x.buoc_keys ?? [], canDuyet: x.can_duyet !== false, cap: (x.cap ?? []) as any[] }))} buoc={cau.buoc.map((b: any) => ({ key: b.key, nhom: b.nhom ?? b.thuTu, roleKey: b.roleKey }))} phongs={(roles ?? []) as any[]} nguoi={nguoi} />
      <ThamSoTheoKhach
        ds={((chuoiKhach ?? []) as any[]).map((x) => ({ hop_dong_id: x.hop_dong_id, loai: x.loai, can_duyet: x.can_duyet !== false, cap: (x.cap ?? []) as any[] }))}
        loai={((loaiQ ?? []) as any[]).map((x) => ({ loai: x.loai, ten: x.ten }))}
        khach={(hds ?? []) as any[]}
        phongs={(roles ?? []) as any[]}
        nguoi={nguoi}
        thieuBang={!!eChuoiKhach}
      />
      <KichHoatChinhSach ds={(kh ?? []) as any[]} phongs={(roles ?? []) as any[]} nguoi={nguoi} khach={(hds ?? []) as any[]} />
      <DatCauHinhChinhSach ds={(datCh ?? []) as any[]} phongs={(roles ?? []) as any[]} nguoi={nguoi} khach={(hds ?? []) as any[]} thieuBang={!!eDatCh} />
    </div>
  );
}
