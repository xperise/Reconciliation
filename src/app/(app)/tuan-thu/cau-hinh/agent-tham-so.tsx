'use client';
import { useState } from 'react';
import { luuChuoiAgent } from '../agent/chung-actions';
import { luuQuyenAgentChung } from '../agent/chung-actions';
import { luuQuorumLoai } from './cau-hinh-actions';
import { luuChuoiLoaiThamSo } from './chinh-sach-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type Cap = { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean };
export type AgentDong = { ma: string; ten: string; phongDuocDeXuat: string[]; cap: Cap[] };
export 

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

/** Đổi tham số sau kích hoạt: loại thay đổi nào cần duyệt, và các cấp duyệt (tối đa 3). */
type LoaiDong = { loai: string; ten: string; buocKeys: string[]; canDuyet: boolean };

export function ThamSoChinhSach({ loai, buoc, phongs, nguoi }: { loai: (LoaiDong & { cap: Cap[] })[]; buoc: { key: string; nhom: number; roleKey: string }[]; phongs: Phong[]; nguoi: Nguoi[] }) {
  const [rows, setRows] = useState(loai);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dang, setDang] = useState<string | null>(null);
  const suaRow = (i: number, p: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const suaCap = (i: number, so: number, p: Partial<Cap>) => {
    const r = rows[i];
    const cap = r.cap.some((c) => c.so === so) ? r.cap.map((c) => (c.so === so ? { ...c, ...p } : c)) : [...r.cap, { so, loai: 'phong', gia_tri: '', cach: 'any', can: true, ...p } as Cap];
    suaRow(i, { cap });
  };
  async function luu(i: number) {
    const r = rows[i];
    setDang(r.loai);
    const cap = r.canDuyet ? r.cap.sort((x, y) => x.so - y.so).map((c, k) => ({ ...c, so: k + 1 })) : [];
    const a = await luuQuorumLoai([{ loai: r.loai, buocKeys: r.buocKeys, canDuyet: r.canDuyet }]);
    const b = await luuChuoiLoaiThamSo(r.loai, cap);
    setDang(null);
    const loi = [!a.ok ? (Array.isArray(a.loi) ? a.loi.join(' ') : a.loi) : '', !b.ok ? b.loi : ''].join(' ').trim();
    setMsg(loi ? { ok: false, text: loi } : { ok: true, text: `Đã lưu ${r.ten}.` });
    if (!loi) location.reload();
  }
  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai duyệt đổi tham số sau kích hoạt</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Mỗi loại thay đổi: có cần duyệt không, và các cấp duyệt (tối đa 3). Không cần duyệt thì áp dụng ngay. Không chọn cấp nào nhưng vẫn cần duyệt thì theo quy định cũ.</p>
      </div>
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {rows.map((r, i) => (
        <div key={r.loai} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-3">
          <div className="flex items-center gap-4 text-[12.5px]">
            <b>{r.ten}</b>
            <label><input type="checkbox" checked={r.canDuyet} onChange={(e) => suaRow(i, { canDuyet: e.target.checked })} /> Cần duyệt</label>
          </div>
          {r.canDuyet && [1, 2, 3].slice(0, Math.max(1, r.cap.length + 1)).map((so) => {
            const c = r.cap.find((x) => x.so === so);
            return (
              <div key={so} className="grid gap-2 md:grid-cols-4 items-end text-[12px]">
                <div className="font-semibold">Cấp {so}</div>
                <select className="field" value={c ? (c.loai === 'nguoi' ? `nguoi:${c.gia_tri}` : `phong:${c.gia_tri}`) : ''} onChange={(e) => { const [l, v] = e.target.value.split(':'); if (l) suaCap(i, so, { loai: l as any, gia_tri: v }); }}>
                  <option value="">— Không có cấp này —</option>
                  <optgroup label="Theo phòng">{phongs.map((p) => <option key={p.key} value={`phong:${p.key}`}>{p.ten}</option>)}</optgroup>
                  <optgroup label="Người cụ thể">{nguoi.map((n) => <option key={n.id} value={`nguoi:${n.id}`}>{n.ten}</option>)}</optgroup>
                </select>
                {c && c.loai === 'phong' && <select className="field" value={c.cach} onChange={(e) => suaCap(i, so, { cach: e.target.value as any })}>{CACH.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}
                {c && <label className="flex items-center gap-2"><input type="checkbox" checked={c.can} onChange={(e) => suaCap(i, so, { can: e.target.checked })} /> Cần duyệt</label>}
              </div>
            );
          })}
          <div><button className="btn btn-sm btn-primary" disabled={dang === r.loai} onClick={() => luu(i)}>{dang === r.loai ? 'Đang lưu…' : `Lưu ${r.ten}`}</button></div>
        </div>
      ))}
    </section>
  );
}
