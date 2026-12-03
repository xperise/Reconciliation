'use client';
import { useState } from 'react';
import { guiLaiDeXuatQuyTac, quyetDinhDeXuatQuyTac } from '../de-xuat-quy-tac-actions';

export type DeXuatDong = { id: string; hanhDong: 'sua' | 'xoa'; noiDungMoiGoc: string; giaTri: string; canCu: string; ma: string; khach: string; noiDungCu: string; noiDungMoi: string; nguoiDeXuat: string; trangThai: string; capCho: number; tongCap: number; lyDo: string; choToi: boolean; capTruoc?: number | null; laCuaToi: boolean };

const TRANG: Record<string, string> = { cho_duyet: 'Chờ duyệt', da_duyet: 'Đã duyệt', tu_choi: 'Từ chối', tra_ve: 'Trả về' };

/** Đề xuất sửa quy tắc: người duyệt quyết định; người đề xuất theo dõi. */
export function DeXuatBang({ ds }: { ds: DeXuatDong[] }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ly, setLy] = useState<Record<string, string>>({});
  if (ds.length === 0) return <div className="card card-pad text-[12.5px] text-[var(--ink-3)]">Chưa có đề xuất nào cần bạn xử lý.</div>;
  return (
    <div className="flex flex-col gap-3">
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {ds.map((d) => (
        <section key={d.id} className="card card-pad flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
            {d.hanhDong === 'xoa' && <span className="pill pill-critical">Đề xuất xoá</span>}<b>{d.ma}</b> <span className="text-[var(--ink-3)]">· {d.khach}</span>
            <span className="pill pill-ink">{TRANG[d.trangThai] ?? d.trangThai}</span>
            {d.trangThai === 'cho_duyet' && <span className="text-[var(--ink-3)]">cấp {d.capCho}/{d.tongCap}</span>}
            <span className="ml-auto text-[var(--ink-3)]">Người đề xuất: {d.nguoiDeXuat}</span>
          </div>
          {d.hanhDong === 'xoa' ? <div className="text-[12.5px]"><div className="font-semibold mb-1">Quy tắc sẽ bị xoá</div><div className="rounded-[var(--r-sm)] bg-[var(--surface-2)] p-2 whitespace-pre-wrap">{d.noiDungCu || d.noiDungMoi || '— (quy tắc không còn)'}</div></div> :
          <div className="grid gap-3 md:grid-cols-2 text-[12.5px]">
            <div><div className="font-semibold mb-1">Hiện tại</div><div className="rounded-[var(--r-sm)] bg-[var(--surface-2)] p-2 whitespace-pre-wrap">{d.noiDungCu || '—'}</div></div>
            <div><div className="font-semibold mb-1">Đề xuất</div><div className="rounded-[var(--r-sm)] bg-[var(--accent-soft)] p-2 whitespace-pre-wrap">{d.noiDungMoi}</div></div>
          </div>}
          {d.lyDo && <div className="text-[12px] text-[var(--ink-2)]">Lý do: {d.lyDo}</div>}
          {d.trangThai === 'tra_ve' && d.laCuaToi && <ChinhGui d={d} setMsg={setMsg} />}
          {d.choToi && (
            <div className="flex flex-wrap items-center gap-2">
              <input className="field" style={{ minWidth: 240 }} placeholder="Lý do (bắt buộc khi từ chối hoặc trả về)" value={ly[d.id] ?? ''} onChange={(e) => setLy({ ...ly, [d.id]: e.target.value })} />
              <button className="btn btn-sm btn-primary" onClick={async () => { const r = await quyetDinhDeXuatQuyTac(d.id, 'dong_y', ''); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã ghi.') : r.loi }); if (r.ok) location.reload(); }}>Đồng ý</button>
              {d.capTruoc ? <button className="btn btn-sm" onClick={async () => { const r = await quyetDinhDeXuatQuyTac(d.id, 'tra_ve', ly[d.id] ?? '', 'cap_truoc'); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã ghi.') : r.loi }); if (r.ok) location.reload(); }}>Trả về cấp {d.capTruoc}</button> : null}
              <button className="btn btn-sm" onClick={async () => { const r = await quyetDinhDeXuatQuyTac(d.id, 'tra_ve', ly[d.id] ?? '', 'nguoi_de_xuat'); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã ghi.') : r.loi }); if (r.ok) location.reload(); }}>Trả về người đề xuất</button>
              <button className="btn btn-sm" onClick={async () => { const r = await quyetDinhDeXuatQuyTac(d.id, 'tu_choi', ly[d.id] ?? ''); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã ghi.') : r.loi }); if (r.ok) location.reload(); }}>Từ chối</button>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/** Người đề xuất chỉnh lại nội dung khi bị trả về, rồi gửi lại. */
function ChinhGui({ d, setMsg }: { d: DeXuatDong; setMsg: (m: { ok: boolean; text: string } | null) => void }) {
  const [noi, setNoi] = useState(d.noiDungMoiGoc);
  return (
    <div className="flex flex-col gap-2 rounded-[var(--r-sm)] border border-[var(--line)] p-3">
      <div className="text-[12.5px] font-semibold">{d.hanhDong === 'xoa' ? 'Gửi lại đề xuất xoá' : 'Chỉnh và gửi lại'}</div>
      {d.hanhDong !== 'xoa' && <textarea className="field text-[12.5px]" rows={3} value={noi} onChange={(e) => setNoi(e.target.value)} />}
      <div><button className="btn btn-sm btn-primary" onClick={async () => { const r = await guiLaiDeXuatQuyTac(d.id, noi, d.giaTri, d.canCu); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã gửi lại.') : r.loi }); if (r.ok) location.reload(); }}>Gửi lại</button></div>
    </div>
  );
}
