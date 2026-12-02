'use client';
import { useState } from 'react';
import { luuChuoiAgent } from '../agent/chung-actions';
import { luuQuyenAgentChung } from '../agent/chung-actions';
import { luuQuorumLoai } from './cau-hinh-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type Cap = { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean };
export type AgentDong = { ma: string; ten: string; phongDuocDeXuat: string[]; cap: Cap[] };
export type LoaiDong = { loai: string; ten: string; buocKeys: string[]; canDuyet: boolean };

const CACH: [Cap['cach'], string][] = [['any', 'Một người bất kỳ'], ['majority', 'Đa số'], ['all', 'Tất cả']];

/** Chính sách sửa agent dùng chung: ai được đề xuất, và chuỗi cấp duyệt đề xuất. */
export function AgentChungChinhSach({ ds, phongs, nguoi }: { ds: AgentDong[]; phongs: Phong[]; nguoi: Nguoi[] }) {
  const [rows, setRows] = useState<AgentDong[]>(ds);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const sua = (i: number, p: Partial<AgentDong>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const suaCap = (i: number, so: number, p: Partial<Cap>) => {
    const r = rows[i];
    const cap = r.cap.some((c) => c.so === so) ? r.cap.map((c) => (c.so === so ? { ...c, ...p } : c)) : [...r.cap, { so, loai: 'phong', gia_tri: '', cach: 'any', can: true, ...p } as Cap];
    sua(i, { cap });
  };
  async function luu(i: number) {
    const r = rows[i];
    if (r.cap.some((c) => !c.gia_tri)) { setMsg({ ok: false, text: 'Mỗi cấp cần chọn phòng hoặc người.' }); return; }
    const a = await luuQuyenAgentChung(r.ma, r.phongDuocDeXuat);
    const b = await luuChuoiAgent(r.ma, r.cap.sort((x, y) => x.so - y.so).map((c, k) => ({ ...c, so: k + 1 })));
    setMsg(a.ok && b.ok ? { ok: true, text: `Đã lưu ${r.ten}.` } : { ok: false, text: (!a.ok ? a.loi : '') + (!b.ok ? b.loi : '') });
    if (a.ok && b.ok) location.reload();
  }
  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai được sửa agent dùng chung</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Chọn phòng được đề xuất sửa, rồi chọn cấp duyệt đề xuất. Không chọn cấp nào thì admin duyệt như cũ. Admin luôn sửa trực tiếp được.</p>
      </div>
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {rows.map((r, i) => (
        <div key={r.ma} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-3">
          <div className="font-semibold text-[12.5px]">{r.ten}</div>
          <div className="flex flex-wrap gap-3 text-[12.5px]">
            <span className="text-[var(--ink-3)]">Phòng được đề xuất:</span>
            {phongs.map((p) => (
              <label key={p.key}><input type="checkbox" checked={r.phongDuocDeXuat.includes(p.key)} onChange={(e) => sua(i, { phongDuocDeXuat: e.target.checked ? [...r.phongDuocDeXuat, p.key] : r.phongDuocDeXuat.filter((x) => x !== p.key) })} /> {p.ten}</label>
            ))}
          </div>
          {[1, 2, 3].slice(0, Math.max(1, r.cap.length + 1)).map((so) => {
            const c = r.cap.find((x) => x.so === so);
            if (!c && so > r.cap.length + 1) return null;
            return (
              <div key={so} className="grid gap-2 md:grid-cols-4 items-end text-[12px]">
                <div className="font-semibold">Cấp {so}</div>
                <select className="field" value={c ? (c.loai === 'nguoi' ? `nguoi:${c.gia_tri}` : `phong:${c.gia_tri}`) : ''} onChange={(e) => { const [l, v] = e.target.value.split(':'); if (l) suaCap(i, so, { loai: l as any, gia_tri: v }); }}>
                  <option value="">— Không có cấp này —</option>
                  <optgroup label="Theo phòng">{phongs.map((p) => <option key={p.key} value={`phong:${p.key}`}>{p.ten}</option>)}</optgroup>
                  <optgroup label="Người cụ thể">{nguoi.map((n) => <option key={n.id} value={`nguoi:${n.id}`}>{n.ten}</option>)}</optgroup>
                </select>
                {c && c.loai === 'phong' && (
                  <select className="field" value={c.cach} onChange={(e) => suaCap(i, so, { cach: e.target.value as any })}>{CACH.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                )}
                {c && (
                  <label className="flex items-center gap-2"><input type="checkbox" checked={c.can} onChange={(e) => suaCap(i, so, { can: e.target.checked })} /> Cần duyệt (bỏ chọn = chỉ nhận thông tin)</label>
                )}
              </div>
            );
          })}
          <div><button className="btn btn-sm btn-primary" onClick={() => luu(i)}>Lưu {r.ten}</button></div>
        </div>
      ))}
    </section>
  );
}

/** Đề xuất đổi tham số: loại thay đổi nào cần duyệt, và những cấp (bước) nào tham gia. */
export function ThamSoChinhSach({ loai, buoc }: { loai: LoaiDong[]; buoc: { key: string; nhom: number; roleKey: string }[] }) {
  const [rows, setRows] = useState<LoaiDong[]>(loai);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const bat = (i: number, k: string) => setRows(rows.map((r, j) => (j !== i ? r : { ...r, buocKeys: r.buocKeys.includes(k) ? r.buocKeys.filter((x) => x !== k) : [...r.buocKeys, k] })));
  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai duyệt đổi tham số sau kích hoạt</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Mỗi loại thay đổi: có cần duyệt không, và những bước nào phải đồng ý. Không cần duyệt thì áp dụng ngay.</p>
      </div>
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      <table className="tbl text-[12.5px]">
        <thead><tr><th>Loại thay đổi</th><th>Cần duyệt</th>{buoc.map((b) => <th key={b.key}>{b.key}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={r.loai}>
            <td className="font-semibold">{r.ten}</td>
            <td><input type="checkbox" checked={r.canDuyet} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, canDuyet: e.target.checked } : x)))} /></td>
            {buoc.map((b) => <td key={b.key} className="text-center"><input type="checkbox" disabled={!r.canDuyet} checked={r.buocKeys.includes(b.key)} onChange={() => bat(i, b.key)} /></td>)}
          </tr>
        ))}</tbody>
      </table>
      <div className="flex items-center gap-3">
        <button className="btn btn-sm btn-primary" onClick={async () => { const r = await luuQuorumLoai(rows.map((x) => ({ loai: x.loai, buocKeys: x.buocKeys, canDuyet: x.canDuyet }))); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã lưu.') : (Array.isArray(r.loi) ? r.loi.join(' ') : r.loi) }); if (r.ok) location.reload(); }}>Lưu</button>
      </div>
    </section>
  );
}
