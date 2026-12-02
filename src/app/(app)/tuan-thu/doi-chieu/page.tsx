import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { PageHeader } from '@/components/PageHeader';

export const dynamic = 'force-dynamic';

/** Chuẩn hoá để so sánh: bỏ dấu, chữ hoa, chỉ giữ chữ và số. */
const chuan = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Báo cáo đối chiếu CHỈ ĐỌC: khách trên Master Data với khách trên Tuân thủ.
 * Không ghi gì vào dữ liệu. Dùng để duyệt trước khi đổi mã khách hàng loạt.
 */
export default async function Page() {
  const n = await nguoiTT();
  if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return <p className="p-6 text-[var(--ink-2)]">Chỉ admin xem báo cáo đối chiếu.</p>;
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const [{ data: nhom }, { data: hd }] = await Promise.all([
    sb.from('billing_groups').select('id, ma_he_thong, ten_nhom, ngung_hop_tac'),
    sb.from('tt_hop_dong').select('id, ma_khach, ten_khach, ten_cong_ty_raw, corporate_id, trang_thai').eq('org_id', org),
  ]);
  const mdGroups = (nhom ?? []) as any[];
  const tt = (hd ?? []) as any[];

  const theoMa = new Map<string, any>(); tt.forEach((h) => theoMa.set(chuan(h.ma_khach), h));
  const theoTen = new Map<string, any[]>();
  tt.forEach((h) => [h.ten_khach, h.ten_cong_ty_raw].map(chuan).filter(Boolean).forEach((k) => theoTen.set(k, [...(theoTen.get(k) ?? []), h])));
  const daDung = new Set<string>();

  const khopMa: any[] = [], khopTen: any[] = [], mdRieng: any[] = [];
  for (const g of mdGroups) {
    const h = theoMa.get(chuan(g.ma_he_thong));
    if (h) { khopMa.push({ md: g, tt: h }); daDung.add(h.id); continue; }
    const cand = (theoTen.get(chuan(g.ten_nhom)) ?? []).filter((x) => !daDung.has(x.id));
    if (cand.length) { khopTen.push({ md: g, tt: cand[0], nhieu: cand.length > 1 }); daDung.add(cand[0].id); }
    else mdRieng.push(g);
  }
  const ttRieng = tt.filter((h) => !daDung.has(h.id));

  const Bang = ({ tieu, ds, cot }: { tieu: string; ds: any[]; cot: (x: any) => React.ReactNode[] }) => (
    <section className="card card-pad mb-4">
      <h2 className="card-title mb-2">{tieu} <span className="text-[var(--ink-3)] text-[12px]">({ds.length})</span></h2>
      {ds.length === 0 ? <div className="text-[var(--ink-3)] text-[12.5px]">Không có.</div> : (
        <table className="tbl text-[12.5px]"><tbody>{ds.map((x, i) => <tr key={i}>{cot(x).map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
      )}
    </section>
  );

  return (
    <>
      <PageHeader eyebrow="Khách hàng & Hợp đồng" title="Đối chiếu khách Master Data với Tuân thủ"
        description="Chỉ đọc, không thay đổi dữ liệu. Duyệt danh sách này trước khi đổi mã khách hàng loạt." />
      <Bang tieu="1. Khớp theo mã (không cần đổi)" ds={khopMa}
        cot={(x) => [<b key="a" className="mono">{x.md.ma_he_thong}</b>, x.md.ten_nhom, <span key="b" className="mono">{x.tt.ma_khach}</span>, x.tt.trang_thai ?? '—']} />
      <Bang tieu="2. Khớp theo tên — đề xuất đổi mã Tuân thủ về mã Master Data" ds={khopTen}
        cot={(x) => [<b key="a" className="mono">{x.md.ma_he_thong}</b>, x.md.ten_nhom, <span key="b" className="mono">{x.tt.ma_khach}</span>, x.tt.trang_thai ?? '—', x.nhieu ? <span key="c" className="text-[var(--red)]">Có nhiều khách trùng tên, cần kiểm tra</span> : '']} />
      <Bang tieu="3. Chỉ có trên Master Data (chưa có bên Tuân thủ)" ds={mdRieng}
        cot={(x) => [<b key="a" className="mono">{x.ma_he_thong}</b>, x.ten_nhom, x.ngung_hop_tac ? 'Đã ngưng' : '']} />
      <Bang tieu="4. Chỉ có trên Tuân thủ (chưa có bên Master Data)" ds={ttRieng}
        cot={(x) => [<b key="a" className="mono">{x.ma_khach}</b>, x.ten_khach ?? x.ten_cong_ty_raw ?? '', x.trang_thai ?? '—', x.corporate_id ? 'có corporate_id' : 'chưa có corporate_id']} />
    </>
  );
}
