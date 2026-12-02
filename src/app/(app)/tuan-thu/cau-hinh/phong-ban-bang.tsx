'use client';
import { useState } from 'react';
import { doiTenPhongBan, xoaPhongBan } from './nguoi-dung-actions';

type Nguoi = { ten: string; email: string; chucVu: string; vaiTro: string };
type PhongDs = { key: string; ten: string; soBuoc: number; nguoi: Nguoi[] };
const VAI_TRO: Record<string, string> = { user: 'Người dùng', admin: 'Admin', ke_toan: 'Kế toán' };

/** Phòng ban: mỗi phòng là một khối, bên trong là người với chức vụ và vai trò. */
export function PhongBanBang({ ds }: { ds: PhongDs[] }) {
  const [ten, setTen] = useState<Record<string, string>>(() => Object.fromEntries(ds.map((d) => [d.key, d.ten])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {ds.map((d) => (
        <section key={d.key} className="card overflow-hidden">
          <div className="card-hd flex flex-wrap items-center gap-3 px-4 py-3">
            <input className="field" style={{ minWidth: 200, fontWeight: 600 }} value={ten[d.key] ?? d.ten} onChange={(e) => setTen({ ...ten, [d.key]: e.target.value })} />
            <span className="text-[12px] text-[var(--ink-3)]">{d.nguoi.length} người · dùng trong {d.soBuoc} bước duyệt</span>
            <div className="ml-auto flex gap-2">
              {(ten[d.key] ?? d.ten) !== d.ten && <button className="btn btn-sm btn-primary" onClick={async () => { const r = await doiTenPhongBan(d.key, ten[d.key]); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã đổi tên.') : r.loi }); if (r.ok) location.reload(); }}>Lưu tên</button>}
              <button className="btn btn-sm" onClick={async () => { if (!confirm(`Xoá phòng ${d.ten}?`)) return; const r = await xoaPhongBan(d.key); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã xoá.') : r.loi }); if (r.ok) location.reload(); }}>Xoá phòng</button>
            </div>
          </div>
          {d.nguoi.length === 0 ? <div className="px-4 py-3 text-[12.5px] text-[var(--ink-3)]">Chưa có người nào. Thêm người ở mục Người dùng.</div> : (
            <table className="tbl text-[12.5px]">
              <thead><tr><th>Họ tên</th><th>Email</th><th>Chức vụ</th><th>Vai trò hệ thống</th></tr></thead>
              <tbody>{d.nguoi.map((p) => (
                <tr key={p.email}><td className="font-semibold">{p.ten}</td><td className="text-[var(--ink-2)]">{p.email}</td><td>{p.chucVu || '—'}</td><td>{VAI_TRO[p.vaiTro] ?? p.vaiTro}</td></tr>
              ))}</tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );
}
