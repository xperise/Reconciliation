import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, type NguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { docCauHinhQuyTrinh } from '@/lib/tuan-thu/cau-hinh-db';
import { apDanhSachBuoc } from '@/lib/tuan-thu/cau-hinh';
import { coTheDuyet, coTheKiemSoat, nhomHienTai } from '@/lib/tuan-thu/may-trang-thai';
import { TEN_PHONG_BAN } from '@/lib/tuan-thu/types';
import { MAC_DINH_CHUNG } from '@/lib/tuan-thu/agent-chung';
import { DeXuatBang } from '../de-xuat-quy-tac/bang';
import { dsDeXuatQuyTac } from '../de-xuat-quy-tac/du-lieu';
import { dsDeXuatChungCuaToi } from '../quy-tac-chung/du-lieu';
import { BangDeXuat as BangDeXuatChung } from '../quy-tac-chung/bang-de-xuat';
import { dsDeXuatAgent } from '../agent/du-lieu';
import { DsDeXuatAgent } from '../agent/chung-panel';
import { dsDoiThamSoCuaToi } from '../sua-doi/du-lieu';
import { BangDoiThamSo } from '../sua-doi/bang-viec';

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
const tenAgent = (ma: string) => (MAC_DINH_CHUNG as any)[ma]?.ten ?? ma;
const sd = (so: number) => `SĐ-${String(so).padStart(2, '0')}`;

/** Bảng kê đang ở bước phòng mình (hoặc CEO). */
async function viecBangKe(org: string, pb: string): Promise<Viec[]> {
  const sb = supabaseAdmin();
  const viec: Viec[] = [];
  const [cauMacDinh, { data: runs }] = await Promise.all([
    docCauHinhQuyTrinh(org),
    sb.from('tt_lan_chay').select('*, tt_hop_dong(ma_khach)').eq('org_id', org).neq('buoc', 'da_gui').order('created_at', { ascending: false }).limit(200),
  ]);
  const dsRun = (runs ?? []) as any[];
  if (!dsRun.length) return viec;
  // Chuỗi duyệt bảng kê có thể riêng theo khách (SQL 87): đọc song song, một lần cho mỗi khách
  const hdIds = [...new Set(dsRun.map((r) => r.hop_dong_id as string))];
  const [{ data: cbMo }, cauKhachDs] = await Promise.all([
    sb.from('tt_canh_bao').select('lan_chay_id, muc_do, giai_trinh, bo_qua').eq('org_id', org).in('lan_chay_id', dsRun.map((r) => r.id)),
    Promise.all(hdIds.map((id) => docCauHinhQuyTrinh(org, id))),
  ]);
  const cauKhach = new Map(hdIds.map((id, i) => [id, cauKhachDs[i]]));
  const moCb = new Map<string, number>();
  for (const c of (cbMo ?? []) as any[]) {
    if (c.muc_do === 'theo_doi' || c.bo_qua || (c.giai_trinh ?? '').trim()) continue;
    moCb.set(c.lan_chay_id, (moCb.get(c.lan_chay_id) ?? 0) + 1);
  }
  for (const r of dsRun) {
    // Chuỗi ghim vào lần chạy lúc tạo (SQL 90) thắng chuỗi hiện hành của khách
    const cau = apDanhSachBuoc(cauMacDinh, r.chuoi_duyet) ?? cauKhach.get(r.hop_dong_id) ?? cauMacDinh;
    if (nhomHienTai(cau, r.buoc) === null) continue;
    const ma = r.tt_hop_dong?.ma_khach ?? '';
    const ten = `${ma} · tháng ${r.thang}${r.dot ? ` · đợt ${r.dot}` : ''}`;
    const href = `/tuan-thu/chay/${r.id}`;
    const canhBao = moCb.get(r.id) ?? 0;
    if (r.buoc === 'cho_ke_toan' && pb === 'ke_toan') viec.push({ ma: 'bang_ke', tieuDe: `Xử lý bảng kê ${ten}`, chiTiet: `Vòng ${r.vong}${canhBao ? ` · ${canhBao} cảnh báo chờ giải trình` : ' · không còn cảnh báo chờ'}`, href, uuTien: canhBao ? 1 : 2 });
    if (pb && pb !== 'ke_toan' && (coTheDuyet(cau, r.buoc, pb) || coTheKiemSoat(cau, r.buoc, pb, 'chan') || coTheKiemSoat(cau, r.buoc, pb, 'tra_ve'))) {
      viec.push({ ma: 'kiem_soat', tieuDe: `Kiểm soát bảng kê ${ten}`, chiTiet: `${TEN_PHONG_BAN[pb] ?? pb} · vòng ${r.vong} · chặn hoặc trả về nếu có vấn đề`, href, uuTien: 1 });
    }
    if (pb === 'ceo' && r.buoc === 'cho_ceo') viec.push({ ma: 'ceo', tieuDe: `Duyệt bảng kê ${ten}`, chiTiet: `Vòng ${r.vong} · chờ CEO duyệt`, href, uuTien: 1 });
  }
  return viec;
}

/** Quy tắc của phòng mình đang chờ chốt (hợp đồng chưa kích hoạt). */
async function viecChotQuyTac(org: string, pb: string): Promise<Viec[]> {
  if (!pb) return [];
  const sb = supabaseAdmin();
  const { data: qt } = await sb.from('tt_quy_tac').select('hop_dong_id, chot, ma').eq('org_id', org).eq('phong_ban', pb).neq('chot', 'dong_y');
  const theoHd = new Map<string, number>();
  for (const q of (qt ?? []) as any[]) theoHd.set(q.hop_dong_id, (theoHd.get(q.hop_dong_id) ?? 0) + 1);
  if (!theoHd.size) return [];
  const { data: hds } = await sb.from('tt_hop_dong').select('id, ma_khach, trang_thai').eq('org_id', org).in('id', [...theoHd.keys()]);
  return ((hds ?? []) as any[]).filter((h) => h.trang_thai !== 'hieu_luc').map((h) => ({ ma: 'quy_tac', tieuDe: `Chốt quy tắc ${h.ma_khach}`, chiTiet: `${theoHd.get(h.id)} quy tắc của ${TEN_PHONG_BAN[pb] ?? pb} chưa đồng ý`, href: `/tuan-thu/quy-tac/${h.id}`, uuTien: 2 }));
}

/** Quy tắc của khách trùng / khác bản chung chưa xử lý (SQL 88). */
async function viecCanhBaoChung(org: string, n: NguoiTT, pb: string): Promise<Viec[]> {
  const admin = n.laAdmin || n.quyen.includes('quan_tri');
  let q = supabaseAdmin().from('tt_quy_tac').select('id, canh_bao_chung, phong_ban').eq('org_id', org).not('canh_bao_chung', 'is', null);
  if (!admin) q = q.eq('phong_ban', pb || '__khong__');
  const { data: cbs, error } = await q;
  if (error) return [];
  const soCho = ((cbs ?? []) as any[]).filter((x) => x.canh_bao_chung && !x.canh_bao_chung.da_xu_ly).length;
  return soCho ? [{ ma: 'canh_bao_chung', tieuDe: `${soCho} quy tắc của khách trùng / khác bản chung`, chiTiet: 'Đang dùng bản riêng · chọn gộp vào bản chung hoặc giữ riêng', href: '/tuan-thu/cau-hinh?tab=quy-tac-chung#canh-bao', uuTien: 2 }] : [];
}

const TAB = [
  { key: '', ten: 'Việc cần làm' },
  { key: 'de-xuat', ten: 'Đề xuất sửa / xoá quy tắc' },
  { key: 'quy-tac-chung', ten: 'Quy tắc chung' },
  { key: 'agent', ten: 'Agent chung' },
  { key: 'tham-so', ten: 'Đổi tham số' },
] as const;

export default async function Page({ searchParams }: { searchParams: { tab?: string; nhom?: string } }) {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem việc của bạn.</p>;
  const org = await toChucHienTai();
  const pb = n.phong_ban ?? '';
  const admin = n.laAdmin || n.quyen.includes('quan_tri');
  // Mọi nhóm đọc song song; mỗi nhóm đọc gộp (không truy vấn riêng cho từng đề xuất)
  const [bangKe, chotQt, canhBaoChung, dxQt, dxChung, dxAgent, thamSo] = await Promise.all([
    viecBangKe(org, pb),
    viecChotQuyTac(org, pb),
    viecCanhBaoChung(org, n, pb),
    dsDeXuatQuyTac(n),
    dsDeXuatChungCuaToi(org, n).catch(() => null),
    dsDeXuatAgent(org, n).catch(() => []),
    dsDoiThamSoCuaToi(org, n),
  ]);
  const viec: Viec[] = [...bangKe, ...chotQt, ...canhBaoChung];

  for (const d of dxQt.filter((x) => x.choToi)) viec.push({ ma: 'de_xuat_quy_tac', tieuDe: `Đề xuất ${d.hanhDong === 'xoa' ? 'xoá' : 'sửa'} quy tắc${d.ma ? ` ${d.ma}` : ''} chờ bạn duyệt`, chiTiet: `${d.khach ? `${d.khach} · ` : ''}cấp ${d.capCho}`, href: '/tuan-thu/viec?tab=de-xuat', uuTien: 1 });
  for (const d of dxQt.filter((x) => x.laCuaToi && x.trangThai === 'tra_ve')) viec.push({ ma: 'de_xuat_quy_tac', tieuDe: `Đề xuất ${d.hanhDong === 'xoa' ? 'xoá' : 'sửa'} quy tắc ${d.ma} bị trả về`, chiTiet: 'Sửa rồi gửi lại', href: '/tuan-thu/viec?tab=de-xuat', uuTien: 1 });

  for (const { d, choToi, guiLai } of dxChung?.dong ?? []) {
    if (choToi) viec.push({ ma: 'quy_tac_chung', tieuDe: `Đề xuất quy tắc chung ${d.ma} chờ bạn duyệt`, chiTiet: d.tong_cap ? `Cấp ${d.cap_cho}/${d.tong_cap}` : 'Chờ admin duyệt', href: '/tuan-thu/viec?tab=quy-tac-chung', uuTien: 1 });
    else if (guiLai && d.nguoi_de_xuat_id === n.id) viec.push({ ma: 'quy_tac_chung', tieuDe: `Đề xuất quy tắc chung ${d.ma} bị trả về`, chiTiet: d.ly_do_quyet ? `Lý do: ${d.ly_do_quyet}` : 'Sửa rồi gửi lại', href: '/tuan-thu/viec?tab=quy-tac-chung', uuTien: 1 });
  }

  for (const d of dxAgent) {
    if (d.choToi) viec.push({ ma: 'agent_chung', tieuDe: `Đề xuất sửa agent "${tenAgent(d.ma)}" chờ bạn duyệt`, chiTiet: `${d.tongCap ? `Cấp ${d.capCho}/${d.tongCap}` : 'Chờ admin duyệt'} · từ ${TEN_PHONG_BAN[d.phong_ban] ?? d.phong_ban}`, href: '/tuan-thu/viec?tab=agent', uuTien: 1 });
    else if (d.laCuaToi && d.trangThai === 'tra_ve') viec.push({ ma: 'agent_chung', tieuDe: `Đề xuất sửa agent "${tenAgent(d.ma)}" bị trả về`, chiTiet: d.lyDoDuyet ? `Lý do: ${d.lyDoDuyet}` : 'Sửa rồi gửi lại', href: '/tuan-thu/viec?tab=agent', uuTien: 1 });
    else if (!admin && d.trangThai === 'cho_duyet' && d.phong_ban === pb) viec.push({ ma: 'agent_chung_cho', tieuDe: `Đề xuất sửa agent "${tenAgent(d.ma)}" của phòng đang chờ duyệt`, chiTiet: `Gửi ${new Date(d.luc).toLocaleDateString('vi-VN')}`, href: '/tuan-thu/viec?tab=agent', uuTien: 3 });
  }

  for (const x of thamSo) {
    if (x.choToi) viec.push({ ma: x.s.tong_cap > 0 ? 'doi_tham_so' : 'sua_doi', tieuDe: `Đề xuất đổi tham số ${sd(x.s.so)} · ${x.s.ma_quy_tac} chờ bạn duyệt`, chiTiet: `${x.khach} · ${x.s.tong_cap > 0 ? `cấp ${x.s.cap_cho}/${x.s.tong_cap}` : `${TEN_PHONG_BAN[pb] ?? pb} chưa đồng ý`}`, href: '/tuan-thu/viec?tab=tham-so', uuTien: 1 });
    else if (x.guiLai) viec.push({ ma: 'doi_tham_so', tieuDe: `Đề xuất đổi tham số ${sd(x.s.so)} bị trả về`, chiTiet: x.lyDoTraVe ? `Lý do: ${x.lyDoTraVe}` : 'Sửa rồi gửi lại', href: '/tuan-thu/viec?tab=tham-so', uuTien: 1 });
  }

  viec.sort((a, b) => a.uuTien - b.uuTien);
  // Số trong ngoặc của tab = việc đang chờ chính bạn (quyết định hoặc sửa gửi lại)
  const dsChung = dxChung?.dong ?? [];
  const so: Record<string, number> = {
    '': viec.length,
    'de-xuat': dxQt.filter((d) => d.choToi || (d.laCuaToi && d.trangThai === 'tra_ve')).length,
    'quy-tac-chung': dsChung.filter((x) => x.choToi || (x.guiLai && x.d.nguoi_de_xuat_id === n.id)).length,
    agent: dxAgent.filter((d) => d.choToi || (d.laCuaToi && d.trangThai === 'tra_ve')).length,
    'tham-so': thamSo.filter((x) => x.choToi || x.guiLai).length,
  };
  const coDong: Record<string, boolean> = { '': true, 'de-xuat': true, 'quy-tac-chung': dsChung.length > 0, agent: dxAgent.length > 0, 'tham-so': thamSo.length > 0 };
  const tab = TAB.some((t) => t.key === searchParams.tab) ? (searchParams.tab as string) : '';
  const nhom = NHOM.some((g) => g.key === searchParams.nhom) || searchParams.nhom === 'khac' ? searchParams.nhom! : '';
  const dem = (k: string) => viec.filter((v) => nhomCua(v.ma) === k).length;
  const hien = nhom ? viec.filter((v) => nhomCua(v.ma) === nhom) : viec;
  const loc = [...NHOM, { key: 'khac', ten: 'Khác', ma: [] }].filter((g) => dem(g.key) > 0);
  const trong = (t: string) => <div className="card card-pad text-[var(--ink-2)]">{t}</div>;
  const phongs = dxChung?.phongs ?? [];
  const tenPhong = (k: string) => phongs.find((p) => p.key === k)?.ten ?? TEN_PHONG_BAN[k] ?? k;
  return (
    <>
      <PageHeader eyebrow="Tuân thủ bảng kê" title="Việc của tôi" description={`Nơi nhận thông tin và phê duyệt của ${pb ? TEN_PHONG_BAN[pb] ?? pb : 'bạn'}. Duyệt ngay tại đây hoặc bấm Mở để đi tới đúng chỗ.`} />
      <nav className="tabs mb-4">
        {TAB.filter((t) => coDong[t.key] || t.key === tab).map((t) => (
          <Link key={t.key} className="tab" data-active={tab === t.key} href={t.key ? `/tuan-thu/viec?tab=${t.key}` : '/tuan-thu/viec'}>{t.ten}{t.key === '' ? ` (${so['']})` : so[t.key] ? ` (${so[t.key]})` : ''}</Link>
        ))}
      </nav>
      {tab === 'de-xuat' ? <DeXuatBang ds={dxQt} />
        : tab === 'quy-tac-chung' ? (dxChung === null ? trong('Cần chạy SQL 88 (88_tuan_thu_quy_tac_chung.sql) trên Supabase để dùng quy tắc chung.')
          : dsChung.length ? <div className="card overflow-x-auto"><BangDeXuatChung ds={dsChung} tenPhong={tenPhong} chung={dxChung.chung} /></div>
          : trong('Không có đề xuất quy tắc chung nào chờ bạn hoặc do bạn gửi đang chờ.'))
        : tab === 'agent' ? (dxAgent.length ? <div className="card card-pad"><DsDeXuatAgent ds={dxAgent} /></div> : trong('Không có đề xuất sửa agent chung nào liên quan tới bạn.'))
        : tab === 'tham-so' ? (thamSo.length ? <div className="card overflow-x-auto"><BangDoiThamSo ds={thamSo} /></div> : trong('Không có đề xuất đổi tham số nào chờ bạn hoặc do bạn gửi đang chờ.'))
        : <>
        {loc.length > 1 && (
          <div className="flex gap-1 flex-wrap mb-3">
            <Link className={`btn btn-sm ${nhom ? '' : 'btn-primary'}`} href="/tuan-thu/viec">Tất cả ({viec.length})</Link>
            {loc.map((g) => <Link key={g.key} className={`btn btn-sm ${nhom === g.key ? 'btn-primary' : ''}`} href={`/tuan-thu/viec?nhom=${g.key}`}>{g.ten} ({dem(g.key)})</Link>)}
          </div>
        )}
        {hien.length === 0 ? trong(`Không có việc đang chờ bạn${nhom ? ' trong nhóm này' : ''}.`) : (
          <div className="card overflow-hidden">
            <table className="tbl">
              <thead><tr><th>Việc</th><th>Chi tiết</th><th></th></tr></thead>
              <tbody>{hien.map((v, i) => (
                <tr key={i}>
                  <td className="font-semibold">{v.tieuDe}</td>
                  <td className="text-[12px]">{v.chiTiet}</td>
                  <td><Link className="btn btn-sm btn-primary" href={v.href}>{v.href.startsWith('/tuan-thu/viec') ? 'Duyệt' : 'Mở'}</Link></td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </>}
    </>
  );
}
