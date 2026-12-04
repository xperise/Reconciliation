'use client';
import { SO_CAP_TOI_DA, DS_CAP } from '@/lib/tuan-thu/so-cap';
import { useState } from 'react';
import { luuChuoiAgent } from '../agent/chung-actions';
import { luuQuyenAgentChung } from '../agent/chung-actions';
import { luuQuorumLoai } from './cau-hinh-actions';
import { luuChuoiLoaiThamSo, luuChuoiThamSoKhach, xoaChuoiThamSoKhach } from './chinh-sach-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type Cap = { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean };
type TrucTiep = { loai: 'phong' | 'nguoi'; gia_tri: string };
export type AgentDong = { ma: string; ten: string; phongDuocDeXuat: string[]; cap: Cap[]; suaTrucTiep: TrucTiep[] };
export 

const CACH: [Cap['cach'], string][] = [['any', 'Một người bất kỳ'], ['majority', 'Đa số'], ['all', 'Tất cả']];

/** Chính sách sửa agent dùng chung: ai được sửa trực tiếp (không cần duyệt), ai được đề xuất, và chuỗi cấp duyệt đề xuất. */
export function AgentChungChinhSach({ ds, phongs, nguoi, thieuSql99 = false }: { ds: AgentDong[]; phongs: Phong[]; nguoi: Nguoi[]; thieuSql99?: boolean }) {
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
    const b = await luuChuoiAgent(r.ma, r.cap.sort((x, y) => x.so - y.so).map((c, k) => ({ ...c, so: k + 1 })), thieuSql99 ? undefined : r.suaTrucTiep);
    setMsg(a.ok && b.ok ? { ok: true, text: `Đã lưu ${r.ten}.` } : { ok: false, text: (!a.ok ? a.loi : '') + (!b.ok ? b.loi : '') });
    if (a.ok && b.ok) location.reload();
  }
  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai được sửa agent dùng chung</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Người được sửa trực tiếp: sửa là thành phiên bản mới ngay, không cần duyệt (admin được báo). Phòng được đề xuất: đề xuất đi qua các cấp duyệt bên dưới; không chọn cấp nào thì admin duyệt. Admin luôn sửa trực tiếp được.</p>
        {thieuSql99 && <div className="callout callout-high text-[12px] mt-2">Cần chạy SQL 99 (99_tuan_thu_agent_chung_sua_truc_tiep.sql) trên Supabase để đặt người sửa trực tiếp.</div>}
      </div>
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {rows.map((r, i) => (
        <div key={r.ma} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-3">
          <div className="font-semibold text-[12.5px]">{r.ten}</div>
          {!thieuSql99 && <TrucTiepChon ds={r.suaTrucTiep} phongs={phongs} nguoi={nguoi} doi={(suaTrucTiep) => sua(i, { suaTrucTiep })} />}
          <div className="flex flex-wrap gap-3 text-[12.5px]">
            <span className="text-[var(--ink-3)]">Phòng được đề xuất:</span>
            {phongs.map((p) => (
              <label key={p.key}><input type="checkbox" checked={r.phongDuocDeXuat.includes(p.key)} onChange={(e) => sua(i, { phongDuocDeXuat: e.target.checked ? [...r.phongDuocDeXuat, p.key] : r.phongDuocDeXuat.filter((x) => x !== p.key) })} /> {p.ten}</label>
            ))}
          </div>
          {DS_CAP.slice(0, Math.max(1, r.cap.length + 1)).map((so) => {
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

/** Chọn phòng / người được sửa trực tiếp không cần duyệt. */
function TrucTiepChon({ ds, phongs, nguoi, doi }: { ds: TrucTiep[]; phongs: Phong[]; nguoi: Nguoi[]; doi: (d: TrucTiep[]) => void }) {
  const ten = (x: TrucTiep) => (x.loai === 'phong' ? `Phòng ${phongs.find((p) => p.key === x.gia_tri)?.ten ?? x.gia_tri}` : nguoi.find((n) => n.id === x.gia_tri)?.ten ?? 'Người dùng');
  return (
    <div className="flex flex-wrap gap-2 items-center text-[12.5px]">
      <span className="text-[var(--ink-3)]">Sửa trực tiếp, không cần duyệt:</span>
      {ds.length === 0 && <span className="text-[var(--ink-3)]">chưa có</span>}
      {ds.map((x) => (
        <span key={`${x.loai}:${x.gia_tri}`} className="pill pill-neutral">{ten(x)} <button type="button" className="ml-1" aria-label="Bỏ" onClick={() => doi(ds.filter((y) => !(y.loai === x.loai && y.gia_tri === x.gia_tri)))}>×</button></span>
      ))}
      <select className="field !py-1 text-[12px] max-w-[220px]" value="" onChange={(e) => { const [l, v] = e.target.value.split(':'); if (l && v && !ds.some((y) => y.loai === l && y.gia_tri === v)) doi([...ds, { loai: l as TrucTiep['loai'], gia_tri: v }]); }}>
        <option value="">+ Thêm phòng / người</option>
        <optgroup label="Theo phòng">{phongs.map((p) => <option key={p.key} value={`phong:${p.key}`}>{p.ten}</option>)}</optgroup>
        <optgroup label="Người cụ thể">{nguoi.map((n) => <option key={n.id} value={`nguoi:${n.id}`}>{n.ten}</option>)}</optgroup>
      </select>
    </div>
  );
}

/** Đổi tham số sau kích hoạt: loại thay đổi nào cần duyệt, và các cấp duyệt (tối đa 4, `SO_CAP_TOI_DA`). */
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
        <p className="text-[12px] text-[var(--ink-3)]">Mỗi loại thay đổi: có cần duyệt không, và các cấp duyệt (tối đa {SO_CAP_TOI_DA}). Không cần duyệt thì áp dụng ngay. Không chọn cấp nào nhưng vẫn cần duyệt thì theo quy định cũ.</p>
      </div>
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {rows.map((r, i) => (
        <div key={r.loai} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-3">
          <div className="flex items-center gap-4 text-[12.5px]">
            <b>{r.ten}</b>
            <label><input type="checkbox" checked={r.canDuyet} onChange={(e) => suaRow(i, { canDuyet: e.target.checked })} /> Cần duyệt</label>
          </div>
          {r.canDuyet && DS_CAP.slice(0, Math.max(1, r.cap.length + 1)).map((so) => {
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

/** Chuỗi duyệt đổi tham số riêng theo khách: có dòng riêng thì thắng cấu hình mặc định của loại (SQL 86). */
export type ChuoiKhachDong = { hop_dong_id: string; loai: string; can_duyet: boolean; cap: Cap[] };

export function ThamSoTheoKhach({ ds, loai, khach, phongs, nguoi, thieuBang }: { ds: ChuoiKhachDong[]; loai: { loai: string; ten: string }[]; khach: { id: string; ma_khach: string }[]; phongs: Phong[]; nguoi: Nguoi[]; thieuBang: boolean }) {
  const moiTrong = (): ChuoiKhachDong => ({ hop_dong_id: '', loai: loai[0]?.loai ?? '', can_duyet: true, cap: [] });
  const [moi, setMoi] = useState<ChuoiKhachDong>(moiTrong());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dang, setDang] = useState(false);
  const tenKhach = (id: string) => khach.find((k) => k.id === id)?.ma_khach ?? id;
  const tenLoai = (l: string) => loai.find((x) => x.loai === l)?.ten ?? l;
  const tenCap = (c: Cap) => (c.loai === 'nguoi' ? nguoi.find((x) => x.id === c.gia_tri)?.ten : phongs.find((x) => x.key === c.gia_tri)?.ten) ?? c.gia_tri;
  const suaCap = (so: number, p: Partial<Cap>) => {
    const cap = moi.cap.some((c) => c.so === so) ? moi.cap.map((c) => (c.so === so ? { ...c, ...p } : c)) : [...moi.cap, { so, loai: 'phong', gia_tri: '', cach: 'any', can: true, ...p } as Cap];
    setMoi({ ...moi, cap });
  };
  async function luu() {
    setDang(true); setMsg(null);
    const kq = await luuChuoiThamSoKhach(moi.hop_dong_id, moi.loai, moi.can_duyet, moi.cap.filter((c) => c.gia_tri));
    setDang(false);
    setMsg(kq.ok ? { ok: true, text: kq.thongBao ?? 'Đã lưu.' } : { ok: false, text: kq.loi });
    if (kq.ok) location.reload();
  }
  async function xoa(d: ChuoiKhachDong) {
    if (!confirm(`Bỏ chuỗi riêng của ${tenKhach(d.hop_dong_id)} cho "${tenLoai(d.loai)}"? Khách sẽ theo cấu hình mặc định.`)) return;
    const kq = await xoaChuoiThamSoKhach(d.hop_dong_id, d.loai);
    setMsg(kq.ok ? { ok: true, text: kq.thongBao ?? 'Đã xoá.' } : { ok: false, text: kq.loi });
    if (kq.ok) location.reload();
  }
  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Đổi tham số: chuỗi duyệt riêng theo khách</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Đặt riêng cho một khách và một loại thay đổi. Có chuỗi riêng thì thắng cấu hình mặc định ở trên. Đề xuất đang chờ giữ chuỗi lúc tạo; chỉ đề xuất mới dùng cấu hình mới.</p>
      </div>
      {thieuBang && <div className="text-[12.5px] text-[var(--red)]">Cần chạy SQL 86 (86_tuan_thu_doi_tham_so_theo_khach.sql) trước khi dùng phần này.</div>}
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {ds.length > 0 && (
        <table className="tbl text-[12.5px]">
          <thead><tr><th>Khách</th><th>Loại thay đổi</th><th>Cần duyệt</th><th>Các cấp</th><th></th></tr></thead>
          <tbody>{ds.map((d) => (
            <tr key={`${d.hop_dong_id}:${d.loai}`}>
              <td className="font-semibold">{tenKhach(d.hop_dong_id)}</td>
              <td>{tenLoai(d.loai)}</td>
              <td>{d.can_duyet ? 'Có' : 'Không (áp dụng ngay)'}</td>
              <td>{d.can_duyet ? (d.cap.length ? d.cap.map((c) => `Cấp ${c.so}: ${tenCap(c)}${c.loai === 'phong' ? ` (${CACH.find(([k]) => k === c.cach)?.[1] ?? c.cach})` : ''}${c.can === false ? ', chỉ nhận thông tin' : ''}`).join(' · ') : 'Theo phòng (đường cũ)') : '—'}</td>
              <td><button className="btn btn-sm" onClick={() => xoa(d)}>Bỏ</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <div className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-3">
        <div className="font-semibold text-[12.5px]">Thêm hoặc sửa chuỗi riêng</div>
        <div className="grid gap-2 md:grid-cols-3 text-[12px]">
          <select className="field" value={moi.hop_dong_id} onChange={(e) => { const cu = ds.find((d) => d.hop_dong_id === e.target.value && d.loai === moi.loai); setMoi(cu ? { ...cu } : { ...moi, hop_dong_id: e.target.value }); }}>
            <option value="">— Chọn khách —</option>
            {khach.map((k) => <option key={k.id} value={k.id}>{k.ma_khach}</option>)}
          </select>
          <select className="field" value={moi.loai} onChange={(e) => { const cu = ds.find((d) => d.hop_dong_id === moi.hop_dong_id && d.loai === e.target.value); setMoi(cu ? { ...cu } : { ...moi, loai: e.target.value }); }}>
            {loai.map((l) => <option key={l.loai} value={l.loai}>{l.ten}</option>)}
          </select>
          <label className="flex items-center gap-2"><input type="checkbox" checked={moi.can_duyet} onChange={(e) => setMoi({ ...moi, can_duyet: e.target.checked })} /> Cần duyệt</label>
        </div>
        {moi.can_duyet && DS_CAP.slice(0, Math.max(1, moi.cap.length + 1)).map((so) => {
          const c = moi.cap.find((x) => x.so === so);
          return (
            <div key={so} className="grid gap-2 md:grid-cols-4 items-end text-[12px]">
              <div className="font-semibold">Cấp {so}</div>
              <select className="field" value={c ? `${c.loai}:${c.gia_tri}` : ''} onChange={(e) => { const [l, v] = e.target.value.split(':'); if (!l) setMoi({ ...moi, cap: moi.cap.filter((x) => x.so < so) }); else suaCap(so, { loai: l as any, gia_tri: v }); }}>
                <option value="">— Không có cấp này —</option>
                <optgroup label="Theo phòng">{phongs.map((p) => <option key={p.key} value={`phong:${p.key}`}>{p.ten}</option>)}</optgroup>
                <optgroup label="Người cụ thể">{nguoi.map((n) => <option key={n.id} value={`nguoi:${n.id}`}>{n.ten}</option>)}</optgroup>
              </select>
              {c && c.loai === 'phong' && <select className="field" value={c.cach} onChange={(e) => suaCap(so, { cach: e.target.value as any })}>{CACH.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}
              {c && <label className="flex items-center gap-2"><input type="checkbox" checked={c.can} onChange={(e) => suaCap(so, { can: e.target.checked })} /> Cần duyệt (bỏ chọn = chỉ nhận thông tin)</label>}
            </div>
          );
        })}
        <div><button className="btn btn-sm btn-primary" disabled={dang || thieuBang || !moi.hop_dong_id} onClick={luu}>{dang ? 'Đang lưu…' : 'Lưu chuỗi riêng'}</button></div>
      </div>
    </section>
  );
}
