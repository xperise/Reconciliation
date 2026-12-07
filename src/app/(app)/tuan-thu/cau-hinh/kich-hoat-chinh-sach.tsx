'use client';
import { useState } from 'react';
import { themChinhSachKichHoat, xoaChinhSachKichHoat } from './chinh-sach-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type Khach = { id: string; ma_khach: string };
type Dong = { id: string; hop_dong_id: string | null; nguoi_loai: 'phong' | 'nguoi'; nguoi_gia_tri: string };

/** Tab Kích hoạt hợp đồng: ai được bấm kích hoạt, mặc định hoặc riêng từng khách. */
export function KichHoatChinhSach({ ds, phongs, nguoi, khach }: { ds: Dong[]; phongs: Phong[]; nguoi: Nguoi[]; khach: Khach[] }) {
  const [hd, setHd] = useState('');
  const [loai, setLoai] = useState<'phong' | 'nguoi'>('phong');
  const [gt, setGt] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ten = (c: Dong) => c.nguoi_loai === 'phong' ? `Phòng ${phongs.find((p) => p.key === c.nguoi_gia_tri)?.ten ?? c.nguoi_gia_tri}` : (nguoi.find((n) => n.id === c.nguoi_gia_tri)?.ten ?? c.nguoi_gia_tri);
  const phamVi = (c: Dong) => c.hop_dong_id ? (khach.find((k) => k.id === c.hop_dong_id)?.ma_khach ?? 'khách') : 'Mặc định: tất cả khách';
  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai được kích hoạt hợp đồng</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Chọn phòng hoặc người. Có chính sách riêng cho khách thì theo chính sách riêng; không có thì theo mặc định; không có gì thì theo quyền cũ (phòng có cờ kích hoạt, người có quyền kích hoạt; vẫn trống thì CEO). Admin luôn kích hoạt được. Agent đọc xong hợp đồng thì báo (chuông + email) đúng những người / phòng này.</p>
      </div>
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {ds.length === 0 ? <div className="text-[12.5px] text-[var(--ink-3)]">Chưa có chính sách kích hoạt riêng.</div> : (
        <table className="tbl text-[12.5px]"><thead><tr><th>Áp dụng cho</th><th>Được kích hoạt</th><th></th></tr></thead>
          <tbody>{ds.map((c) => (
            <tr key={c.id}><td>{phamVi(c)}</td><td>{ten(c)}</td>
              <td className="text-right"><button className="btn btn-sm" onClick={async () => { if (!confirm('Gỡ quyền kích hoạt này?')) return; const r = await xoaChinhSachKichHoat(c.id); if (r.ok) location.reload(); else setMsg({ ok: false, text: r.loi }); }}>Gỡ</button></td></tr>
          ))}</tbody></table>
      )}
      <div className="grid gap-3 md:grid-cols-4 items-end">
        <label className="flex flex-col gap-1 text-[12px]">Áp dụng cho
          <select className="field" value={hd} onChange={(e) => setHd(e.target.value)}>
            <option value="">Mặc định: tất cả khách</option>
            {khach.map((k) => <option key={k.id} value={k.id}>Chỉ khách {k.ma_khach}</option>)}
          </select></label>
        <label className="flex flex-col gap-1 text-[12px]">Loại
          <select className="field" value={loai} onChange={(e) => { setLoai(e.target.value as any); setGt(''); }}>
            <option value="phong">Một phòng</option><option value="nguoi">Người cụ thể</option>
          </select></label>
        <label className="flex flex-col gap-1 text-[12px]">Chọn
          <select className="field" value={gt} onChange={(e) => setGt(e.target.value)}>
            <option value="">— Chọn —</option>
            {loai === 'phong' ? phongs.map((p) => <option key={p.key} value={p.key}>{p.ten}</option>) : nguoi.map((n) => <option key={n.id} value={n.id}>{n.ten}</option>)}
          </select></label>
        <button className="btn btn-sm btn-primary" disabled={!gt} onClick={async () => { const r = await themChinhSachKichHoat(hd || null, loai, gt); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã thêm.') : r.loi }); if (r.ok) location.reload(); }}>Thêm</button>
      </div>
    </section>
  );
}
