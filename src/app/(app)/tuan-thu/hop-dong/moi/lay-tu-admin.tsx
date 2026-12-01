'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { taoHopDongTuAdmin } from '../../actions';

/** Lấy hợp đồng trực tiếp từ admin bằng corporate_id: không tải file tay, AI đọc sau khi tạo. */
export function LayTuAdmin() {
  const router = useRouter();
  const [corp, setCorp] = useState('');
  const [ma, setMa] = useState('');
  const [dang, setDang] = useState(false);
  const [msg, setMsg] = useState('');
  return (
    <div className="callout callout-accent flex flex-col gap-2 text-[12px]">
      <b>Lấy hợp đồng từ admin</b>
      <div className="grid gap-2 md:grid-cols-[1fr_160px_auto] items-end">
        <label className="flex flex-col gap-1">corporate_id trên admin
          <input className="field mono" value={corp} onChange={(e) => setCorp(e.target.value)} placeholder="ví dụ 2SpgEZZsFk05JxfDCu4LssPi3bl" /></label>
        <label className="flex flex-col gap-1">Mã khách
          <input className="field mono" value={ma} onChange={(e) => setMa(e.target.value)} placeholder="ví dụ NAB" /></label>
        <button className="btn btn-primary" disabled={dang || !corp || !ma} onClick={async () => {
          setDang(true); setMsg('');
          const r = await taoHopDongTuAdmin(corp, ma);
          setDang(false);
          if (r.ok && r.id) router.push(`/tuan-thu/quy-tac/${r.id}`); else setMsg(r.ok ? 'Đã tạo.' : r.loi);
        }}>{dang ? 'Đang lấy…' : 'Lấy từ admin'}</button>
      </div>
      {msg && <div className="text-[var(--red)]">{msg}</div>}
    </div>
  );
}
