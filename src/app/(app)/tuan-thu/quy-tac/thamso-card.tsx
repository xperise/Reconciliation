'use client';
import { useState } from 'react';
import { chapNhanDeXuatThamSo, suaThamSoDong } from '../actions';

type Nhat = { luc: string; duong_dan: string; gia_tri_cu: any; gia_tri_moi: any; nguon: string; ly_do: string | null; nguoi_email: string | null };
const NGUON: Record<string, string> = { agent: 'Agent đề xuất', nguoi_sua: 'Người sửa', chap_nhan_agent: 'Chấp nhận đề xuất' };
const NHAN: Record<string, string> = {
  ky: 'Kỳ bảng kê', ty_le_chiet_khau: 'Tỷ lệ chiết khấu (phẳng)', bac_chiet_khau: 'Chiết khấu theo mốc', phi_dich_vu: 'Phí dịch vụ',
  phi_ve_theo_nhom: 'Phí vé theo hành trình', tai_khoan: 'Tài khoản nhận tiền', ben_ban: 'Bên bán', ben_mua: 'Bên mua',
  han_muc_thang: 'Hạn mức tháng', dinh_muc_phong: 'Định mức tiền phòng', dia_ban_nhom_1_2: 'Địa bàn nhóm I–II', tom_tat_dieu_khoan: 'Tóm tắt điều khoản',
};

/** Hiển thị một giá trị tham số dễ đọc: số tiền theo mốc thì tách dòng, còn lại là JSON ngắn. */
function hienThi(v: any): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'number') return v.toLocaleString('vi-VN');
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && v.length && v[0] && typeof v[0] === 'object' && 'ty' in v[0]) {
    return v.map((b: any) => `${Number(b.tu).toLocaleString('vi-VN')}–${b.den == null ? 'trở lên' : Number(b.den).toLocaleString('vi-VN')} đ: ${(b.ty * 100).toLocaleString('vi-VN')}%`).join(' · ');
  }
  const s = JSON.stringify(v);
  return s.length > 180 ? s.slice(0, 180) + '…' : s;
}

type Mot = { tu: string; den: string; ty: string };
type Nhom = { ten: string; noi_dia: boolean; tu_khoa: string; phi: string };
const soTu = (x: string) => Number(String(x ?? '').replace(/[^\d.]/g, ''));

/** Bộ nhập mốc chiết khấu cho từng loại dịch vụ: từ, đến (trống = trở lên), tỷ lệ %. */
function BacSua({ dau, onDoi }: { dau: Record<string, any[]>; onDoi: (v: Record<string, any[]>) => void }) {
  const kieu = (loai: string, ten: string, ds0: any[]) => {
    const init: Mot[] = (ds0 ?? []).map((b: any) => ({ tu: String(b.tu), den: b.den == null ? '' : String(b.den), ty: String(+(b.ty * 100).toFixed(4)) }));
    return { loai, ten, init };
  };
  const cac = [kieu('khach_san', 'Khách sạn', dau?.khach_san ?? []), kieu('ve_may_bay', 'Vé máy bay', dau?.ve_may_bay ?? [])];
  const [rows, setRows] = useState<Record<string, Mot[]>>(Object.fromEntries(cac.map((c) => [c.loai, c.init])));
  const cap = (next: Record<string, Mot[]>) => {
    setRows(next);
    const out: Record<string, any[]> = {};
    for (const [loai, ds] of Object.entries(next)) if (ds.length) out[loai] = ds.map((r) => ({ tu: soTu(r.tu), den: r.den.trim() === '' ? null : soTu(r.den), ty: soTu(r.ty) / 100 })).sort((a, b) => a.tu - b.tu);
    onDoi(out);
  };
  return (
    <div className="flex flex-col gap-3">
      {cac.map((c) => (
        <div key={c.loai} className="flex flex-col gap-2 text-[12px]">
          <b>{c.ten} — mốc theo tổng giá trị tháng</b>
          {(rows[c.loai] ?? []).map((r, i) => (
            <div key={i} className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr 1fr auto' }}>
              <input className="field" placeholder="Từ (đ)" value={r.tu} onChange={(e) => cap({ ...rows, [c.loai]: rows[c.loai].map((x, j) => j === i ? { ...x, tu: e.target.value } : x) })} />
              <input className="field" placeholder="Đến (trống = trở lên)" value={r.den} onChange={(e) => cap({ ...rows, [c.loai]: rows[c.loai].map((x, j) => j === i ? { ...x, den: e.target.value } : x) })} />
              <input className="field" placeholder="Tỷ lệ %" value={r.ty} onChange={(e) => cap({ ...rows, [c.loai]: rows[c.loai].map((x, j) => j === i ? { ...x, ty: e.target.value } : x) })} />
              <button type="button" className="btn btn-sm" onClick={() => cap({ ...rows, [c.loai]: rows[c.loai].filter((_, j) => j !== i) })}>Xoá</button>
            </div>))}
          <div><button type="button" className="btn btn-sm" onClick={() => cap({ ...rows, [c.loai]: [...(rows[c.loai] ?? []), { tu: '', den: '', ty: '' }] })}>+ Thêm mốc</button></div>
        </div>))}
    </div>
  );
}

/** Bộ nhập phí vé theo nhóm hành trình: tên nhóm, nội địa, địa danh nhận diện (cách nhau dấu phẩy), phí đ/vé/lượt. */
function PhiSua({ dau, onDoi }: { dau: any[]; onDoi: (v: any[]) => void }) {
  const [rows, setRows] = useState<Nhom[]>((dau ?? []).map((x: any) => ({ ten: x.ten ?? '', noi_dia: !!x.noi_dia, tu_khoa: (x.tu_khoa ?? []).join(', '), phi: String(x.phi ?? '') })));
  const cap = (next: Nhom[]) => {
    setRows(next);
    onDoi(next.filter((r) => r.ten.trim()).map((r) => ({ ten: r.ten.trim(), ...(r.noi_dia ? { noi_dia: true } : {}), ...(!r.noi_dia && r.tu_khoa.trim() ? { tu_khoa: r.tu_khoa.split(',').map((t) => t.trim()).filter(Boolean) } : {}), phi: soTu(r.phi) })));
  };
  return (
    <div className="flex flex-col gap-2 text-[12px]">
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2" style={{ gridTemplateColumns: '1.2fr auto 1.6fr 0.8fr auto' }}>
          <input className="field" placeholder="Tên nhóm" value={r.ten} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, ten: e.target.value } : x))} />
          <label className="flex items-center gap-1"><input type="checkbox" checked={r.noi_dia} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, noi_dia: e.target.checked } : x))} /> Nội địa</label>
          <input className="field" placeholder="Địa danh nhận diện, cách nhau dấu phẩy" disabled={r.noi_dia} value={r.tu_khoa} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, tu_khoa: e.target.value } : x))} />
          <input className="field" placeholder="Phí đ/vé/lượt" value={r.phi} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, phi: e.target.value } : x))} />
          <button type="button" className="btn btn-sm" onClick={() => cap(rows.filter((_, j) => j !== i))}>Xoá</button>
        </div>))}
      <div><button type="button" className="btn btn-sm" onClick={() => cap([...rows, { ten: '', noi_dia: false, tu_khoa: '', phi: '' }])}>+ Thêm nhóm</button></div>
      <div className="text-[var(--ink-3)]">Nhóm quốc tế còn lại không cần địa danh: để trống, đặt là nhóm mặc định.</div>
    </div>
  );
}

export function TheThamSo({ hdId, dang, deXuat, trangThai, nhat }: { hdId: string; dang: Record<string, any>; deXuat: Record<string, any> | null; trangThai: string; nhat: Nhat[] }) {
  const khoa = [...new Set([...Object.keys(deXuat ?? {}), ...Object.keys(dang ?? {})])];
  const [dangSua, setDangSua] = useState<string | null>(null);
  const [gia, setGia] = useState('');
  const [giaCoCau, setGiaCoCau] = useState<any>(null);
  const [lyDo, setLyDo] = useState('');
  const [thongBao, setThongBao] = useState('');
  const daKichHoat = trangThai === 'hieu_luc';
  const suaTay = new Set(nhat.filter((x) => x.nguon === 'nguoi_sua').map((x) => x.duong_dan));
  const khac = (k: string) => JSON.stringify(dang?.[k]) !== JSON.stringify(deXuat?.[k]) && deXuat && k in deXuat;

  return (
    <div className="flex flex-col gap-3">
      {daKichHoat && <div className="text-[12px] text-[var(--ink-3)]">Hợp đồng đã kích hoạt: tham số không sửa trực tiếp. Muốn đổi, tạo đề xuất sửa đổi.</div>}
      {!daKichHoat && deXuat && <div className="flex items-center gap-2">
        <button className="btn btn-sm btn-primary" onClick={async () => { const r = await chapNhanDeXuatThamSo(hdId, 'tat_ca'); setThongBao(r.ok ? (r.thongBao ?? 'Xong.') : r.loi); location.reload(); }}>Chấp nhận tất cả đề xuất khác</button>
        {thongBao && <span className="text-[12px]">{thongBao}</span>}
      </div>}
      <table className="tbl text-[12.5px]">
        <thead><tr><th>Tham số</th><th>Đang áp dụng (bản nháp)</th><th>Agent đề xuất</th><th>Trạng thái</th><th></th></tr></thead>
        <tbody>{khoa.map((k) => {
          const diff = khac(k);
          const tt = diff ? 'Khác đề xuất' : suaTay.has(k) ? 'Đã sửa tay' : 'Khớp';
          return (
            <tr key={k}>
              <td>{NHAN[k] ?? k}</td>
              <td>{hienThi(dang?.[k])}</td>
              <td>{deXuat && k in deXuat ? hienThi(deXuat[k]) : <span className="text-[var(--ink-3)]">—</span>}</td>
              <td><span className={`pill ${diff ? 'pill-high' : suaTay.has(k) ? 'pill-watch' : 'pill-stable'}`}>{tt}</span></td>
              <td className="whitespace-nowrap">
                {!daKichHoat && diff && <button className="btn btn-sm" onClick={async () => { const r = await chapNhanDeXuatThamSo(hdId, [k]); if (r.ok) location.reload(); else setThongBao(r.loi); }}>Chấp nhận</button>}
                {!daKichHoat && <button className="btn btn-sm ml-1" onClick={() => { setDangSua(k); setGia(JSON.stringify(dang?.[k] ?? null, null, 2)); setGiaCoCau(dang?.[k]); setLyDo(''); }}>Sửa</button>}
              </td>
            </tr>);
        })}</tbody>
      </table>
      {dangSua && <div className="card card-pad flex flex-col gap-2">
        <div className="text-[12px]"><b>Sửa: {NHAN[dangSua] ?? dangSua}</b> — nhập giá trị dạng JSON cho mục này. Lý do không bắt buộc; agent và người sửa đều thấy trong nhật ký.</div>
        {dangSua === 'bac_chiet_khau' ? <BacSua dau={dang?.bac_chiet_khau ?? {}} onDoi={(v) => setGia(JSON.stringify(v))} />
          : dangSua === 'phi_ve_theo_nhom' ? <PhiSua dau={dang?.phi_ve_theo_nhom ?? []} onDoi={(v) => setGia(JSON.stringify(v))} />
          : <textarea className="field mono text-[11.5px]" rows={8} value={gia} onChange={(e) => setGia(e.target.value)} />}
        <input className="field" placeholder="Lý do (không bắt buộc)" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
        <div className="flex gap-2">
          <button className="btn btn-primary btn-sm" onClick={async () => { const v = dangSua === 'bac_chiet_khau' || dangSua === 'phi_ve_theo_nhom' ? (gia || JSON.stringify(giaCoCau ?? null)) : gia; const r = await suaThamSoDong(hdId, dangSua, v, lyDo); if (r.ok) location.reload(); else setThongBao(r.loi); }}>Lưu thay đổi</button>
          <button className="btn btn-sm" onClick={() => setDangSua(null)}>Huỷ</button>
        </div>
      </div>}
      {thongBao && !dangSua && <div className="text-[12px]">{thongBao}</div>}
      <div>
        <div className="label mb-1">Nhật ký thay đổi tham số</div>
        {nhat.length === 0 ? <div className="text-[12px] text-[var(--ink-3)]">Chưa có thay đổi.</div> : (
          <ul className="text-[12px] flex flex-col gap-1">{nhat.slice(0, 12).map((x, i) => (
            <li key={i}><span className="text-[var(--ink-3)]">{new Date(x.luc).toLocaleString('vi-VN')}</span> · {NGUON[x.nguon] ?? x.nguon} · <b>{NHAN[x.duong_dan] ?? x.duong_dan}</b>{x.nguoi_email ? ` (${x.nguoi_email})` : ''}{x.ly_do ? ` — ${x.ly_do}` : ''}</li>
          ))}</ul>)}
      </div>
    </div>
  );
}
