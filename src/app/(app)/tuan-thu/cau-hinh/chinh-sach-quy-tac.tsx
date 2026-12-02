'use client';
import { useState } from 'react';
import { taoChinhSachQuyTac, suaChinhSachQuyTac, xoaChinhSachQuyTac, type CapDuyet, type ChinhSachNhap } from './chinh-sach-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type Khach = { id: string; ma_khach: string };
type Dong = { id: string; ten: string; nguoi_loai: 'phong' | 'nguoi'; nguoi_gia_tri: string; phong_quy_tac: string; hanh_dong: string[]; hop_dong_id: string | null; so_cap: number; cap: CapDuyet[] };

const HANH: [string, string][] = [['them', 'Thêm quy tắc'], ['sua', 'Sửa quy tắc'], ['xoa', 'Xoá quy tắc']];
const CACH: Record<string, string> = { any: 'một người bất kỳ', majority: 'đa số', all: 'tất cả' };

const trong = (): ChinhSachNhap => ({ ten: '', hop_dong_id: null, nguoi_loai: 'phong', nguoi_gia_tri: '', phong_quy_tac: '', hanh_dong: ['sua'], so_cap: 0, cap: [] });

/** Tab Quy tắc: danh sách chính sách và form ba bước. */
export function ChinhSachQuyTacBang({ dsChinhSach, phongs, nguoi, khach }: { dsChinhSach: Dong[]; phongs: Phong[]; nguoi: Nguoi[]; khach: Khach[] }) {
  const [dang, setDang] = useState<{ id: string | null; nhap: ChinhSachNhap } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const tenPhong = (k: string) => phongs.find((p) => p.key === k)?.ten ?? k;
  const tenNguoi = (id: string) => nguoi.find((n) => n.id === id)?.ten ?? id;
  const set = (p: Partial<ChinhSachNhap>) => setDang((d) => d && { ...d, nhap: { ...d.nhap, ...p } });
  const setCap = (so: number, p: Partial<CapDuyet>) => {
    if (!dang) return;
    const cap = [...dang.nhap.cap];
    const i = cap.findIndex((c) => c.so === so);
    const base: CapDuyet = i >= 0 ? cap[i] : { so, loai: 'phong', gia_tri: '', cach: 'any', che_do: 'can_duyet' };
    const moi = { ...base, ...p };
    if (i >= 0) cap[i] = moi; else cap.push(moi);
    set({ cap });
  };

  async function luu() {
    if (!dang) return;
    const r = dang.id ? await suaChinhSachQuyTac(dang.id, dang.nhap) : await taoChinhSachQuyTac(dang.nhap);
    setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã lưu.') : r.loi });
    if (r.ok) { setDang(null); location.reload(); }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-[var(--ink-2)]">Ai được sửa quy tắc của phòng nào, cho khách nào, và cần duyệt ra sao. Không có chính sách khớp thì áp quy định cũ.</div>
        <button className="btn btn-sm btn-primary" onClick={() => { setDang({ id: null, nhap: trong() }); setMsg(null); }}>+ Thêm chính sách</button>
      </div>
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}

      {dsChinhSach.length === 0 ? <div className="card card-pad text-[12.5px] text-[var(--ink-3)]">Chưa có chính sách nào. Khi chưa có, quy tắc theo quy định cũ.</div> : (
        <div className="card overflow-hidden">
          <table className="tbl text-[12.5px]">
            <thead><tr><th>Tên</th><th>Người được sửa</th><th>Quy tắc của</th><th>Khách</th><th>Hành động</th><th>Duyệt</th><th></th></tr></thead>
            <tbody>{dsChinhSach.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.ten}</td>
                <td>{c.nguoi_loai === 'phong' ? `Phòng ${tenPhong(c.nguoi_gia_tri)}` : tenNguoi(c.nguoi_gia_tri)}</td>
                <td>{tenPhong(c.phong_quy_tac)}</td>
                <td>{c.hop_dong_id ? (khach.find((k) => k.id === c.hop_dong_id)?.ma_khach ?? '1 khách') : 'Tất cả khách'}</td>
                <td>{c.hanh_dong.map((h) => HANH.find((x) => x[0] === h)?.[1] ?? h).join(', ')}</td>
                <td>{c.so_cap === 0 ? 'Không cần duyệt' : `${c.so_cap} cấp`}</td>
                <td className="whitespace-nowrap text-right">
                  <button className="btn btn-sm" onClick={() => { setDang({ id: c.id, nhap: { ten: c.ten, hop_dong_id: c.hop_dong_id, nguoi_loai: c.nguoi_loai, nguoi_gia_tri: c.nguoi_gia_tri, phong_quy_tac: c.phong_quy_tac, hanh_dong: c.hanh_dong, so_cap: c.so_cap, cap: c.cap } }); setMsg(null); }}>Sửa</button>
                  <button className="btn btn-sm ml-1" onClick={async () => { if (!confirm(`Xoá chính sách "${c.ten}"?`)) return; const r = await xoaChinhSachQuyTac(c.id); if (r.ok) location.reload(); else setMsg({ ok: false, text: r.loi }); }}>Xoá</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {dang && (
        <div className="card card-pad flex flex-col gap-5">
          <div className="font-semibold">{dang.id ? 'Sửa chính sách' : 'Chính sách mới'}</div>
          <label className="flex flex-col gap-1 text-[12.5px]">Tên chính sách
            <input className="field" value={dang.nhap.ten} onChange={(e) => set({ ten: e.target.value })} placeholder="ví dụ: Demand tự sửa quy tắc Demand" /></label>

          <div className="flex flex-col gap-2">
            <div className="text-[12.5px] font-semibold">Bước 1. Áp dụng cho khách nào</div>
            <select className="field" value={dang.nhap.hop_dong_id ?? ''} onChange={(e) => set({ hop_dong_id: e.target.value || null })}>
              <option value="">Mặc định: tất cả khách</option>
              {khach.map((k) => <option key={k.id} value={k.id}>Chỉ khách {k.ma_khach}</option>)}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <div className="text-[12.5px] font-semibold">Bước 2. Ai được sửa, quy tắc của phòng nào, làm gì</div>
            <div className="flex gap-3 text-[12.5px]">
              <label><input type="radio" checked={dang.nhap.nguoi_loai === 'phong'} onChange={() => set({ nguoi_loai: 'phong', nguoi_gia_tri: '' })} /> Một phòng ban</label>
              <label><input type="radio" checked={dang.nhap.nguoi_loai === 'nguoi'} onChange={() => set({ nguoi_loai: 'nguoi', nguoi_gia_tri: '' })} /> Người cụ thể</label>
            </div>
            <select className="field" value={dang.nhap.nguoi_gia_tri} onChange={(e) => set({ nguoi_gia_tri: e.target.value })}>
              <option value="">— Chọn —</option>
              {dang.nhap.nguoi_loai === 'phong'
                ? phongs.map((p) => <option key={p.key} value={p.key}>{p.ten}</option>)
                : nguoi.map((n) => <option key={n.id} value={n.id}>{n.ten} ({tenPhong(n.phong)})</option>)}
            </select>
            <select className="field" value={dang.nhap.phong_quy_tac} onChange={(e) => set({ phong_quy_tac: e.target.value })}>
              <option value="">Quy tắc của phòng nào…</option>
              {phongs.map((p) => <option key={p.key} value={p.key}>Quy tắc của {p.ten}</option>)}
            </select>
            <div className="flex flex-wrap gap-4 text-[12.5px]">
              {HANH.map(([k, t]) => (
                <label key={k}><input type="checkbox" checked={dang.nhap.hanh_dong.includes(k)} onChange={(e) => set({ hanh_dong: e.target.checked ? [...dang.nhap.hanh_dong, k] : dang.nhap.hanh_dong.filter((x) => x !== k) })} /> {t}</label>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="text-[12.5px] font-semibold">Bước 3. Cần duyệt bao nhiêu cấp</div>
            <div className="flex gap-2">
              {[0, 1, 2, 3].map((n) => (
                <button key={n} className={`btn btn-sm ${dang.nhap.so_cap === n ? 'btn-primary' : ''}`} onClick={() => set({ so_cap: n, cap: dang.nhap.cap.filter((c) => c.so <= n) })}>{n === 0 ? 'Không cần duyệt' : `${n} cấp`}</button>
              ))}
            </div>
            {Array.from({ length: dang.nhap.so_cap }, (_, i) => i + 1).map((so) => {
              const c = dang.nhap.cap.find((x) => x.so === so);
              return (
                <div key={so} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-2 text-[12.5px]">
                  <div className="font-semibold">Cấp {so}</div>
                  <div className="flex gap-3">
                    <label><input type="radio" checked={c?.loai !== 'nguoi'} onChange={() => setCap(so, { loai: 'phong', gia_tri: '' })} /> Theo phòng</label>
                    <label><input type="radio" checked={c?.loai === 'nguoi'} onChange={() => setCap(so, { loai: 'nguoi', gia_tri: '' })} /> Người cụ thể</label>
                  </div>
                  <select className="field" value={c?.gia_tri ?? ''} onChange={(e) => setCap(so, { gia_tri: e.target.value })}>
                    <option value="">— Chọn —</option>
                    {(c?.loai === 'nguoi' ? nguoi.map((n) => ({ v: n.id, t: n.ten })) : phongs.map((p) => ({ v: p.key, t: p.ten }))).map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
                  </select>
                  {c?.loai !== 'nguoi' && (
                    <select className="field" value={c?.cach ?? 'any'} onChange={(e) => setCap(so, { cach: e.target.value as any })}>
                      {Object.entries(CACH).map(([k, t]) => <option key={k} value={k}>Đồng ý khi: {t}</option>)}
                    </select>
                  )}
                  <div className="flex gap-3">
                    <label><input type="radio" checked={(c?.che_do ?? 'can_duyet') === 'can_duyet'} onChange={() => setCap(so, { che_do: 'can_duyet' })} /> Cần duyệt</label>
                    <label><input type="radio" checked={c?.che_do === 'nhan_thong_tin'} onChange={() => setCap(so, { che_do: 'nhan_thong_tin' })} /> Chỉ nhận thông tin</label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex gap-2">
            <button className="btn btn-primary btn-sm" onClick={luu}>Lưu chính sách</button>
            <button className="btn btn-sm" onClick={() => setDang(null)}>Huỷ</button>
          </div>
        </div>
      )}
    </div>
  );
}
