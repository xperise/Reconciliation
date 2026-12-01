'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** Đồng bộ bảng kê theo kỳ: gọi nhiều lần nhỏ cho đến khi xong, để không vượt thời gian của máy chủ. */
export function DongBoBangKe({ thangMacDinh }: { thangMacDinh: string }) {
  const router = useRouter();
  const [ky, setKy] = useState(thangMacDinh);
  const [dang, setDang] = useState(false);
  const [kq, setKq] = useState('');
  const [kt, setKt] = useState('');

  async function chay() {
    setDang(true); setKq('');
    try {
      let bat = 0, tong = 0;
      let loi: string[] = [];
      let khach: any[] = [];
      let chanDoan: any[] = [];
      for (let lan = 0; lan < 500; lan++) {
        setKq(`Đang đồng bộ kỳ ${ky}… ${tong ? `${Math.min(bat, tong)}/${tong} bước` : ''}`);
        const r = await fetch('/api/tuan-thu/dong-bo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ loai: 'bang_ke', ky, bat, so_luong: 6 }) });
        const j: any = await r.json().catch(() => null);
        if (!r.ok || !j?.ok) { setKq(j?.loi ?? `Lỗi HTTP ${r.status}`); return; }
        tong = j.tong;
        if (j.chan_doan) chanDoan = j.chan_doan;
        loi = [...loi, ...(j.loi ?? [])];
        if (j.khach?.length) khach = [...khach, ...j.khach];
        if (!j.tiep) break;
        bat = j.tiep_tu;
      }
      const chiTiet = khach.map((k) => `${k.ma}: ${k.ghi_chu}`).join(' · ');
      const chiTietHD = chanDoan.map((h) => `${h.ma}: ${h.ly_do}`).join(' · ');
      setKq(`Kỳ ${ky} đã đồng bộ xong. Hợp đồng: ${chiTietHD || 'không có'}. ${khach.length} khách đủ điều kiện. ${chiTiet || 'Không có khách nào.'}${loi.length ? ' Lỗi lấy dữ liệu: ' + loi.join(' | ') : ''}`);
      router.refresh(); // tải lại danh sách lần chạy để thấy các lần chạy vừa tạo
    } catch (e) {
      setKq(e instanceof Error ? e.message : String(e));
    } finally {
      setDang(false);
    }
  }

  async function kiemTra() {
    setKt('Đang kiểm tra…');
    try {
      const r = await fetch('/api/tuan-thu/kiem-tra-ket-noi');
      const j: any = await r.json().catch(() => null);
      if (!r.ok) { setKt(j?.loi ?? `Lỗi HTTP ${r.status}`); return; }
      setKt(j.kq.map((x: any) => `${x.ok ? '✓' : '✗'} ${x.ten}: ${x.chi_tiet}`).join('\n'));
    } catch (e) {
      setKt(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <section className="card card-pad mb-5">
      <h2 className="card-title mb-3">Đồng bộ bảng kê theo kỳ</h2>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-[12px]">Kỳ <input type="month" className="field" value={ky} onChange={(e) => setKy(e.target.value)} /></span>
        <button className="btn btn-sm btn-primary" disabled={dang} onClick={chay}>{dang ? 'Đang đồng bộ…' : 'Đồng bộ bảng kê kỳ này'}</button>
      </div>
      {kq && <div className="text-[12.5px] mt-3">{kq}</div>}
      <div className="mt-3"><button className="btn btn-sm" onClick={kiemTra}>Kiểm tra kết nối</button></div>
      {kt && <pre className="text-[12px] mt-2 whitespace-pre-wrap">{kt}</pre>}
      <div className="text-[11.5px] text-[var(--ink-3)] mt-2">Đồng bộ chạy theo từng phần nhỏ, nên có thể mất vài phút. Chỉ tạo lần chạy cho khách chưa có lần chạy trong kỳ.</div>
    </section>
  );
}
