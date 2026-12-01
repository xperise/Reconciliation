'use client';
import { useState } from 'react';

/** Nút đồng bộ thủ công: hợp đồng từ admin, và bảng kê Beautiful theo kỳ. Có thể bấm bất kỳ lúc nào. */
export function DongBoNgay({ thangMacDinh }: { thangMacDinh: string }) {
  const [ky, setKy] = useState(thangMacDinh);
  const [dang, setDang] = useState<string | null>(null);
  const [kq, setKq] = useState<string>('');
  async function chay(body: Record<string, unknown>, nhan: string) {
    setDang(nhan); setKq('');
    try {
      const r = await fetch('/api/tuan-thu/dong-bo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j: any = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) setKq(j?.loi ?? `Lỗi HTTP ${r.status}`);
      else if (j.loai === 'hop_dong') setKq(`Tìm thấy ${j.tim_thay} công ty chưa có hợp đồng; đã tạo ${j.tao_moi}; bỏ qua ${j.bo_qua_khong_co_file} công ty không có hợp đồng hoặc file.${j.loi?.length ? ' Lỗi: ' + j.loi.join(' | ') : ''}`);
      else setKq(`Kỳ ${ky}: ${(j.khach ?? []).length} khách.${(j.loi ?? []).length ? ' Lỗi lấy dữ liệu: ' + j.loi.join(' | ') : ' Không có lỗi.'}`);
    } catch (e) { setKq(e instanceof Error ? e.message : String(e)); }
    finally { setDang(null); }
  }
  return (
    <section className="card card-pad mb-5">
      <h2 className="card-title mb-3">Đồng bộ ngay</h2>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-sm" disabled={!!dang} onClick={() => chay({ loai: 'hop_dong' }, 'hop')}>{dang === 'hop' ? 'Đang đồng bộ…' : 'Đồng bộ hợp đồng từ admin'}</button>
        <span className="flex items-center gap-2 text-[12px]">Kỳ
          <input type="month" className="field" value={ky} onChange={(e) => setKy(e.target.value)} /></span>
        <button className="btn btn-sm btn-primary" disabled={!!dang} onClick={() => chay({ loai: 'bang_ke', ky }, 'bk')}>{dang === 'bk' ? 'Đang lấy dữ liệu…' : 'Đồng bộ bảng kê kỳ này'}</button>
      </div>
      {kq && <div className="text-[12.5px] mt-3">{kq}</div>}
      <div className="text-[11.5px] text-[var(--ink-3)] mt-2">Hợp đồng: chỉ lấy công ty đã duyệt có file hợp đồng trên admin. Bảng kê: không tạo thêm lần chạy nếu khách đã có lần chạy cho kỳ đó, chỉ cập nhật trạng thái dữ liệu.</div>
    </section>
  );
}
