import { LocNhanh } from './loc-nhanh';
import { DongBoHopDong } from './dong-bo-hop-dong';
import { xoaHopDong } from '../actions';
import { XoaNut } from '../xoa-nut';
import { NgungKyNut } from './ngung-ky-nut';
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/PageHeader';
import { nguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';

export const dynamic = 'force-dynamic';
const TT_HD: Record<string, [string, string]> = { dang_doc: ['Agent đang đọc', 'pill-watch'], cho_chot: ['Chờ kích hoạt', 'pill-high'], hieu_luc: ['Đang hiệu lực', 'pill-stable'], het_hieu_luc: ['Hết hiệu lực', 'pill-neutral'], loi: ['Lỗi đọc', 'pill-critical'] };

/** Danh sách khách hàng / hợp đồng — bấm vào để xem chi tiết. */
export default async function Page() {
  const n = (await nguoiTT())!;
  const sb = supabaseAdmin();
  const [{ data: hds }, { data: bo }, { data: sd }] = await Promise.all([
    sb.from('tt_hop_dong').select('id, ma_khach, ten_khach, so_hop_dong, ngay_ky, trang_thai, hieu_luc_tu, billing_groups(ten_nhom)').eq('org_id', await toChucHienTai()).order('ma_khach').order('created_at', { ascending: false }),
    sb.from('tt_bo_quy_tac').select('hop_dong_id, phien_ban').eq('org_id', await toChucHienTai()),
    sb.from('tt_sua_doi').select('hop_dong_id, trang_thai').eq('org_id', await toChucHienTai()).eq('trang_thai', 'cho_duyet'),
  ]);
  const tatCa = (hds ?? []) as any[];
  // Tìm kiếm và lọc: theo mã khách, tên khách, số hợp đồng, tên nhóm; lọc theo trạng thái
  const ds = tatCa;
  const ver = (id: string) => Math.max(0, ...((bo ?? []) as any[]).filter((b) => b.hop_dong_id === id).map((b) => b.phien_ban));
  const cho = (id: string) => ((sd ?? []) as any[]).filter((x) => x.hop_dong_id === id).length;
  const khach = [...new Set(ds.map((h) => h.ma_khach))];
  return (
    <>
      <DongBoHopDong />
      <PageHeader eyebrow="Tuân thủ bảng kê" title="Khách hàng & Hợp đồng"
        description="Danh sách khách hàng và hợp đồng. Mỗi khách một corporate_id và một bộ tham số máy; pháp nhân được quản lý trong chi tiết khách."
        action={<div className="flex gap-2"><Link href="/tuan-thu/thong-tin-hang-loat" className="btn btn-sm">Thông tin & SLA hàng loạt</Link><Link href="/tuan-thu/doi-chieu" className="btn btn-sm">Đối chiếu Master Data</Link><Link href="/tuan-thu/hop-dong/moi" className="btn btn-primary btn-sm">+ Thêm hợp đồng / khách mới</Link></div>} />
      <LocNhanh tongSo={tatCa.length} />
      <div className="card overflow-hidden">
        <table className="tbl">
          <thead><tr><th>Khách</th><th>Số hợp đồng</th><th>Trạng thái</th><th>Tham số</th><th>Sửa đổi chờ</th><th></th></tr></thead>
          <tbody>
            {ds.length === 0 && <tr><td colSpan={6} className="empty">Chưa có hợp đồng nào.</td></tr>}
            {khach.map((ma) => ds.filter((h) => h.ma_khach === ma).map((h, i) => {
              const tt = TT_HD[h.trang_thai ?? 'hieu_luc'] ?? TT_HD.hieu_luc;
              return (
                <tr key={h.id} data-hd-dong data-tt={h.trang_thai ?? 'hieu_luc'} data-tim={[h.ma_khach, h.ten_khach, h.so_hop_dong, h.billing_groups?.ten_nhom].filter(Boolean).join(' ')}>
                  <td>{i === 0 ? <><b className="mono">{h.ma_khach}</b> <span className="text-[12px]">{h.ten_khach}</span>{h.billing_groups?.ten_nhom ? <div className="text-[11px] text-[var(--ink-3)]">{h.billing_groups.ten_nhom}</div> : null}</> : null}</td>
                  <td className="text-[12px]"><Link href={`/tuan-thu/quy-tac/${h.id}`} className="underline">{h.so_hop_dong}</Link>{h.ngay_ky ? <div className="text-[11px] text-[var(--ink-3)]">ký {new Date(h.ngay_ky).toLocaleDateString('vi-VN')}</div> : null}</td>
                  <td><span className={`pill ${tt[1]}`}>{tt[0]}</span></td>
                  <td className="text-[12px]">v{ver(h.id) || '—'}{h.trang_thai === 'cho_chot' ? ' (nháp)' : ''}</td>
                  <td>{cho(h.id) ? <Link href={`/tuan-thu/quy-tac/${h.id}#sua-doi`} className="pill pill-watch">{cho(h.id)}</Link> : '—'}</td>
                  <td className="text-right"><Link href={`/tuan-thu/quy-tac/${h.id}`} className="btn btn-sm">Xem chi tiết</Link>{n.laAdmin && h.trang_thai !== 'het_hieu_luc' && <span className="ml-2"><NgungKyNut id={h.id} maKhach={h.ma_khach} /></span>}{n.laAdmin && <span className="ml-2"><XoaNut id={h.id} xoa={xoaHopDong} xacNhan={`Xoá hợp đồng ${h.so_hop_dong}? Quy tắc, sửa đổi và lần chạy của hợp đồng này sẽ bị xoá.`} /></span>}</td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>
    </>
  );
}
