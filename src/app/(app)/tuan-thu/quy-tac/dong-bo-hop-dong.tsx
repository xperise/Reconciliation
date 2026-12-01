'use client';
import { useState } from 'react';

/** Đồng bộ hợp đồng: lấy công ty đã duyệt có file hợp đồng trên admin mà hệ thống chưa có. Không theo tháng. */
export function DongBoHopDong() {
  const [dang, setDang] = useState(false);
  const [kq, setKq] = useState('');
  async function chay() {
    setDang(true); setKq('');
    try {
      const r = await fetch('/api/tuan-thu/dong-bo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ loai: 'hop_dong' }) });
      const j: any = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) setKq(j?.loi ?? `Lỗi HTTP ${r.status}`);
      else setKq(`Tìm thấy ${j.tim_thay} công ty chưa có trong hệ thống; đã tạo ${j.tao_moi} hợp đồng nháp; bỏ qua ${j.bo_qua_khong_co_file} công ty chưa có hợp đồng hoặc file.${j.tao_moi >= 30 ? ' Có thể còn công ty chưa lấy: bấm lại.' : ''}${j.loi?.length ? ' Lỗi: ' + j.loi.join(' | ') : ''}`);
    } catch (e) { setKq(e instanceof Error ? e.message : String(e)); }
    finally { setDang(false); }
  }
  return (
    <div className="card card-pad mb-4">
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-sm btn-primary" disabled={dang} onClick={chay}>{dang ? 'Đang đồng bộ…' : 'Đồng bộ hợp đồng từ admin'}</button>
        <span className="text-[11.5px] text-[var(--ink-3)]">Lấy công ty đã duyệt có hợp đồng và file PDF trên admin mà hệ thống chưa có.</span>
      </div>
      {kq && <div className="text-[12.5px] mt-3">{kq}</div>}
    </div>
  );
}
