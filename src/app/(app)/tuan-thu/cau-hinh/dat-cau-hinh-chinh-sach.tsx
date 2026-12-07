'use client';
import { useState } from 'react';
import { themChinhSachDatCauHinh, xoaChinhSachDatCauHinh } from './chinh-sach-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type Khach = { id: string; ma_khach: string };
type Dong = { id: string; noi: 'beautiful' | 'admin'; hop_dong_id: string | null; nguoi_loai: 'phong' | 'nguoi'; nguoi_gia_tri: string };
const TEN_NOI = { beautiful: 'Beautiful', admin: 'Admin' };

/** Ai được bấm "Đặt lên Beautiful" / "Đặt lên Admin" ở trang hợp đồng: mặc định hoặc riêng từng khách. */
export function DatCauHinhChinhSach({ ds, phongs, nguoi, khach, thieuBang }: { ds: Dong[]; phongs: Phong[]; nguoi: Nguoi[]; khach: Khach[]; thieuBang: boolean }) {
  const [noi, setNoi] = useState<'beautiful' | 'admin' | 'ca_hai'>('ca_hai');
  const [hd, setHd] = useState('');
  const [loai, setLoai] = useState<'phong' | 'nguoi'>('phong');
  const [gt, setGt] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ten = (c: Dong) => c.nguoi_loai === 'phong' ? `Phòng ${phongs.find((p) => p.key === c.nguoi_gia_tri)?.ten ?? c.nguoi_gia_tri}` : (nguoi.find((n) => n.id === c.nguoi_gia_tri)?.ten ?? c.nguoi_gia_tri);
  const phamVi = (c: Dong) => c.hop_dong_id ? `Chỉ khách ${khach.find((k) => k.id === c.hop_dong_id)?.ma_khach ?? '?'}` : 'Mặc định: tất cả khách';
  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai được đặt cấu hình lên Beautiful / Admin</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Người được bấm nút “Đặt lên Beautiful” và “Đặt lên Admin” ở khối Cấu hình Admin và Beautiful của từng hợp đồng (mỗi lần bấm chỉ đặt cho đúng công ty đó). Có chính sách riêng cho khách thì theo chính sách riêng; không có thì theo mặc định; nơi chưa có chính sách nào thì chỉ admin và người có quyền quản trị. Admin luôn bấm được.</p>
      </div>
      {thieuBang && <div className="callout callout-high text-[12px]">Cần chạy SQL 101 (101_tuan_thu_ai_dat_cau_hinh.sql). Trước khi chạy: chỉ admin và người có quyền quản trị được đặt.</div>}
      {msg && <div className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
      {ds.length === 0 ? <div className="text-[12.5px] text-[var(--ink-3)]">Chưa có chính sách: chỉ admin và người có quyền quản trị được đặt.</div> : (
        <table className="tbl text-[12.5px]"><thead><tr><th>Nút</th><th>Áp dụng cho</th><th>Được bấm</th><th></th></tr></thead>
          <tbody>{[...ds].sort((a, b) => a.noi.localeCompare(b.noi)).map((c) => (
            <tr key={c.id}><td>Đặt lên {TEN_NOI[c.noi]}</td><td>{phamVi(c)}</td><td>{ten(c)}</td>
              <td className="text-right"><button className="btn btn-sm" onClick={async () => { if (!confirm('Gỡ quyền này?')) return; const r = await xoaChinhSachDatCauHinh(c.id); if (r.ok) location.reload(); else setMsg({ ok: false, text: r.loi }); }}>Gỡ</button></td></tr>
          ))}</tbody></table>
      )}
      <div className="grid gap-3 md:grid-cols-5 items-end">
        <label className="flex flex-col gap-1 text-[12px]">Nút
          <select className="field" value={noi} onChange={(e) => setNoi(e.target.value as any)}>
            <option value="ca_hai">Cả Beautiful và Admin</option><option value="beautiful">Đặt lên Beautiful</option><option value="admin">Đặt lên Admin</option>
          </select></label>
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
        <button className="btn btn-sm btn-primary" disabled={!gt || thieuBang} onClick={async () => { const r = await themChinhSachDatCauHinh(noi, hd || null, loai, gt); setMsg({ ok: r.ok, text: r.ok ? (r.thongBao ?? 'Đã thêm.') : r.loi }); if (r.ok) location.reload(); }}>Thêm</button>
      </div>
    </section>
  );
}
