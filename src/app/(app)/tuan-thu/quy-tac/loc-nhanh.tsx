'use client';
import { useEffect, useState } from 'react';

/**
 * Lọc danh sách hợp đồng ngay khi gõ hoặc chọn trạng thái, không tải lại trang.
 * Mỗi dòng hợp đồng có sẵn thuộc tính data-tim (chuỗi để tìm) và data-tt (trạng thái).
 */
export function LocNhanh({ tongSo }: { tongSo: number }) {
  const [q, setQ] = useState('');
  const [tt, setTt] = useState('');
  useEffect(() => {
    const chuan = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const tu = chuan(q.trim());
    let hien = 0;
    document.querySelectorAll<HTMLElement>('[data-hd-dong]').forEach((el) => {
      const khopChu = !tu || chuan(el.dataset.tim ?? '').includes(tu);
      const khopTt = !tt || (el.dataset.tt ?? '') === tt;
      const ok = khopChu && khopTt;
      el.style.display = ok ? '' : 'none';
      if (ok) hien++;
    });
    const dem = document.getElementById('dem-hop-dong');
    if (dem) dem.textContent = `${hien} / ${tongSo} hợp đồng`;
  }, [q, tt, tongSo]);
  return (
    <div className="card card-pad mb-3 flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-[12px] flex-1 min-w-[220px]">Tìm khách, hợp đồng, nhóm
        <input value={q} onChange={(e) => setQ(e.target.value)} className="field" placeholder="ví dụ VCB, 216.2.0.2026, Nhóm..." autoComplete="off" /></label>
      <label className="flex flex-col gap-1 text-[12px]">Trạng thái
        <select value={tt} onChange={(e) => setTt(e.target.value)} className="field">
          <option value="">Tất cả</option>
          <option value="hieu_luc">Đang hiệu lực</option>
          <option value="cho_chot">Chờ kích hoạt</option>
          <option value="dang_doc">Agent đang đọc</option>
          <option value="loi">Lỗi đọc</option>
          <option value="het_hieu_luc">Đã ngưng ký</option>
        </select></label>
      {(q || tt) && <button className="btn btn-sm" onClick={() => { setQ(''); setTt(''); }}>Xoá lọc</button>}
      <span id="dem-hop-dong" className="text-[12px] text-[var(--ink-3)]">{tongSo} / {tongSo} hợp đồng</span>
    </div>
  );
}
