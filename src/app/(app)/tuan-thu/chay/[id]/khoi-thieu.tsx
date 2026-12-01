'use client';
import { useState } from 'react';

type Khoang = { tu: number; den: number; loi: string };
type Muc = { dich_vu: string; khoang_loi: Khoang[]; loi_cuoi: string | null };

const TEN: Record<string, string> = { hotel: 'Khách sạn', flight: 'Vé máy bay', be: 'Be', taxi: 'Taxi' };
const ngay = (sec: number) => { const d = new Date((sec + 7 * 3600) * 1000); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };

/** Cảnh báo đầu trang lần chạy khi có khoảng ngày lấy dữ liệu bị lỗi, kèm nút thử lại. */
export function KhoiThieuDuLieu({ lanId, muc, choLamLai }: { lanId: string; muc: Muc[]; choLamLai: boolean }) {
  const [dang, setDang] = useState(false);
  const [kq, setKq] = useState('');
  if (!muc.length) return null;
  async function thuLai() {
    setDang(true); setKq('');
    try {
      const r = await fetch('/api/tuan-thu/thu-lai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lan_chay_id: lanId }) });
      const j: any = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) setKq(j?.loi ?? `Lỗi HTTP ${r.status}`);
      else {
        const parts = ['hotel', 'flight'].filter((d) => j[d]).map((d) => `${TEN[d]}: ${j[d].khoang_ok} khoảng được, ${j[d].khoang_loi} khoảng còn lỗi`);
        setKq(parts.join(' · ') + (j.lam_lai ? `. Đã làm lại bảng kê (${j.lam_lai.so_dong} dòng).` : j.loi_lam_lai ? `. Chưa làm lại bảng kê: ${j.loi_lam_lai}` : ''));
        if (j.lam_lai) setTimeout(() => location.reload(), 1200);
      }
    } catch (e) { setKq(e instanceof Error ? e.message : String(e)); }
    finally { setDang(false); }
  }
  return (
    <div className="callout callout-high mb-4 text-[12.5px] flex flex-col gap-2">
      <b>Thiếu dữ liệu từ Beautiful</b>
      {muc.map((m) => (
        <div key={m.dich_vu}>
          <b>{TEN[m.dich_vu] ?? m.dich_vu}:</b> {m.khoang_loi.length} khoảng chưa lấy được
          {m.khoang_loi.length > 0 && <span> ({m.khoang_loi.slice(0, 8).map((x) => `${ngay(x.tu)}–${ngay(x.den)}`).join(', ')}{m.khoang_loi.length > 8 ? '…' : ''})</span>}
          {m.loi_cuoi && <div className="text-[var(--ink-3)]">Lỗi gần nhất: {m.loi_cuoi}</div>}
        </div>
      ))}
      <div className="flex items-center gap-3 flex-wrap">
        <button className="btn btn-sm btn-primary" disabled={dang} onClick={thuLai}>{dang ? 'Đang thử lại…' : 'Thử lại khoảng lỗi'}</button>
        {!choLamLai && <span className="text-[var(--ink-3)]">Bảng kê đã qua bước kế toán nên không làm lại file tự động; dữ liệu mới được lưu để tham khảo.</span>}
      </div>
      {kq && <div>{kq}</div>}
    </div>
  );
}
