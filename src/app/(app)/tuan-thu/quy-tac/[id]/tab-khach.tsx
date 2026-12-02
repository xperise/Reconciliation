'use client';
import { useState, type ReactNode } from 'react';

export type TabKhachMuc = { id: string; nhan: string; noi: ReactNode; ghi?: string };

/** Chia chi tiết khách thành các tab rõ ràng: mỗi lúc chỉ hiện một nhóm việc. */
export function TabKhach({ tabs, macDinh = 'tong' }: { tabs: TabKhachMuc[]; macDinh?: string }) {
  const [dang, setDang] = useState(macDinh);
  const muc = tabs.find((t) => t.id === dang) ?? tabs[0];
  return (
    <div className="card overflow-hidden mb-6">
      <div className="flex gap-1 flex-wrap border-b border-[var(--line)] px-3 pt-2 bg-[var(--surface-2)]">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setDang(t.id)}
            className={`px-3 py-2 text-[12.5px] font-semibold border-b-2 -mb-px ${dang === t.id ? 'border-[var(--accent)] text-[var(--accent-deep)]' : 'border-transparent text-[var(--ink-3)] hover:text-[var(--ink)]'}`}>
            {t.nhan}{t.ghi ? <span className="ml-1 text-[11px] font-normal">{t.ghi}</span> : null}
          </button>
        ))}
      </div>
      <div className="p-5">{muc.noi}</div>
    </div>
  );
}
