'use client';
import { useState } from 'react';

/** Đồng bộ bảng kê theo kỳ (tháng) từ Beautiful cho các khách đã liên kết corporate_id. */
export function DongBoBangKe({ thangMacDinh }: { thangMacDinh: string }) {
  const [ky, setKy] = useState(thangMacDinh);
  const [kt, setKt] = useState<string>('');
  async function kiemTra() {
    setKt('Đang kiểm tra…');
    try {
      const r = await fetch('/api/tuan-thu/kiem-tra-ket-noi');
      const j: any = await r.json().catch(() => null);
      if (!r.ok) { setKt(j?.loi ?? `Lỗi HTTP ${r.status}`); return; }
      setKt(j.kq.map((x: any) => `${x.ok ? '✓' : '✗'} ${x.ten}: ${x.chi_tiet}`).join('\n'));
    } catch (e) { setKt(e instanceof Error ? e.message : String(e)); }
  }
  const [dang, setDang] = useState(false);
  const [kq, setKq] = useState('');
  async function chay() {
    setDang(true); setKq('');
    try {
      const r = await fetch('/api/tuan-thu/dong-bo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ loai: 'bang_ke', ky }) });
      const j: any = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) setKq(j?.loi ?? `Lỗi HTTP ${r.status}`);
      else {
        const ds = (j.khach ?? []) as any[];
        const chiTiet = ds.map((k) => `${k.ma}: ${k.ghi_chu}`).join(' · ');
        setKq(`Kỳ ${ky}: ${ds.length} khách đủ điều kiện. ${chiTiet || 'Không có khách nào.'}${(j.loi ?? []).length ? ' Lỗi lấy dữ liệu: ' + j.loi.join(' | ') : ''}`);
      }
    } catch (e) { setKq(e instanceof Error ? e.message : String(e)); }
    finally { setDang(false); }
  }
  return (
    <section className="card card-pad mb-5">
      <h2 className="card-title mb-3">Đồng bộ bảng kê theo kỳ</h2>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-[12px]">Kỳ <input type="month" className="field" value={ky} onChange={(e) => setKy(e.target.value)} /></span>
        <button className="btn btn-sm btn-primary" disabled={dang} onClick={chay}>{dang ? 'Đang lấy dữ liệu…' : 'Đồng bộ bảng kê kỳ này'}</button>
      </div>
      {kq && <div className="text-[12.5px] mt-3">{kq}</div>}
      <div className="mt-3"><button className="btn btn-sm" onClick={kiemTra}>Kiểm tra kết nối</button></div>
      {kt && <pre className="text-[12px] mt-2 whitespace-pre-wrap">{kt}</pre>}
      <div className="text-[11.5px] text-[var(--ink-3)] mt-2">Chỉ tạo lần chạy cho khách chưa có lần chạy trong kỳ. Khách đã có lần chạy thì chỉ cập nhật trạng thái dữ liệu.</div>
    </section>
  );
}
