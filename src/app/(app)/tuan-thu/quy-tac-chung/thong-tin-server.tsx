import { supabaseAdmin } from '@/lib/supabase/admin';
import { doiChieu, giaTriPhoBien, hienGiaTri, TRUONG_CHUNG_MAC_DINH, type LuaChon } from '@/lib/tuan-thu/thong-tin-chung';
import { ChonDoiChieu, ThongTinChungForm } from './thong-tin-client';

const TEN_CHON: Record<string, string> = { chung: 'Dùng giá trị chung', rieng: 'Giữ giá trị hợp đồng (riêng)', khac: 'Giá trị khác (riêng)' };

/** Tham số mới nhất của mọi hợp đồng trong tổ chức. */
async function thamSoMoiNhat(org: string): Promise<unknown[]> {
  const { data } = await supabaseAdmin().from('tt_bo_quy_tac').select('hop_dong_id, phien_ban, tham_so').eq('org_id', org);
  const m = new Map<string, any>();
  for (const b of (data ?? []) as any[]) if (!m.has(b.hop_dong_id) || m.get(b.hop_dong_id).phien_ban < b.phien_ban) m.set(b.hop_dong_id, b);
  return Array.from(m.values()).map((b) => b.tham_so);
}

/** Mục Thông tin chung ở trang Quy tắc chung: admin đặt giá trị dùng chung; gợi ý giá trị phổ biến nhất trong các hợp đồng. */
export async function KhoiThongTinChung({ org, laAdmin }: { org: string; laAdmin: boolean }) {
  const { data, error } = await supabaseAdmin().from('tt_thong_tin_chung').select('*').eq('org_id', org).order('duong_dan');
  if (error) return <div className="callout callout-high text-[12.5px]">Cần chạy SQL 94 (94_tuan_thu_thong_tin_chung.sql) để dùng Thông tin chung.</div>;
  const ds = ((data ?? []) as any[]).length ? (data as any[]).map((x) => ({ duong_dan: x.duong_dan, ten: x.ten, gia_tri: x.gia_tri == null ? '' : String(x.gia_tri) }))
    : TRUONG_CHUNG_MAC_DINH.map((t) => ({ ...t, gia_tri: '' }));
  const ts = await thamSoMoiNhat(org);
  const rows = ds.map((d) => { const g = giaTriPhoBien(ts, d.duong_dan); return { ...d, goiY: g ? String(hienGiaTri(g.gia_tri)) : undefined, goiYSo: g?.so }; });
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] text-[var(--ink-3)]">Giá trị dùng chung cho mọi hợp đồng (thông tin công ty mình và tham số dùng chung). Khi review hợp đồng, trường nào khác giá trị chung sẽ được cảnh báo ở trang hợp đồng để chọn dùng chung, giữ riêng hoặc nhập giá trị khác. Không chặn kích hoạt.{!(data ?? []).length && ' Chưa lưu: đang hiện các trường mặc định.'}</p>
      <ThongTinChungForm ds={rows} sua={laAdmin} />
    </div>
  );
}

/** Đếm trường chưa xử lý xung đột của một hợp đồng (0 nếu chưa chạy SQL 94 hoặc chưa có thông tin chung). */
export async function demChuaXuLy(org: string, hopDongId: string, thamSo: unknown): Promise<number> {
  const sb = supabaseAdmin();
  const [{ data: tt, error }, { data: dc }] = await Promise.all([
    sb.from('tt_thong_tin_chung').select('*').eq('org_id', org),
    sb.from('tt_doi_chieu_chung').select('*').eq('org_id', org).eq('hop_dong_id', hopDongId),
  ]);
  if (error) return 0;
  const chon = Object.fromEntries(((dc ?? []) as any[]).map((x) => [x.duong_dan, x as LuaChon]));
  return doiChieu(thamSo, (tt ?? []) as any[], chon).filter((d) => d.chuaXuLy).length;
}

/** Bảng đối chiếu thông tin chung trên trang hợp đồng (đặc tả A.7). */
export async function KhoiDoiChieuChung({ org, hd, thamSo }: { org: string; hd: { id: string; trang_thai?: string | null }; thamSo: unknown }) {
  const sb = supabaseAdmin();
  const [{ data: tt, error }, { data: dc }] = await Promise.all([
    sb.from('tt_thong_tin_chung').select('*').eq('org_id', org).order('duong_dan'),
    sb.from('tt_doi_chieu_chung').select('*').eq('org_id', org).eq('hop_dong_id', hd.id),
  ]);
  if (error || !(tt ?? []).some((x: any) => x.gia_tri != null && x.gia_tri !== '')) return null;
  const chon = Object.fromEntries(((dc ?? []) as any[]).map((x) => [x.duong_dan, x as LuaChon]));
  const dong = doiChieu(thamSo, (tt ?? []) as any[], chon);
  const khac = dong.filter((d) => d.khac || d.chon);
  const chua = dong.filter((d) => d.chuaXuLy).length;
  const banNhap = hd.trang_thai !== 'hieu_luc' && hd.trang_thai !== 'het_hieu_luc';
  return (
    <div className={`callout ${chua ? 'callout-high' : 'callout-accent'} text-[12.5px]`}>
      <b>Đối chiếu thông tin chung:</b> {!khac.length ? `khớp cả ${dong.length} trường — kế thừa toàn bộ.` : chua ? `${chua} trường khác giá trị chung, chưa xử lý xung đột (đang giữ giá trị hợp đồng). Không chặn kích hoạt.` : 'các trường khác đã được chọn.'}
      {!!khac.length && (
        <div className="overflow-auto mt-2">
          <table className="tbl"><thead><tr><th>Trường</th><th>Giá trị chung</th><th>Giá trị hợp đồng này</th><th>Lựa chọn</th></tr></thead>
            <tbody>{khac.map((d) => (
              <tr key={d.duong_dan}>
                <td>{d.ten}<div className="mono text-[11px] text-[var(--ink-3)]">{d.duong_dan}</div></td>
                <td>{hienGiaTri(d.chung)}</td>
                <td>{hienGiaTri(d.hopDong)}</td>
                <td>
                  {d.chon && <div className="text-[11.5px] mb-1">{TEN_CHON[d.chon.chon]} · {d.chon.nguoi_email}{d.chon.luc ? ` · ${new Date(d.chon.luc).toLocaleString('vi-VN')}` : ''}</div>}
                  {d.chuaXuLy && <span className="pill pill-high mb-1">Chưa xử lý xung đột</span>}
                  {d.khac && <ChonDoiChieu hopDongId={hd.id} duongDan={d.duong_dan} banNhap={banNhap} />}
                </td>
              </tr>))}
            </tbody></table>
          {!banNhap && <p className="text-[11.5px] mt-1">Hợp đồng đã kích hoạt: đổi sang giá trị chung qua đề xuất sửa đổi; ở đây chỉ ghi nhận giữ riêng.</p>}
        </div>
      )}
    </div>
  );
}
