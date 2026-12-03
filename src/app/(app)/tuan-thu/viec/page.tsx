import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { chuoiChinhSach } from '@/lib/tuan-thu/chinh-sach-quy-tac';
import { nguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { docCauHinhQuyTrinh } from '@/lib/tuan-thu/cau-hinh-db';
import { apDanhSachBuoc } from '@/lib/tuan-thu/cau-hinh';
import { coTheDuyet, coTheKiemSoat, nhomHienTai } from '@/lib/tuan-thu/may-trang-thai';
import { TEN_PHONG_BAN, TEN_MUC_DO } from '@/lib/tuan-thu/types';
import { MAC_DINH_CHUNG } from '@/lib/tuan-thu/agent-chung';
import { DeXuatBang } from '../de-xuat-quy-tac/bang';
import { dsDeXuatQuyTac } from '../de-xuat-quy-tac/du-lieu';

export const dynamic = 'force-dynamic';

type Viec = { ma: string; tieuDe: string; chiTiet: string; href: string; uuTien: number };

/** Nhóm để lọc việc. */
const NHOM: { key: string; ten: string; ma: string[] }[] = [
  { key: 'bang_ke', ten: 'Bảng kê', ma: ['bang_ke', 'ceo', 'kiem_soat'] },
  { key: 'quy_tac', ten: 'Quy tắc', ma: ['quy_tac', 'de_xuat_quy_tac', 'quy_tac_chung', 'canh_bao_chung'] },
  { key: 'tham_so', ten: 'Đổi tham số', ma: ['sua_doi', 'doi_tham_so'] },
  { key: 'agent', ten: 'Agent', ma: ['agent_chung', 'agent_chung_cho'] },
];
const nhomCua = (ma: string) => NHOM.find((g) => g.ma.includes(ma))?.key ?? 'khac';

/**
 * Việc của tôi: nơi nhận thông tin và phê duyệt (gộp cả trang Đề xuất quy tắc cũ).
 * Tab "Việc cần làm": việc đang chờ đúng người đăng nhập, lọc theo nhóm (bảng kê, quy tắc, đổi tham số, agent).
 * Tab "Đề xuất sửa / xoá quy tắc": duyệt ngay tại chỗ + theo dõi đề xuất mình đã gửi.
 */
export default async function Page({ searchParams }: { searchParams: { tab?: string; nhom?: string } }) {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem việc của bạn.</p>;
  const org = await toChucHienTai();
  const sb = supabaseAdmin();
  const cauMacDinh = await docCauHinhQuyTrinh(org);
  const pb = n.phong_ban ?? '';
  const viec: Viec[] = [];

  // 1) Bảng kê đang ở bước phòng mình (hoặc CEO)
  const { data: runs } = await sb.from('tt_lan_chay').select('*, tt_hop_dong(ma_khach)')
    .eq('org_id', org).neq('buoc', 'da_gui').order('created_at', { ascending: false }).limit(200);
  const dsRun = (runs ?? []) as any[];
  const idRun = dsRun.map((r) => r.id);
  const { data: cbMo } = idRun.length ? await sb.from('tt_canh_bao').select('lan_chay_id, muc_do, giai_trinh, bo_qua').eq('org_id', org).in('lan_chay_id', idRun) : { data: [] as any[] };
  const moCb = new Map<string, number>();
  for (const c of (cbMo ?? []) as any[]) {
    if (c.muc_do === 'theo_doi' || c.bo_qua || (c.giai_trinh ?? '').trim()) continue;
    moCb.set(c.lan_chay_id, (moCb.get(c.lan_chay_id) ?? 0) + 1);
  }
  // Chuỗi duyệt bảng kê có thể riêng theo khách (SQL 87): đọc một lần cho mỗi khách
  const cauKhach = new Map<string, Awaited<ReturnType<typeof docCauHinhQuyTrinh>>>();
  for (const hdId of new Set(dsRun.map((r) => r.hop_dong_id as string))) cauKhach.set(hdId, await docCauHinhQuyTrinh(org, hdId));
  for (const r of dsRun) {
    // Chuỗi ghim vào lần chạy lúc tạo (SQL 90) thắng chuỗi hiện hành của khách
    const cau = apDanhSachBuoc(cauMacDinh, r.chuoi_duyet) ?? cauKhach.get(r.hop_dong_id) ?? cauMacDinh;
    if (nhomHienTai(cau, r.buoc) === null) continue;
    const ma = r.tt_hop_dong?.ma_khach ?? '';
    const ten = `${ma} · tháng ${r.thang}${r.dot ? ` · đợt ${r.dot}` : ''}`;
    const href = `/tuan-thu/chay/${r.id}`;
    const laKeToan = r.buoc === 'cho_ke_toan' && pb === 'ke_toan';
    const canhBao = moCb.get(r.id) ?? 0;
    if (laKeToan) viec.push({ ma: 'bang_ke', tieuDe: `Xử lý bảng kê ${ten}`, chiTiet: `Vòng ${r.vong}${canhBao ? ` · ${canhBao} cảnh báo chờ giải trình` : ' · không còn cảnh báo chờ'}`, href, uuTien: canhBao ? 1 : 2 });
    if (pb && pb !== 'ke_toan' && (coTheDuyet(cau, r.buoc, pb) || coTheKiemSoat(cau, r.buoc, pb, 'chan') || coTheKiemSoat(cau, r.buoc, pb, 'tra_ve'))) {
      viec.push({ ma: 'kiem_soat', tieuDe: `Kiểm soát bảng kê ${ten}`, chiTiet: `${TEN_PHONG_BAN[pb] ?? pb} · vòng ${r.vong} · chặn hoặc trả về nếu có vấn đề`, href, uuTien: 1 });
    }
    if (pb === 'ceo') {
      if (r.buoc === 'cho_ceo') viec.push({ ma: 'ceo', tieuDe: `Duyệt bảng kê ${ten}`, chiTiet: `Vòng ${r.vong} · chờ CEO duyệt`, href, uuTien: 1 });
    }
  }

  // 2) Quy tắc của phòng mình đang chờ chốt (hợp đồng chưa kích hoạt)
  if (pb) {
    const { data: qt } = await sb.from('tt_quy_tac').select('hop_dong_id, chot, ma').eq('org_id', org).eq('phong_ban', pb).neq('chot', 'dong_y');
    const theoHd = new Map<string, number>();
    for (const q of (qt ?? []) as any[]) theoHd.set(q.hop_dong_id, (theoHd.get(q.hop_dong_id) ?? 0) + 1);
    if (theoHd.size) {
      const { data: hds } = await sb.from('tt_hop_dong').select('id, ma_khach, trang_thai').eq('org_id', org).in('id', [...theoHd.keys()]);
      for (const h of (hds ?? []) as any[]) {
        if (h.trang_thai === 'hieu_luc') continue;
        viec.push({ ma: 'quy_tac', tieuDe: `Chốt quy tắc ${h.ma_khach}`, chiTiet: `${theoHd.get(h.id)} quy tắc của ${TEN_PHONG_BAN[pb] ?? pb} chưa đồng ý`, href: `/tuan-thu/quy-tac/${h.id}`, uuTien: 2 });
      }
    }
  }

  // 3) Đề xuất sửa đổi đang chờ phòng mình đồng ý
  if (pb) {
    // Đề xuất có chuỗi cấp ở mục 7; ở đây chỉ đường theo phòng (quyết định tính theo vòng, SQL 95)
    const { data: sds } = await sb.from('tt_sua_doi').select('*').eq('org_id', org).eq('trang_thai', 'cho_duyet');
    const dsSd = ((sds ?? []) as any[]).filter((x) => !(x.tong_cap > 0));
    if (dsSd.length) {
      const { data: dy } = await sb.from('tt_sua_doi_duyet').select('*').eq('org_id', org).eq('phong_ban', pb).eq('cap', 0).in('sua_doi_id', dsSd.map((x) => x.id));
      const vongCua = new Map(dsSd.map((x) => [x.id, x.vong ?? 1]));
      const daDy = new Set(((dy ?? []) as any[]).filter((x) => (x.vong ?? 1) === vongCua.get(x.sua_doi_id)).map((x) => x.sua_doi_id));
      for (const sd of dsSd) if (!daDy.has(sd.id)) viec.push({ ma: 'sua_doi', tieuDe: `Đồng ý sửa đổi SĐ-${String(sd.so).padStart(2, '0')} · ${sd.ma_quy_tac}`, chiTiet: `${TEN_PHONG_BAN[pb] ?? pb} chưa đồng ý`, href: `/tuan-thu/quy-tac/${sd.hop_dong_id}?ma=${sd.ma_quy_tac}#sua-doi`, uuTien: 1 });
    }
  }

  // 5) Đề xuất sửa quy tắc đang chờ tôi duyệt ở cấp hiện tại
  {
    const { idTheoEmail, xetNguoiDuyetCap } = await import('@/lib/tuan-thu/duyet-luong');
    const { data: dxQt } = await sb.from('tt_de_xuat_quy_tac').select('*, tt_de_xuat_quy_tac_duyet(*)').eq('org_id', org).eq('trang_thai', 'cho_duyet');
    const csIds = [...new Set(((dxQt ?? []) as any[]).map((d) => d.chinh_sach_id).filter(Boolean))];
    const { data: css } = csIds.length ? await sb.from('tt_chinh_sach_quy_tac').select('id, cap, so_cap').in('id', csIds) : { data: [] as any[] };
    const csMap = new Map(((css ?? []) as any[]).map((c) => [c.id, c]));
    for (const d of (dxQt ?? []) as any[]) {
      const dyAll = (d.tt_de_xuat_quy_tac_duyet ?? []) as any[];
      if (dyAll.some((r) => r.cap === d.cap_cho && (r.vong ?? 1) === (d.vong ?? 1) && r.nguoi_duyet === n.email)) continue;
      const x = await xetNguoiDuyetCap(org, n, chuoiChinhSach((csMap.get(d.chinh_sach_id)?.cap ?? []) as any[], csMap.get(d.chinh_sach_id)?.so_cap), d.cap_cho, d.nguoi_de_xuat_id,
        (so) => idTheoEmail(dyAll.filter((r) => r.cap === so && r.quyet_dinh === 'dong_y').map((r) => r.nguoi_duyet)));
      if (x.choPhep) viec.push({ ma: 'de_xuat_quy_tac', tieuDe: `Đề xuất ${d.hanh_dong === 'xoa' ? 'xoá' : 'sửa'} quy tắc${d.ma_quy_tac ? ` ${d.ma_quy_tac}` : ''} chờ bạn duyệt`, chiTiet: `Cấp ${d.cap_cho} · mở để xem nội dung và quyết định`, href: '/tuan-thu/viec?tab=de-xuat', uuTien: 1 });
    }
  }

  // 6) Đề xuất sửa agent dùng chung đang chờ tôi duyệt ở cấp hiện tại
  {
    const { deXuatAgentChoToi } = await import('../agent/chung-actions');
    for (const d of await deXuatAgentChoToi(org, n)) viec.push({ ma: 'agent_chung', tieuDe: `Đề xuất sửa agent "${d.ma}" chờ bạn duyệt`, chiTiet: `Cấp ${d.cap} · mở Quản lý Agent để quyết định`, href: '/tuan-thu/agent?tab=chung', uuTien: 1 });
    const { data: traVeAg } = await sb.from('tt_agent_chung_de_xuat').select('id, ma, ly_do_duyet').eq('org_id', org).eq('trang_thai', 'tra_ve').eq('nguoi_email', n.email ?? '');
    for (const d of (traVeAg ?? []) as any[]) viec.push({ ma: 'agent_chung', tieuDe: `Đề xuất sửa agent "${d.ma}" bị trả về`, chiTiet: d.ly_do_duyet ? `Lý do: ${d.ly_do_duyet}` : 'Sửa rồi gửi lại', href: '/tuan-thu/agent?tab=chung', uuTien: 1 });
  }

  // 7) Đề xuất đổi tham số có chuỗi cấp đang chờ tôi duyệt ở cấp hiện tại (không duyệt hai cấp liên tiếp, theo vòng) + đề xuất của tôi bị trả về
  {
    const { nguoiDuocDuyetCap } = await import('../de-xuat-quy-tac-actions');
    const { chuoiCuaDeXuat } = await import('@/lib/tuan-thu/chuoi-tham-so');
    const { capCanDuyetTruoc, quyetCuaVong, xetCapLienTiep } = await import('@/lib/tuan-thu/quy-tac-chung');
    // select('*'): cột chuoi chỉ có sau SQL 86, vong sau SQL 95
    const { data: sds } = await sb.from('tt_sua_doi').select('*, tt_sua_doi_duyet(*)').eq('org_id', org).in('trang_thai', ['cho_duyet', 'tra_ve']);
    const dsSd = (sds ?? []) as any[];
    for (const d of dsSd.filter((x) => x.trang_thai === 'tra_ve' && x.de_xuat_boi === n.id)) {
      const tv = ((d.tt_sua_doi_duyet ?? []) as any[]).filter((x) => x.quyet_dinh === 'tra_ve').sort((a, b) => String(b.luc).localeCompare(String(a.luc)))[0];
      viec.push({ ma: 'doi_tham_so', tieuDe: `Đề xuất đổi tham số SĐ-${String(d.so).padStart(2, '0')} bị trả về`, chiTiet: tv?.y_kien ? `Lý do: ${tv.y_kien}` : 'Sửa rồi gửi lại', href: `/tuan-thu/quy-tac/${d.hop_dong_id}#sua-doi`, uuTien: 1 });
    }
    const choCap = dsSd.filter((x) => x.trang_thai === 'cho_duyet' && x.tong_cap > 0);
    const loais = [...new Set(choCap.map((d) => d.loai))];
    const { data: lqs } = loais.length ? await sb.from('tt_quorum_loai').select('loai, cap').eq('org_id', org).in('loai', loais) : { data: [] as any[] };
    const admin = n.laAdmin || n.quyen.includes('quan_tri');
    for (const d of choCap) {
      if (d.de_xuat_boi === n.id) continue;
      const chuoi = chuoiCuaDeXuat(d, (((lqs ?? []) as any[]).find((x) => x.loai === d.loai)?.cap ?? []) as any[]);
      const cap = chuoi.find((c) => c.so === d.cap_cho);
      if (!cap) continue;
      const dy = quyetCuaVong((d.tt_sua_doi_duyet ?? []) as any[], d.vong);
      if (dy.some((x) => x.cap === d.cap_cho && x.nguoi === n.id)) continue;
      const truoc = capCanDuyetTruoc(chuoi, d.cap_cho);
      const daTruoc = truoc ? dy.filter((x) => x.cap === truoc.so && x.quyet_dinh === 'dong_y').map((x) => x.nguoi) : [];
      if (!xetCapLienTiep(await nguoiDuocDuyetCap(org, cap), d.de_xuat_boi, daTruoc, n.id, admin).choPhep) continue;
      viec.push({ ma: 'doi_tham_so', tieuDe: 'Đề xuất đổi tham số chờ bạn duyệt', chiTiet: `SĐ-${String(d.so).padStart(2, '0')} · ${d.ma_quy_tac} · cấp ${d.cap_cho} · mở Sửa đổi quy tắc của khách để quyết định`, href: `/tuan-thu/quy-tac/${d.hop_dong_id}#sua-doi`, uuTien: 1 });
    }
  }

  // 8) Quy tắc chung (SQL 88): đề xuất chờ tôi duyệt, và cảnh báo bản chung trùng / khác với bản riêng của phòng tôi. Chưa chạy SQL thì bỏ qua.
  {
    const { nguoiDuocDuyetCap } = await import('../de-xuat-quy-tac-actions');
    const admin = n.laAdmin || n.quyen.includes('quan_tri');
    const { capCanDuyetTruoc, quyetCuaVong, xetCapLienTiep } = await import('@/lib/tuan-thu/quy-tac-chung');
    const { data: dxc, error: eDxc } = await sb.from('tt_de_xuat_quy_tac_chung').select('*, tt_de_xuat_quy_tac_chung_duyet(*)').eq('org_id', org).in('trang_thai', ['cho', 'tra_ve']);
    if (!eDxc) {
      for (const d of (dxc ?? []) as any[]) {
        if (d.trang_thai === 'tra_ve') {
          if (d.nguoi_de_xuat_id === n.id) viec.push({ ma: 'quy_tac_chung', tieuDe: `Đề xuất quy tắc chung ${d.ma} bị trả về`, chiTiet: d.ly_do_quyet ? `Lý do: ${d.ly_do_quyet}` : 'Sửa rồi gửi lại', href: '/tuan-thu/quy-tac-chung', uuTien: 1 });
          continue;
        }
        const chuoi = (Array.isArray(d.chuoi) ? d.chuoi : []) as any[];
        let choToi = false;
        if (!chuoi.length) choToi = admin;
        else if (d.nguoi_de_xuat_id !== n.id) {
          const cap = chuoi.find((c) => c.so === d.cap_cho);
          const qd = (d.tt_de_xuat_quy_tac_chung_duyet ?? []) as any[];
          const daQd = quyetCuaVong(qd, d.vong).some((x) => x.cap === d.cap_cho && x.nguoi_id === n.id);
          const truoc = capCanDuyetTruoc(chuoi, d.cap_cho);
          const daTruoc = truoc ? qd.filter((x) => x.cap === truoc.so && x.quyet_dinh === 'dong_y').map((x) => x.nguoi_id) : [];
          choToi = !!cap && !daQd && xetCapLienTiep(await nguoiDuocDuyetCap(org, cap), d.nguoi_de_xuat_id, daTruoc, n.id, admin).choPhep;
        }
        if (choToi) viec.push({ ma: 'quy_tac_chung', tieuDe: `Đề xuất quy tắc chung ${d.ma} chờ bạn duyệt`, chiTiet: chuoi.length ? `Cấp ${d.cap_cho}/${chuoi.length}` : 'Chờ admin duyệt', href: '/tuan-thu/quy-tac-chung', uuTien: 1 });
      }
      let q = sb.from('tt_quy_tac').select('id, canh_bao_chung, phong_ban').eq('org_id', org).not('canh_bao_chung', 'is', null);
      if (!admin) q = q.eq('phong_ban', pb || '__khong__');
      const { data: cbs } = await q;
      const soCho = ((cbs ?? []) as any[]).filter((x) => x.canh_bao_chung && !x.canh_bao_chung.da_xu_ly).length;
      if (soCho) viec.push({ ma: 'canh_bao_chung', tieuDe: `${soCho} quy tắc của khách trùng / khác bản chung`, chiTiet: 'Đang dùng bản riêng · chọn gộp vào bản chung hoặc giữ riêng', href: '/tuan-thu/quy-tac-chung#canh-bao', uuTien: 2 });
    }
  }

  // 4) Đề xuất sửa agent dùng chung: admin duyệt; phòng đề xuất theo dõi việc đang chờ
  const laQuanTri = n.laAdmin || n.quyen.includes('quan_tri');
  if (laQuanTri) {
    // Đề xuất có chuỗi cấp đã nằm ở mục 6 (theo người duyệt của cấp); ở đây chỉ đề xuất chưa có chuỗi (admin quyết)
    const { data: dxChung } = await sb.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).eq('trang_thai', 'cho_duyet');
    for (const d of ((dxChung ?? []) as any[]).filter((x) => !(x.tong_cap > 0))) viec.push({ ma: 'agent_chung', tieuDe: `Duyệt đề xuất sửa agent "${(MAC_DINH_CHUNG as any)[d.ma]?.ten ?? d.ma}"`, chiTiet: `Từ ${TEN_PHONG_BAN[d.phong_ban] ?? d.phong_ban} · ${new Date(d.luc).toLocaleDateString('vi-VN')}`, href: '/tuan-thu/agent?tab=chung', uuTien: 1 });
  } else if (pb) {
    const { data: dxChung } = await sb.from('tt_agent_chung_de_xuat').select('id, ma, luc').eq('org_id', org).eq('trang_thai', 'cho_duyet').eq('phong_ban', pb);
    for (const d of (dxChung ?? []) as any[]) viec.push({ ma: 'agent_chung_cho', tieuDe: `Đề xuất sửa agent "${(MAC_DINH_CHUNG as any)[d.ma]?.ten ?? d.ma}" của phòng đang chờ duyệt`, chiTiet: `Gửi ${new Date(d.luc).toLocaleDateString('vi-VN')}`, href: '/tuan-thu/agent?tab=chung', uuTien: 3 });
  }

  viec.sort((a, b) => a.uuTien - b.uuTien);
  const dxQt = await dsDeXuatQuyTac(n);
  const soDxChoToi = dxQt.filter((d) => d.choToi || (d.laCuaToi && d.trangThai === 'tra_ve')).length;
  const tabDx = searchParams.tab === 'de-xuat';
  const nhom = NHOM.some((g) => g.key === searchParams.nhom) || searchParams.nhom === 'khac' ? searchParams.nhom! : '';
  const dem = (k: string) => viec.filter((v) => nhomCua(v.ma) === k).length;
  const hien = nhom ? viec.filter((v) => nhomCua(v.ma) === nhom) : viec;
  const loc = [...NHOM, { key: 'khac', ten: 'Khác', ma: [] }].filter((g) => dem(g.key) > 0);
  return (
    <>
      <PageHeader eyebrow="Tuân thủ bảng kê" title="Việc của tôi" description={`Nơi nhận thông tin và phê duyệt của ${pb ? TEN_PHONG_BAN[pb] ?? pb : 'bạn'}. Bấm để đi thẳng tới đúng chỗ.`} />
      <nav className="tabs mb-4">
        <Link className="tab" data-active={!tabDx} href="/tuan-thu/viec">Việc cần làm ({viec.length})</Link>
        <Link className="tab" data-active={tabDx} href="/tuan-thu/viec?tab=de-xuat">Đề xuất sửa / xoá quy tắc{soDxChoToi ? ` (${soDxChoToi})` : ''}</Link>
      </nav>
      {tabDx ? <DeXuatBang ds={dxQt} /> : <>
        {loc.length > 1 && (
          <div className="flex gap-1 flex-wrap mb-3">
            <Link className={`btn btn-sm ${nhom ? '' : 'btn-primary'}`} href="/tuan-thu/viec">Tất cả ({viec.length})</Link>
            {loc.map((g) => <Link key={g.key} className={`btn btn-sm ${nhom === g.key ? 'btn-primary' : ''}`} href={`/tuan-thu/viec?nhom=${g.key}`}>{g.ten} ({dem(g.key)})</Link>)}
          </div>
        )}
        {hien.length === 0 ? (
          <div className="card card-pad text-[var(--ink-2)]">Không có việc đang chờ bạn{nhom ? ' trong nhóm này' : ''}.</div>
        ) : (
          <div className="card overflow-hidden">
            <table className="tbl">
              <thead><tr><th>Việc</th><th>Chi tiết</th><th></th></tr></thead>
              <tbody>{hien.map((v, i) => (
                <tr key={i}>
                  <td className="font-semibold">{v.tieuDe}</td>
                  <td className="text-[12px]">{v.chiTiet}</td>
                  <td><Link className="btn btn-sm btn-primary" href={v.href}>Mở</Link></td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </>}
    </>
  );
}
