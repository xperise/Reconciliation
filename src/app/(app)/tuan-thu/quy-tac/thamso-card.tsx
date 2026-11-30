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

export function TheThamSo({ hdId, dang, deXuat, trangThai, nhat }: { hdId: string; dang: Record<string, any>; deXuat: Record<string, any> | null; trangThai: string; nhat: Nhat[] }) {
  const khoa = [...new Set([...Object.keys(deXuat ?? {}), ...Object.keys(dang ?? {})])];
  const [dangSua, setDangSua] = useState<string | null>(null);
  const [gia, setGia] = useState('');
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
                {!daKichHoat && <button className="btn btn-sm ml-1" onClick={() => { setDangSua(k); setGia(JSON.stringify(dang?.[k] ?? null, null, 2)); setLyDo(''); }}>Sửa</button>}
              </td>
            </tr>);
        })}</tbody>
      </table>
      {dangSua && <div className="card card-pad flex flex-col gap-2">
        <div className="text-[12px]"><b>Sửa: {NHAN[dangSua] ?? dangSua}</b> — nhập giá trị dạng JSON cho mục này. Lý do không bắt buộc; agent và người sửa đều thấy trong nhật ký.</div>
        <textarea className="field mono text-[11.5px]" rows={8} value={gia} onChange={(e) => setGia(e.target.value)} />
        <input className="field" placeholder="Lý do (không bắt buộc)" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
        <div className="flex gap-2">
          <button className="btn btn-primary btn-sm" onClick={async () => { const r = await suaThamSoDong(hdId, dangSua, gia, lyDo); if (r.ok) location.reload(); else setThongBao(r.loi); }}>Lưu thay đổi</button>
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
