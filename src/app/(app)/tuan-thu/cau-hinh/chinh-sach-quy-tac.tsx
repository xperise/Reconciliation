'use client';
import { DS_CAP } from '@/lib/tuan-thu/so-cap';
import { useState } from 'react';
import { dsQuyTacThu, kiemTraChinhSachQuyTac, taoChinhSachQuyTac, suaChinhSachQuyTac, thuChinhSachQuyTac, xoaChinhSachQuyTac, type CapDuyet, type ChinhSachNhap, type KetQuaThu } from './chinh-sach-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type Khach = { id: string; ma_khach: string };
type Dong = { id: string; ten: string; nguoi_loai: 'phong' | 'nguoi'; nguoi_gia_tri: string; phong_quy_tac: string; hanh_dong: string[]; hop_dong_id: string | null; so_cap: number; cap: CapDuyet[] };

// "Thêm quy tắc" chưa có luồng áp dụng cho hợp đồng đã hiệu lực nên không cho chọn; chính sách cũ có "them" vẫn hiện nhãn.
const HANH: [string, string][] = [['sua', 'Sửa quy tắc'], ['xoa', 'Xoá quy tắc']];
const TEN_HANH: Record<string, string> = { them: 'Thêm quy tắc (chưa áp dụng)', sua: 'Sửa quy tắc', xoa: 'Xoá quy tắc' };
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

  const [canhBao, setCanhBao] = useState<string[]>([]);
  async function luu() {
    if (!dang) return;
    const kt = await kiemTraChinhSachQuyTac(dang.id, dang.nhap);
    if (!kt.ok) { setMsg({ ok: false, text: kt.loi }); return; }
    setCanhBao(kt.canhBao);
    if (kt.canhBao.length && !confirm(`Có ${kt.canhBao.length} cảnh báo (không chặn lưu):\n\n- ${kt.canhBao.join('\n- ')}\n\nVẫn lưu chính sách?`)) return;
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
                <td>{c.hanh_dong.map((h) => TEN_HANH[h] ?? h).join(', ')}</td>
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
              {[0, ...DS_CAP].map((n) => (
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

          {canhBao.length > 0 && <div className="callout text-[12.5px]"><b>Cảnh báo (không chặn lưu):</b><ul className="list-disc pl-5 mt-1">{canhBao.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
          <div className="flex gap-2">
            <button className="btn btn-sm" onClick={async () => { if (!dang) return; const kt = await kiemTraChinhSachQuyTac(dang.id, dang.nhap); if (kt.ok) { setCanhBao(kt.canhBao); setMsg(kt.canhBao.length ? null : { ok: true, text: 'Không có cảnh báo.' }); } else setMsg({ ok: false, text: kt.loi }); }}>Kiểm tra</button>
            <button className="btn btn-primary btn-sm" onClick={luu}>Lưu chính sách</button>
            <button className="btn btn-sm" onClick={() => { setDang(null); setCanhBao([]); }}>Huỷ</button>
          </div>
        </div>
      )}
      <ThuNghiem nguoi={nguoi} khach={khach} tenPhong={tenPhong} />
    </div>
  );
}

/** Thử nghiệm chính sách: chọn quy tắc mẫu + người mẫu → được sửa/xoá không, chính sách nào thắng, đi qua những cấp nào. Không ghi gì. */
function ThuNghiem({ nguoi, khach, tenPhong }: { nguoi: Nguoi[]; khach: Khach[]; tenPhong: (k: string) => string }) {
  const [hd, setHd] = useState('');
  const [dsQt, setDsQt] = useState<{ id: string; ma: string; phong_ban: string; noi_dung: string }[]>([]);
  const [qt, setQt] = useState('');
  const [ng, setNg] = useState('');
  const [kq, setKq] = useState<KetQuaThu | null>(null);
  const [loi, setLoi] = useState('');
  const [dangChay, setDangChay] = useState(false);
  return (
    <details className="card card-pad">
      <summary className="cursor-pointer font-semibold text-[13px]">Thử nghiệm chính sách</summary>
      <p className="text-[12px] text-[var(--ink-3)] mt-1 mb-3">Chọn một quy tắc mẫu và một người: xem người đó có được sửa / xoá không, chính sách nào được áp (và chính sách nào bị lấn), thay đổi đi qua những cấp nào. Không ghi gì.</p>
      <div className="grid gap-2 md:grid-cols-4 text-[12.5px]">
        <select className="field" value={hd} onChange={async (e) => { setHd(e.target.value); setQt(''); setKq(null); setDsQt(e.target.value ? await dsQuyTacThu(e.target.value) : []); }}>
          <option value="">Chọn khách…</option>
          {khach.map((k) => <option key={k.id} value={k.id}>{k.ma_khach}</option>)}
        </select>
        <select className="field" value={qt} onChange={(e) => { setQt(e.target.value); setKq(null); }} disabled={!dsQt.length}>
          <option value="">Chọn quy tắc…</option>
          {dsQt.map((q) => <option key={q.id} value={q.id}>{q.ma} · {tenPhong(q.phong_ban)} · {q.noi_dung}</option>)}
        </select>
        <select className="field" value={ng} onChange={(e) => { setNg(e.target.value); setKq(null); }}>
          <option value="">Chọn người…</option>
          {nguoi.map((n) => <option key={n.id} value={n.id}>{n.ten} ({tenPhong(n.phong)})</option>)}
        </select>
        <button className="btn btn-primary btn-sm" disabled={!qt || !ng || dangChay} onClick={async () => { setDangChay(true); setLoi(''); const r = await thuChinhSachQuyTac(qt, ng); setDangChay(false); if (r.ok) setKq(r.kq); else setLoi(r.loi); }}>{dangChay ? 'Đang xét…' : 'Thử'}</button>
      </div>
      {loi && <div className="text-[12.5px] text-[var(--red)] mt-2">{loi}</div>}
      {kq && (
        <div className="mt-3 flex flex-col gap-3 text-[12.5px]">
          <div className="text-[var(--ink-2)]">Quy tắc <b>{kq.quyTac.ma}</b> của {kq.quyTac.phong} · khách {kq.quyTac.khach}{kq.quyTac.hdHieuLuc ? '' : ' (hợp đồng chưa hiệu lực)'} — người thử: <b>{kq.nguoi.ten}</b> ({kq.nguoi.phong}{kq.nguoi.laAdmin ? ', admin' : ''})</div>
          {kq.hanhDong.map((h) => (
            <div key={h.hanh} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3">
              <div className="font-semibold mb-1">{h.hanh === 'sua' ? 'Sửa quy tắc' : h.hanh === 'xoa' ? 'Xoá quy tắc' : 'Thêm quy tắc'}</div>
              <div>{h.ketLuan}</div>
              {h.khac.length > 0 && <div className="text-[12px] text-[var(--ink-3)] mt-1">Cũng khớp nhưng không được áp: {h.khac.join(', ')}</div>}
              {h.cap.length > 0 && (
                <table className="tbl mt-2"><thead><tr><th>Cấp</th><th>Người duyệt</th><th>Ai duyệt được</th><th>Ghi chú</th></tr></thead>
                  <tbody>{h.cap.map((c, i) => <tr key={i}><td>{c.so || ''}</td><td>{c.ten}</td><td className="text-[12px]">{c.nguoi.join(', ')}</td><td className="text-[12px]">{c.ghiChu}</td></tr>)}</tbody></table>
              )}
            </div>
          ))}
        </div>
      )}
    </details>
  );
}
