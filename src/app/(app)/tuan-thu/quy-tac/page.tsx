import { DongBoHopDong } from './dong-bo-hop-dong';
import { xoaHopDong } from '../actions';
import { XoaNut } from '../xoa-nut';
import { NgungKyNut } from './ngung-ky-nut';
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/PageHeader';
import { nguoiTT } from '@/lib/tuan-thu/db';
import { PhongBan, TEN_PHONG_BAN } from '@/lib/tuan-thu/types';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';

export const dynamic = 'force-dynamic';
const PB: PhongBan[] = ['ke_toan', 'demand', 'supply', 'ceo'];
const TT_HD: Record<string, [string, string]> = { dang_doc: ['Agent đang đọc', 'pill-watch'], cho_chot: ['Chờ chốt', 'pill-high'], hieu_luc: ['Đang hiệu lực', 'pill-stable'], het_hieu_luc: ['Hết hiệu lực', 'pill-neutral'], loi: ['Lỗi đọc', 'pill-critical'] };

/** Danh sách khách hàng / hợp đồng — bấm vào để xem chi tiết. */
export default async function Page({ searchParams }: { searchParams: { q?: string; tt?: string } }) {
  const n = (await nguoiTT())!;
  const sb = supabaseAdmin();
  const [{ data: hds }, { data: qt }, { data: bo }, { data: sd }] = await Promise.all([
    sb.from('tt_hop_dong').select('id, ma_khach, ten_khach, so_hop_dong, ngay_ky, trang_thai, hieu_luc_tu, billing_groups(ten_nhom)').eq('org_id', await toChucHienTai()).order('ma_khach').order('created_at', { ascending: false }),
    sb.from('tt_quy_tac').select('hop_dong_id, phong_ban, chot').eq('org_id', await toChucHienTai()),
    sb.from('tt_bo_quy_tac').select('hop_dong_id, phien_ban').eq('org_id', await toChucHienTai()),
    sb.from('tt_sua_doi').select('hop_dong_id, trang_thai').eq('org_id', await toChucHienTai()).eq('trang_thai', 'cho_duyet'),
  ]);
  const tatCa = (hds ?? []) as any[];
  // Tìm kiếm và lọc: theo mã khách, tên khách, số hợp đồng, tên nhóm; lọc theo trạng thái
  const q = (searchParams?.q ?? '').trim().toLowerCase();
  const tt = searchParams?.tt ?? '';
  const ds = tatCa.filter((h) => {
    if (tt && (h.trang_thai ?? 'hieu_luc') !== tt) return false;
    if (!q) return true;
    return [h.ma_khach, h.ten_khach, h.so_hop_dong, h.billing_groups?.ten_nhom].some((x) => String(x ?? '').toLowerCase().includes(q));
  });
  const dem = (id: string, pb: PhongBan) => { const x = ((qt ?? []) as any[]).filter((q) => q.hop_dong_id === id && q.phong_ban === pb); return { da: x.filter((q) => q.chot === 'dong_y').length, tong: x.length }; };
  const ver = (id: string) => Math.max(0, ...((bo ?? []) as any[]).filter((b) => b.hop_dong_id === id).map((b) => b.phien_ban));
  const cho = (id: string) => ((sd ?? []) as any[]).filter((x) => x.hop_dong_id === id).length;
  const khach = [...new Set(ds.map((h) => h.ma_khach))];
  return (
    <>
      <DongBoHopDong />
      <PageHeader eyebrow="Tuân thủ bảng kê" title="Khách hàng & Hợp đồng"
        description="Danh sách khách hàng và hợp đồng. Mỗi khách một corporate_id và một bộ quy tắc; pháp nhân được quản lý trong chi tiết khách."
        action={<div className="flex gap-2"><Link href="/tuan-thu/doi-chieu" className="btn btn-sm">Đối chiếu Master Data</Link><Link href="/tuan-thu/hop-dong/moi" className="btn btn-primary btn-sm">+ Thêm hợp đồng / khách mới</Link></div>} />
      <form method="get" className="card card-pad mb-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[12px] flex-1 min-w-[220px]">Tìm khách, hợp đồng, nhóm
          <input name="q" defaultValue={searchParams?.q ?? ''} className="field" placeholder="ví dụ VCB, 216.2.0.2026, Nhóm..." /></label>
        <label className="flex flex-col gap-1 text-[12px]">Trạng thái
          <select name="tt" defaultValue={tt} className="field">
            <option value="">Tất cả</option>
            <option value="hieu_luc">Đang hiệu lực</option>
            <option value="cho_chot">Chờ chốt</option>
            <option value="dang_doc">Agent đang đọc</option>
            <option value="loi">Lỗi đọc</option>
            <option value="het_hieu_luc">Đã ngưng ký</option>
          </select></label>
        <button className="btn btn-sm btn-primary" type="submit">Lọc</button>
        {(q || tt) && <Link href="/tuan-thu/quy-tac" className="btn btn-sm">Xoá lọc</Link>}
        <span className="text-[12px] text-[var(--ink-3)]">{ds.length} / {tatCa.length} hợp đồng</span>
      </form>
      <div className="card overflow-hidden">
        <table className="tbl">
          <thead><tr><th>Khách</th><th>Số hợp đồng</th><th>Trạng thái</th><th>Quy tắc</th>
            {PB.map((p) => <th key={p} className="text-right">{TEN_PHONG_BAN[p]} đã chốt</th>)}<th>Sửa đổi chờ</th><th></th></tr></thead>
          <tbody>
            {ds.length === 0 && <tr><td colSpan={10} className="empty">Chưa có hợp đồng nào.</td></tr>}
            {khach.map((ma) => ds.filter((h) => h.ma_khach === ma).map((h, i) => {
              const tt = TT_HD[h.trang_thai ?? 'hieu_luc'] ?? TT_HD.hieu_luc;
              const can = (pb: PhongBan) => (n.laAdmin || n.phong_ban === pb) && h.trang_thai === 'cho_chot' && dem(h.id, pb).da < dem(h.id, pb).tong;
              return (
                <tr key={h.id}>
                  <td>{i === 0 ? <><b className="mono">{h.ma_khach}</b> <span className="text-[12px]">{h.ten_khach}</span>{h.billing_groups?.ten_nhom ? <div className="text-[11px] text-[var(--ink-3)]">{h.billing_groups.ten_nhom}</div> : null}</> : null}</td>
                  <td className="text-[12px]"><Link href={`/tuan-thu/quy-tac/${h.id}`} className="underline">{h.so_hop_dong}</Link>{h.ngay_ky ? <div className="text-[11px] text-[var(--ink-3)]">ký {new Date(h.ngay_ky).toLocaleDateString('vi-VN')}</div> : null}</td>
                  <td><span className={`pill ${tt[1]}`}>{tt[0]}</span></td>
                  <td className="text-[12px]">v{ver(h.id) || '—'}{h.trang_thai === 'cho_chot' ? ' (nháp)' : ''}</td>
                  {PB.map((p) => { const d = dem(h.id, p); return <td key={p} className={`text-right text-[12px] ${can(p) ? 'font-semibold text-[var(--critical)]' : ''}`}>{d.tong ? `${d.da}/${d.tong}` : '—'}</td>; })}
                  <td>{cho(h.id) ? <Link href={`/tuan-thu/quy-tac/${h.id}#sua-doi`} className="pill pill-watch">{cho(h.id)}</Link> : '—'}</td>
                  <td className="text-right"><Link href={`/tuan-thu/quy-tac/${h.id}`} className="btn btn-sm">Xem chi tiết</Link>{n.laAdmin && h.trang_thai !== 'het_hieu_luc' && <span className="ml-2"><NgungKyNut id={h.id} maKhach={h.ma_khach} /></span>}{n.laAdmin && <span className="ml-2"><XoaNut id={h.id} xoa={xoaHopDong} xacNhan={`Xoá hợp đồng ${h.so_hop_dong}? Quy tắc, sửa đổi và lần chạy của hợp đồng này sẽ bị xoá.`} /></span>}</td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>
      <p className="text-[11.5px] text-[var(--ink-3)] mt-2">Số in đậm đỏ: phòng của bạn còn quy tắc chưa chốt ở hợp đồng chờ chốt.</p>
    </>
  );
}
