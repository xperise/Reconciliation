import Link from 'next/link';
import type { PhongBan } from '@/lib/tuan-thu/types';
import { DuyetSuaDoi, GuiLaiSuaDoi } from './client';
import type { DongThamSo } from './du-lieu';

/** Bảng đề xuất đổi tham số ở Việc của tôi: quyết định / gửi lại ngay tại chỗ, mở hợp đồng để xem tác động từng phòng. */
export function BangDoiThamSo({ ds }: { ds: DongThamSo[] }) {
  return (
    <table className="tbl"><thead><tr><th>Đề xuất</th><th>Đang áp dụng</th><th>Đề xuất đổi thành</th><th>Trạng thái</th><th style={{ minWidth: 240 }}></th></tr></thead>
      <tbody>{ds.map(({ s, khach, choToi, capTruoc, guiLai, pb, laCuaToi, lyDoTraVe }) => (
        <tr key={s.id}>
          <td className="text-[12px]"><b className="mono">SĐ-{String(s.so).padStart(2, '0')} · {s.ma_quy_tac}</b>
            <div>{khach} · hiệu lực từ {s.hieu_luc_tu}</div>
            <Link className="text-[11.5px] underline" href={`/tuan-thu/quy-tac/${s.hop_dong_id}?ma=${s.ma_quy_tac}#sua-doi`}>Mở hợp đồng (tác động từng phòng)</Link></td>
          <td className="text-[12px]">{s.noi_dung_goc}</td>
          <td className="text-[12px]">{s.noi_dung_moi}{s.gia_tri_moi ? ` — ${s.gia_tri_moi}` : ''}
            {s.ly_do && <div className="text-[11px] text-[var(--ink-3)]">Lý do: {s.ly_do}</div>}</td>
          <td className="text-[11.5px]">
            {s.trang_thai === 'tra_ve' ? <span className="pill pill-high">Bị trả về</span> : <span className="pill pill-watch">{s.tong_cap > 0 ? `Cấp ${s.cap_cho}/${s.tong_cap}` : 'Chờ các phòng'}</span>}
            {laCuaToi && s.trang_thai === 'cho_duyet' && <div>Đề xuất của bạn</div>}
            {lyDoTraVe && (s.trang_thai === 'tra_ve' || (s.vong ?? 1) > 1) && <div>↩ {lyDoTraVe}</div>}</td>
          <td>{choToi ? <DuyetSuaDoi id={s.id} pb={(pb ?? 'ke_toan') as PhongBan} capTruoc={capTruoc} />
            : guiLai ? <GuiLaiSuaDoi id={s.id} noiDung={s.noi_dung_moi} giaTri={s.gia_tri_moi ?? ''} /> : null}</td>
        </tr>))}</tbody></table>
  );
}
