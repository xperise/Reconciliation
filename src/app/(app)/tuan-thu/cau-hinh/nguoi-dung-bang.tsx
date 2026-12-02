'use client';
import { useState } from 'react';
import { goNguoiDungKhoiTuanThu, luuNguoiDung, taoPhongBan } from './nguoi-dung-actions';

export type NguoiDung = { id: string; email: string; ten: string; trongTuanThu: boolean; phong: string; chucVu: string; vaiTro: string };
export type PhongOpt = { key: string; ten: string };

const VAI_TRO_NHAN: Record<string, string> = { user: 'Người dùng', admin: 'Admin', ke_toan: 'Kế toán' };

/** Bảng người dùng: sửa họ tên, phòng chính, chức vụ, vai trò. Email không sửa được. */
export function NguoiDungBang({ ds, phongs, chucVuGoiY, bangTaiChucVu }: { ds: NguoiDung[]; phongs: PhongOpt[]; chucVuGoiY: string[]; bangTaiChucVu: string }) {
  const [dong, setDong] = useState<Record<string, NguoiDung>>(() => Object.fromEntries(ds.map((d) => [d.id, d])));
  const [phongList, setPhongList] = useState<PhongOpt[]>(phongs);
  const [thongBao, setThongBao] = useState<{ ok: boolean; text: string } | null>(null);
  const [dang, setDang] = useState<string | null>(null);
  const [loc, setLoc] = useState('');
  const sua = (id: string, p: Partial<NguoiDung>) => setDong((d) => ({ ...d, [id]: { ...d[id], ...p } }));
  const hien = Object.values(dong).filter((d) => !loc || `${d.ten} ${d.email} ${d.phong} ${d.chucVu}`.toLowerCase().includes(loc.toLowerCase()));

  async function luu(d: NguoiDung) {
    setDang(d.id); setThongBao(null);
    const r = await luuNguoiDung(d.id, { ten: d.ten, phong: d.phong, chucVu: d.chucVu, vaiTro: d.vaiTro });
    setDang(null);
    setThongBao(r.ok ? { ok: true, text: `Đã lưu ${d.email}.` } : { ok: false, text: r.loi });
    if (r.ok) sua(d.id, { trongTuanThu: true });
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input className="field" style={{ minWidth: 260 }} placeholder="Tìm theo tên, email, phòng, chức vụ..." value={loc} onChange={(e) => setLoc(e.target.value)} />
        <span className="text-[12px] text-[var(--ink-3)]">{hien.length} người</span>
      </div>
      {thongBao && <div className={`text-[12.5px] ${thongBao.ok ? '' : 'text-[var(--red)]'}`}>{thongBao.text}</div>}
      <datalist id="chuc-vu-goi-y">{chucVuGoiY.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="overflow-auto rounded-[var(--r-sm)] border border-[var(--line)]">
        <table className="tbl text-[12.5px]" style={{ minWidth: 980 }}>
          <thead><tr><th>Họ tên</th><th>Email</th><th>Trong Tuân thủ</th><th>Phòng ban chính</th><th>Chức vụ</th><th>Vai trò hệ thống</th><th></th></tr></thead>
          <tbody>
            {hien.map((d) => (
              <tr key={d.id} className="align-middle">
                <td><input className="field" style={{ minWidth: 160 }} value={d.ten} onChange={(e) => sua(d.id, { ten: e.target.value })} /></td>
                <td className="text-[var(--ink-2)]">{d.email}</td>
                <td>{d.trongTuanThu ? <span className="pill pill-stable">Có</span> : <span className="pill pill-ink">Chưa</span>}</td>
                <td>
                  <select className="field" value={d.phong} onChange={async (e) => {
                    if (e.target.value === '__moi__') {
                      const ten = window.prompt('Tên phòng ban mới:');
                      if (!ten) return;
                      const r = await taoPhongBan(ten);
                      if (!r.ok) { setThongBao({ ok: false, text: r.loi }); return; }
                      const key = ten.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                      setPhongList((p) => [...p.filter((x) => x.key !== key), { key, ten }]);
                      sua(d.id, { phong: key });
                      return;
                    }
                    sua(d.id, { phong: e.target.value });
                  }}>
                    <option value="">— Chọn —</option>
                    {phongList.map((p) => <option key={p.key} value={p.key}>{p.ten}</option>)}
                    <option value="__moi__">+ Phòng ban mới…</option>
                  </select>
                </td>
                <td><input className="field" list="chuc-vu-goi-y" style={{ minWidth: 140 }} value={d.chucVu} placeholder="Gõ để chọn hoặc tạo mới" onChange={(e) => sua(d.id, { chucVu: e.target.value })} /></td>
                <td>
                  <select className="field" value={d.vaiTro} onChange={(e) => sua(d.id, { vaiTro: e.target.value })}>
                    <option value="user">Người dùng</option>
                    <option value="ke_toan">Kế toán</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="whitespace-nowrap text-right">
                  <button className="btn btn-sm btn-primary" disabled={!d.phong || dang === d.id} onClick={() => luu(d)}>{dang === d.id ? 'Đang lưu…' : 'Lưu'}</button>
                  {d.trongTuanThu && <button className="btn btn-sm ml-1" onClick={async () => {
                    if (!confirm(`Gỡ ${d.email} khỏi Tuân thủ? Tài khoản Xperise không bị xoá.`)) return;
                    const r = await goNguoiDungKhoiTuanThu(d.id);
                    if (r.ok) sua(d.id, { trongTuanThu: false, phong: '', chucVu: '', vaiTro: 'user' });
                    setThongBao(r.ok ? { ok: true, text: r.thongBao ?? 'Đã gỡ.' } : { ok: false, text: r.loi });
                  }}>Gỡ</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="text-[12px] text-[var(--ink-3)]">{bangTaiChucVu}</div>
    </div>
  );
}
