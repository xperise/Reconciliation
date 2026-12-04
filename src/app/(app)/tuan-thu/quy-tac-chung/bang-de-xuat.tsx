import { TEN_LOAI_CHUNG, type LoaiThayDoiChung } from '@/lib/tuan-thu/quy-tac-chung';
import { DuyetChung, GuiLaiChung } from './client';
import type { DongChung } from './du-lieu';

const TT_DX: Record<string, [string, string]> = { cho: ['Chờ duyệt', 'pill-watch'], da_duyet: ['Đã có hiệu lực', 'pill-stable'], tu_choi: ['Không đồng ý', 'pill-critical'], tra_ve: ['Trả về người đề xuất', 'pill-high'] };

/** Bảng đề xuất quy tắc chung kèm nút quyết định / gửi lại — dùng ở trang Quy tắc chung và Việc của tôi. */
export function BangDeXuat({ ds, tenPhong, chung }: { ds: DongChung[]; tenPhong: (k: string) => string; chung: any[] }) {
  return (
    <table className="tbl"><thead><tr><th>Loại</th><th>Mã</th><th>Nội dung đề xuất</th><th>Bản chung hiện tại</th><th>Người đề xuất</th><th>Trạng thái</th><th style={{ minWidth: 220 }}></th></tr></thead>
      <tbody>{ds.map(({ d, choToi, capTruoc, guiLai }) => {
        const c = chung.find((x) => x.ma === d.ma);
        const quyet = ((d.tt_de_xuat_quy_tac_chung_duyet ?? []) as any[]);
        return (
          <tr key={d.id}>
            <td className="text-[12px]">{TEN_LOAI_CHUNG[d.loai as LoaiThayDoiChung]}{(d.khach_co ?? []).length ? <div className="text-[11px]">nâng từ {(d.khach_co as string[]).length} khách</div> : null}</td>
            <td className="mono">{d.ma}<div className="text-[11px]">{tenPhong(d.phong_ban)}</div></td>
            <td className="text-[12px]">{d.loai === 'bo' ? <i>Bỏ khỏi bộ chung</i> : <>{d.noi_dung}{d.gia_tri && <div className="text-[11.5px]">Giá trị: {d.gia_tri}</div>}</>}{d.ly_do && <div className="text-[11px] text-[var(--ink-3)]">Lý do: {d.ly_do}</div>}</td>
            <td className="text-[12px]">{c ? <>v{c.phien_ban}: {c.noi_dung}{c.gia_tri ? ` · ${c.gia_tri}` : ''}</> : '—'}</td>
            <td className="text-[11.5px]">{d.nguoi_de_xuat}<div>{new Date(d.created_at).toLocaleString('vi-VN')}</div></td>
            <td><span className={`pill ${TT_DX[d.trang_thai]?.[1]}`}>{TT_DX[d.trang_thai]?.[0]}</span>
              {d.trang_thai === 'cho' && <div className="text-[11px]">{d.tong_cap ? `Cấp ${d.cap_cho}/${d.tong_cap}` : 'Chờ admin'}</div>}
              {quyet.map((x) => <div key={x.id} className="text-[11px]">{x.quyet_dinh === 'dong_y' ? '✓' : x.quyet_dinh === 'tra_ve' ? '↩' : '✗'} {x.nguoi_email} (cấp {x.cap}{x.vong && x.vong > 1 ? `, vòng ${x.vong}` : ''}){x.quyet_dinh === 'tra_ve' ? (x.tra_ve_den === 'cap_truoc' ? ' trả về cấp trước' : ' trả về người đề xuất') : ''}{x.y_kien ? `: ${x.y_kien}` : ''}</div>)}
              {d.ly_do_quyet && <div className="text-[11px]">{d.ly_do_quyet}</div>}</td>
            <td>{choToi ? <DuyetChung id={d.id} capTruoc={capTruoc} /> : guiLai ? <GuiLaiChung id={d.id} bo={d.loai === 'bo'} mau={d} /> : null}</td>
          </tr>);
      })}</tbody></table>
  );
}
