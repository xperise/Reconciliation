'use client';
import { useMemo, useState } from 'react';
import { hienGiaTri, TEN_LOAI_LICH_SU, type MucLichSu } from '@/lib/tuan-thu/lich-su';

const fmt = (s: string) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? s : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }); };

/** Danh sách lịch sử có lọc theo loại và tìm theo chữ; mỗi dòng mở ra bảng trước / sau. */
export function LocLichSu({ ds }: { ds: MucLichSu[] }) {
  const [loai, setLoai] = useState<string>('');
  const [tim, setTim] = useState('');
  const [soDong, setSoDong] = useState(50);
  const coLoai = useMemo(() => Array.from(new Set(ds.map((d) => d.loai))), [ds]);
  const loc = useMemo(() => {
    const t = tim.trim().toLowerCase();
    return ds.filter((d) => (!loai || d.loai === loai) && (!t || `${d.tieuDe} ${d.nguoi ?? ''} ${d.ghiChu ?? ''} ${d.khac.map((k) => `${k.duong_dan} ${hienGiaTri(k.cu)} ${hienGiaTri(k.moi)}`).join(' ')}`.toLowerCase().includes(t)));
  }, [ds, loai, tim]);
  if (!ds.length) return <p className="empty">Chưa có thay đổi nào được ghi lại.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2 items-center text-[12.5px]">
        <select className="field" value={loai} onChange={(e) => setLoai(e.target.value)}>
          <option value="">Tất cả loại ({ds.length})</option>
          {coLoai.map((l) => <option key={l} value={l}>{TEN_LOAI_LICH_SU[l]} ({ds.filter((d) => d.loai === l).length})</option>)}
        </select>
        <input className="field" placeholder="Tìm theo người, trường, giá trị…" value={tim} onChange={(e) => setTim(e.target.value)} />
        <span className="text-[var(--ink-3)]">{loc.length} dòng</span>
      </div>
      <table className="tbl text-[12.5px]">
        <thead><tr><th style={{ width: 130 }}>Thời điểm</th><th style={{ width: 150 }}>Loại</th><th>Thay đổi</th><th style={{ width: 180 }}>Người</th></tr></thead>
        <tbody>{loc.slice(0, soDong).map((d, i) => (
          <tr key={i} className="align-top">
            <td className="mono text-[11.5px]">{fmt(d.luc)}</td>
            <td><span className="pill pill-neutral">{TEN_LOAI_LICH_SU[d.loai]}</span></td>
            <td>
              {d.khac.length ? (
                <details>
                  <summary className="cursor-pointer">{d.tieuDe} <span className="text-[var(--ink-3)]">· {d.khac.length} trường</span></summary>
                  <table className="tbl text-[12px] mt-2">
                    <thead><tr><th>Trường</th><th>Trước</th><th>Sau</th></tr></thead>
                    <tbody>{d.khac.map((k, j) => (
                      <tr key={j}><td className="mono text-[11.5px]">{k.duong_dan || '—'}</td><td className="text-[var(--ink-2)] break-all">{hienGiaTri(k.cu)}</td><td className="break-all font-semibold">{hienGiaTri(k.moi)}</td></tr>
                    ))}</tbody>
                  </table>
                </details>
              ) : d.tieuDe}
              {d.ghiChu && <div className="text-[11.5px] text-[var(--ink-3)] mt-1">{d.ghiChu}</div>}
            </td>
            <td className="text-[12px]">{d.nguoi ?? '—'}</td>
          </tr>
        ))}</tbody>
      </table>
      {loc.length > soDong && <div><button className="btn btn-sm" onClick={() => setSoDong(soDong + 100)}>Xem thêm ({loc.length - soDong} dòng)</button></div>}
    </div>
  );
}
