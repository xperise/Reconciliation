'use client';
import { useState } from 'react';
import { themPhapNhan, xoaPhapNhan } from '../actions';

export type PhapNhan = { id: number; ten: string; mst: string | null; dia_chi: string | null; ghi_chu: string | null };

/** Pháp nhân của khách: danh sách thông tin để quản lý. Một khách một corporate_id và một bộ quy tắc. */
export function PhapNhanPanel({ hopDongId, dsPhapNhan, duocSua }: { hopDongId: string; dsPhapNhan: PhapNhan[]; duocSua: boolean }) {
  const [ten, setTen] = useState(''), [mst, setMst] = useState(''), [dc, setDc] = useState(''), [gc, setGc] = useState('');
  const [loi, setLoi] = useState('');
  return (
    <div className="flex flex-col gap-2 text-[12.5px]">
      <div className="text-[11.5px] text-[var(--ink-3)]">Pháp nhân chỉ để quản lý thông tin. Mọi pháp nhân của khách dùng chung một hợp đồng, một corporate_id và một bộ quy tắc.</div>
      {dsPhapNhan.length === 0 ? <div className="text-[var(--ink-3)]">Chưa có pháp nhân nào.</div> : (
        <table className="tbl"><thead><tr><th>Tên pháp nhân</th><th>MST</th><th>Địa chỉ</th><th>Ghi chú</th><th></th></tr></thead>
          <tbody>{dsPhapNhan.map((p) => (
            <tr key={p.id}><td>{p.ten}</td><td className="mono">{p.mst ?? '—'}</td><td>{p.dia_chi ?? '—'}</td><td>{p.ghi_chu ?? '—'}</td>
              <td>{duocSua && <button className="btn btn-sm" onClick={async () => { if (!confirm(`Xoá ${p.ten}?`)) return; const r = await xoaPhapNhan(p.id); if (r.ok) location.reload(); else setLoi(r.loi); }}>Xoá</button>}</td></tr>
          ))}</tbody></table>
      )}
      {duocSua && (
        <div className="grid gap-2 md:grid-cols-4">
          <input className="field" placeholder="Tên pháp nhân" value={ten} onChange={(e) => setTen(e.target.value)} />
          <input className="field mono" placeholder="MST" value={mst} onChange={(e) => setMst(e.target.value)} />
          <input className="field" placeholder="Địa chỉ" value={dc} onChange={(e) => setDc(e.target.value)} />
          <input className="field" placeholder="Ghi chú" value={gc} onChange={(e) => setGc(e.target.value)} />
          <div className="md:col-span-4"><button className="btn btn-sm btn-primary" onClick={async () => { const r = await themPhapNhan(hopDongId, ten, mst, dc, gc); if (r.ok) location.reload(); else setLoi(r.loi); }}>Thêm pháp nhân</button></div>
        </div>
      )}
      {loi && <div className="text-[var(--red)]">{loi}</div>}
    </div>
  );
}
