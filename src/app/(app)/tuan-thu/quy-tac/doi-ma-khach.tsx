'use client';
import { useState } from 'react';
import { doiMaKhach } from '../actions';

/** Đổi mã khách (admin). Mã cũ được giữ trong lịch sử. */
export function DoiMaKhach({ hopDongId, maHienTai, maCu }: { hopDongId: string; maHienTai: string; maCu: string[] }) {
  const [ma, setMa] = useState(maHienTai);
  const [msg, setMsg] = useState('');
  return (
    <div className="flex flex-col gap-2 text-[12.5px]">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">Mã khách
          <input className="field mono" value={ma} onChange={(e) => setMa(e.target.value.toUpperCase())} /></label>
        <button className="btn btn-sm btn-primary" disabled={ma === maHienTai} onClick={async () => {
          const r = await doiMaKhach(hopDongId, ma);
          if (r.ok) location.reload(); else setMsg(r.loi);
        }}>Lưu mã khách</button>
      </div>
      {maCu.length > 0 && <div className="text-[var(--ink-3)]">Mã đã dùng trước đó: {maCu.join(', ')}</div>}
      {msg && <div className="text-[var(--red)]">{msg}</div>}
    </div>
  );
}
