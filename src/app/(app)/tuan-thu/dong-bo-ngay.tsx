'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** Đồng bộ bảng kê theo kỳ: gọi nhiều lần nhỏ cho đến khi xong, để không vượt thời gian của máy chủ. */
export function DongBoBangKe({ thangMacDinh }: { thangMacDinh: string }) {
  const router = useRouter();
  const [ky, setKy] = useState(thangMacDinh);
  const [dang, setDang] = useState(false);
  const [kq, setKq] = useState('');
  const [ketQua, setKetQua] = useState<{ khach: any[]; chanDoan: any[]; loi: string[] } | null>(null);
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
      setKq(`Đã đồng bộ kỳ ${ky}.`);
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
      {ketQua && <KetQuaDongBo {...ketQua} ky={ky} />}
      <div className="mt-3"><button className="btn btn-sm" onClick={kiemTra}>Kiểm tra kết nối</button></div>
      {kt && <pre className="text-[12px] mt-2 whitespace-pre-wrap">{kt}</pre>}
      <div className="text-[11.5px] text-[var(--ink-3)] mt-2">Đồng bộ chạy theo từng phần nhỏ, nên có thể mất vài phút. Chỉ tạo lần chạy cho khách chưa có lần chạy trong kỳ.</div>
    </section>
  );
}

/** Kết quả đồng bộ dạng thẻ: khách đã tạo lần chạy, khách đủ điều kiện, và lý do chưa đủ điều kiện, nhóm theo nguyên nhân. */
function KetQuaDongBo({ khach, chanDoan, loi, ky }: { khach: any[]; chanDoan: any[]; loi: string[]; ky: string }) {
  const dat = chanDoan.filter((h) => h.du_dieu_kien);
  const chuaKichHoat = chanDoan.filter((h) => !h.du_dieu_kien && h.trang_thai !== 'hieu_luc');
  const chuaLienKet = chanDoan.filter((h) => !h.du_dieu_kien && h.trang_thai === 'hieu_luc');
  const nhom = (ds: any[]) => ds.map((h) => h.ma).join(' · ') || '—';
  return (
    <div className="mt-4 flex flex-col gap-3 text-[12.5px]">
      <div className="rounded-[var(--r-sm)] border border-[var(--line)] p-3">
        <div className="font-semibold mb-2">Lần chạy kỳ {ky} ({khach.length} khách đủ điều kiện)</div>
        {khach.length === 0 ? <div className="text-[var(--ink-3)]">Không có khách nào đủ điều kiện.</div> : (
          <ul className="flex flex-col gap-1">{khach.map((k) => (
            <li key={k.ma}><b>{k.ma}</b> — {k.ghi_chu}</li>))}</ul>
        )}
      </div>
      <div className="rounded-[var(--r-sm)] border border-[var(--line)] p-3">
        <div className="font-semibold mb-2">Chưa đủ điều kiện</div>
        <div className="mb-1"><b>Hợp đồng chưa kích hoạt</b> ({chuaKichHoat.length}): <span className="text-[var(--ink-2)]">{nhom(chuaKichHoat)}</span></div>
        <div><b>Đã kích hoạt nhưng chưa liên kết corporate_id</b> ({chuaLienKet.length}): <span className="text-[var(--ink-2)]">{nhom(chuaLienKet)}</span></div>
        <div className="text-[11.5px] text-[var(--ink-3)] mt-2">Hợp đồng chưa kích hoạt: mở và hoàn tất chốt quy tắc, rồi kích hoạt. Hợp đồng chưa liên kết: điền corporate_id ở trang hợp đồng.</div>
      </div>
      {loi.length > 0 && (
        <div className="rounded-[var(--r-sm)] border border-[var(--red)] p-3 text-[var(--red)]">
          <div className="font-semibold mb-1">Lỗi khi lấy dữ liệu ({loi.length})</div>
          <ul className="flex flex-col gap-1">{loi.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
      )}
      <div className="text-[11.5px] text-[var(--ink-3)]">Đủ điều kiện: {dat.map((h) => h.ma).join(' · ') || 'không có'}.</div>
    </div>
  );
}
