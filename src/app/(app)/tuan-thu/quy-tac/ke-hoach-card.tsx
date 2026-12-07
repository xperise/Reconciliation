'use client';
import { Fragment, useState } from 'react';
import { chuGiaTri, type KeHoach, type HanhDong, type MucKeHoach } from '@/lib/tuan-thu/ke-hoach-cau-hinh';
import type { NhatKyCauHinh } from '@/lib/tuan-thu/ke-hoach-server';
import { boSuaCauHinh, datLenBeautiful, suaCauHinh } from './cau-hinh-actions';

const NHAN: Record<HanhDong, { ten: string; lop: string }> = {
  them_moi: { ten: 'Thêm mới', lop: 'pill-watch' },
  da_khop: { ten: 'Đã đúng', lop: 'pill-stable' },
  cap_nhat: { ten: 'Cập nhật (phiên bản mới)', lop: 'pill-watch' },
  xung_dot: { ten: 'Khác admin: đặt tay', lop: 'pill-critical' },
  mac_dinh: { ten: 'Theo mặc định', lop: 'pill-high' },
  giu_nguyen: { ten: 'Giữ nguyên', lop: 'pill-neutral' },
  dien_tay: { ten: 'Cần điền tay', lop: 'pill-high' },
};
const CAN_XEM: HanhDong[] = ['them_moi', 'cap_nhat', 'xung_dot', 'dien_tay', 'mac_dinh'];
const TEN_DV: Record<string, string> = { hotel: 'Khách sạn', flight: 'Vé', transport: 'Xe' };
const CACH: Record<string, [string, string][]> = {
  hotel: [['per_booking', 'mỗi booking'], ['per_room', 'mỗi phòng']], flight: [['per_ticket', 'mỗi vé'], ['per_booking', 'mỗi booking']], transport: [['per_trip', 'mỗi chuyến']],
};
const TEN_NHAT: Record<string, string> = { sua: 'Sửa tay', bo_sua: 'Bỏ sửa tay', day_beautiful: 'Đặt lên Beautiful' };
const so = (t: string) => { const x = String(t ?? '').replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.'); return x === '' ? null : Number(x); };
const soNguyen = (t: string) => { const x = String(t ?? '').replace(/[^\d-]/g, ''); return x === '' ? null : Number(x); };
const phanTram = (t: string) => { const x = String(t ?? '').replace(',', '.').replace(/[^\d.]/g, ''); return x === '' ? null : Math.round(Number(x) * 10_000) / 1_000_000; };
const hienPct = (x: any) => (x == null ? '' : String(+(Number(x) * 100).toFixed(4)));

/** Bộ nhập giá trị "Sẽ đặt" theo kiểu của dòng. Trả giá trị có cấu trúc qua onDoi. */
function BoNhap({ m, onDoi }: { m: MucKeHoach; onDoi: (v: any) => void }) {
  const [v, setV] = useState<any>(() => JSON.parse(JSON.stringify(m.gia_tri ?? m.theo_hop_dong ?? null)));
  const cap = (x: any) => { setV(x); onDoi(x); };
  const o = 'field';
  switch (m.kieu) {
    case 'tien': case 'so_ngay': case 'ngay_trong_thang':
      return <input className={`${o} max-w-[220px]`} value={v == null ? '' : m.kieu === 'tien' ? Number(v).toLocaleString('vi-VN') : String(v)} onChange={(e) => cap(soNguyen(e.target.value))}
        placeholder={m.kieu === 'tien' ? 'Số tiền (đ)' : m.kieu === 'so_ngay' ? 'Số ngày' : 'Ngày 1–31'} />;
    case 'thang': return <input type="month" className={`${o} max-w-[200px]`} value={v ?? ''} onChange={(e) => cap(e.target.value)} />;
    case 'ngay': return <input type="date" className={`${o} max-w-[200px]`} value={v ?? ''} onChange={(e) => cap(e.target.value)} />;
    case 'chon': return <select className={`${o} max-w-[320px]`} value={v ?? ''} onChange={(e) => cap(e.target.value)}>
      <option value="" disabled>Chọn…</option>{(m.lua_chon ?? []).map((x) => <option key={x.gt} value={x.gt}>{x.ten}</option>)}</select>;
    case 'phi': {
      const p = v ?? { unit: 'vnd', amount: 0, charge_basis: CACH[m.dich_vu ?? 'hotel'][0][0], vat_rate: 0.08 };
      const cachDs = CACH[m.dich_vu ?? 'hotel'];
      return <div className="grid gap-2 text-[12px]" style={{ gridTemplateColumns: 'auto 1fr 1fr 1fr' }}>
        <label className="flex flex-col gap-1">Đơn vị<select className={o} value={p.unit} onChange={(e) => cap({ ...p, unit: e.target.value, amount: 0, charge_basis: e.target.value === 'vnd' ? cachDs[0][0] : null })}>
          <option value="vnd">Đồng</option><option value="percent">% giá trị</option></select></label>
        <label className="flex flex-col gap-1">{p.unit === 'percent' ? 'Phí (%)' : 'Phí (đ)'} — đã gồm VAT phí
          <input className={o} value={p.unit === 'percent' ? hienPct(p.amount) : Number(p.amount ?? 0).toLocaleString('vi-VN')}
            onChange={(e) => cap({ ...p, amount: p.unit === 'percent' ? phanTram(e.target.value) ?? 0 : soNguyen(e.target.value) ?? 0 })} /></label>
        <label className="flex flex-col gap-1">Cách tính<select className={o} disabled={p.unit === 'percent'} value={p.charge_basis ?? ''} onChange={(e) => cap({ ...p, charge_basis: e.target.value })}>
          {p.unit === 'percent' ? <option value="">—</option> : cachDs.map(([g, t]) => <option key={g} value={g}>{t}</option>)}</select></label>
        <label className="flex flex-col gap-1">VAT phí (%)<input className={o} value={hienPct(p.vat_rate)} onChange={(e) => cap({ ...p, vat_rate: phanTram(e.target.value) ?? 0 })} /></label>
      </div>;
    }
    case 'bac': {
      const ds: any[] = Array.isArray(v) ? v : [];
      const doi = (i: number, k: string, x: any) => cap(ds.map((b, j) => (j === i ? { ...b, [k]: x } : b)));
      return <div className="flex flex-col gap-2 text-[12px]">
        {ds.map((b, i) => <div key={i} className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr 0.7fr auto' }}>
          <input className={o} placeholder="Từ (đ)" value={b.tu ?? ''} onChange={(e) => doi(i, 'tu', so(e.target.value) ?? 0)} />
          <input className={o} placeholder="Đến (trống = trở lên)" value={b.den ?? ''} onChange={(e) => doi(i, 'den', so(e.target.value))} />
          <input className={o} placeholder="Tỷ lệ %" value={hienPct(b.ty)} onChange={(e) => doi(i, 'ty', phanTram(e.target.value) ?? 0)} />
          <button type="button" className="btn btn-sm" onClick={() => cap(ds.filter((_, j) => j !== i))}>Xoá</button></div>)}
        <div><button type="button" className="btn btn-sm" onClick={() => cap([...ds, { tu: 0, den: null, ty: 0 }])}>+ Thêm bậc</button></div>
      </div>;
    }
    case 'nhom_ck': {
      const gs: any[] = Array.isArray(v) ? v : [];
      const doiNhom = (i: number, g: any) => cap(gs.map((x, j) => (j === i ? g : x)));
      return <div className="flex flex-col gap-3 text-[12px]">
        {gs.map((g, i) => (
          <div key={i} className="rounded-[var(--r-sm)] border border-[var(--line)] p-2 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <b>Nhóm {i + 1}</b>
              {(['hotel', 'flight', 'transport'] as const).map((s) => <label key={s} className="flex items-center gap-1">
                <input type="checkbox" checked={g.services.includes(s)} onChange={(e) => {
                  const sv = e.target.checked ? [...g.services, s] : g.services.filter((x: string) => x !== s);
                  doiNhom(i, { ...g, services: sv, tiers: g.tiers.map((t: any) => ({ ...t, rates: Object.fromEntries(sv.map((x: string) => [x, t.rates?.[x] ?? 0])) })) });
                }} /> {TEN_DV[s]}</label>)}
              <label className="flex items-center gap-1">VAT CK nội địa % <input className={`${o} w-16`} value={hienPct(g.vat_domestic)} onChange={(e) => doiNhom(i, { ...g, vat_domestic: phanTram(e.target.value) ?? 0 })} /></label>
              <label className="flex items-center gap-1">quốc tế % <input className={`${o} w-16`} value={hienPct(g.vat_international)} onChange={(e) => doiNhom(i, { ...g, vat_international: phanTram(e.target.value) ?? 0 })} /></label>
              <span className="flex-1" />
              <button type="button" className="btn btn-sm" onClick={() => cap(gs.filter((_, j) => j !== i))}>Xoá nhóm</button>
            </div>
            {g.tiers.length === 0 && <div className="text-[var(--ink-3)]">Không chiết khấu (đã xác nhận 0%).</div>}
            {g.tiers.map((t: any, j: number) => (
              <div key={j} className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1">Chi tiêu kỳ từ (đ) <input className={`${o} w-40`} value={Number(t.from ?? 0).toLocaleString('vi-VN')} onChange={(e) => doiNhom(i, { ...g, tiers: g.tiers.map((x: any, k: number) => (k === j ? { ...x, from: soNguyen(e.target.value) ?? 0 } : x)) })} /></label>
                {g.services.map((s: string) => <label key={s} className="flex items-center gap-1">{TEN_DV[s]} % <input className={`${o} w-16`} value={hienPct(t.rates?.[s])}
                  onChange={(e) => doiNhom(i, { ...g, tiers: g.tiers.map((x: any, k: number) => (k === j ? { ...x, rates: { ...x.rates, [s]: phanTram(e.target.value) ?? 0 } } : x)) })} /></label>)}
                <button type="button" className="btn btn-sm" onClick={() => doiNhom(i, { ...g, tiers: g.tiers.filter((_: any, k: number) => k !== j) })}>Xoá bậc</button>
              </div>))}
            <div><button type="button" className="btn btn-sm" onClick={() => doiNhom(i, { ...g, tiers: [...g.tiers, { from: g.tiers.length ? Number(g.tiers[g.tiers.length - 1].from) + 1 : 0, rates: Object.fromEntries(g.services.map((s: string) => [s, 0])) }] })}>+ Thêm bậc</button></div>
          </div>))}
        <div><button type="button" className="btn btn-sm" onClick={() => cap([...gs, { services: [], vat_domestic: 0.08, vat_international: 0, tiers: [] }])}>+ Thêm nhóm</button></div>
        <div className="text-[var(--ink-3)]">Mốc là tổng chi tiêu trong một kỳ bảng kê của các dịch vụ trong nhóm, gồm cả mốc. Bậc tăng dần. Mỗi dịch vụ thuộc tối đa một nhóm; nhóm không có bậc = không chiết khấu.</div>
      </div>;
    }
    default: return <input className={o} value={v ?? ''} onChange={(e) => cap(e.target.value)} />;
  }
}

/**
 * Cấu hình Admin và Beautiful (Quy trình A). Hiện tại: đọc từ Admin và Beautiful. Sẽ đặt: tham số máy mới nhất, sửa tay được (ghi log).
 * Nút "Đặt lên Beautiful" thêm phiên bản phí / chiết khấu / kỳ & hoá đơn mới; Admin chưa nối lệnh ghi nên đặt tay.
 */
export function KeHoachCauHinh({ hdId, kh, lienKet, loiAdmin, loiBt, duocSua, duocDay, daKichHoat, coBang, nhat }: {
  hdId: string; kh: KeHoach; lienKet: boolean; loiAdmin?: string | null; loiBt?: string | null;
  duocSua: boolean; duocDay: boolean; daKichHoat: boolean; coBang: boolean; nhat: NhatKyCauHinh[];
}) {
  const [loc, setLoc] = useState<'can' | 'tat'>('can');
  const [dangSua, setDangSua] = useState<string | null>(null);
  const [giaMoi, setGiaMoi] = useState<any>(null);
  const [lyDo, setLyDo] = useState('');
  const [tb, setTb] = useState<{ ok: boolean; chu: string } | null>(null);
  const [ban, setBan] = useState(false);
  const coDay = !!(kh.day.ky || kh.day.gia_phi);
  const ds = loc === 'can' ? kh.muc.filter((m) => CAN_XEM.includes(m.hanh_dong) || m.sua || (m.khoa === 'bt.hieu_luc_tu' && coDay)) : kh.muc;
  const chay = async (fn: () => Promise<{ ok: boolean; thongBao?: string; loi?: string }>) => {
    setBan(true); setTb(null);
    const r: any = await fn();
    setBan(false);
    setTb(r.ok ? { ok: true, chu: r.thongBao ?? 'Xong.' } : { ok: false, chu: r.loi });
    if (r.ok) { setDangSua(null); location.reload(); }
  };
  const gui = kh.day;
  const phanGui = [gui.gia_phi?.fees ? `phí (${gui.gia_phi.fees.length} dòng)` : null, gui.gia_phi?.rebate_groups ? `chiết khấu (${gui.gia_phi.rebate_groups.length} nhóm)` : null, gui.ky ? 'kỳ & hoá đơn' : null].filter(Boolean);
  const ngayGui = (gui.gia_phi?.effective_from ?? gui.ky?.effective_from ?? '').split('-').reverse().join('/');
  return (
    <div className="card card-pad mt-4" id="ke-hoach-cau-hinh">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-[15px] font-semibold">Cấu hình Admin và Beautiful</h3>
        <span className="pill pill-neutral">Quy trình A</span>
      </div>
      <div className="callout callout-accent text-[12.5px] mt-3">
        <b>Hiện tại</b> đọc từ Admin (Corporate API) và Beautiful (điều khoản doanh nghiệp: kỳ & hoá đơn, phí, chiết khấu).
        <b> Sẽ đặt</b> lấy từ tham số máy mới nhất; người có quyền sửa trực tiếp từng dòng, mọi lần sửa đều ghi nhật ký.
        Beautiful chỉ thêm phiên bản mới theo ngày áp dụng, phiên bản cũ giữ nguyên để tính lại kỳ trước. Admin chưa nối lệnh ghi: dòng Admin khác hiện tại thì đặt tay trên admin.
      </div>
      {!lienKet && <div className="callout callout-high text-[12px] mt-2">Hợp đồng chưa liên kết corporate_id nên chưa đọc được cấu hình hiện tại: mọi trường hiện “Trống”. Điền corporate_id ở tab Khách & pháp nhân.</div>}
      {loiAdmin && <div className="callout callout-high text-[12px] mt-2">Không đọc được Admin: {loiAdmin}</div>}
      {loiBt && <div className="callout callout-high text-[12px] mt-2">Không đọc được Beautiful: {loiBt}</div>}
      {!coBang && <div className="callout callout-high text-[12px] mt-2">Cần chạy SQL 100 (100_tuan_thu_cau_hinh_beautiful.sql) để sửa tay và đặt cấu hình.</div>}

      <div className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 mt-3 text-[12.5px] flex flex-col gap-2">
        {coDay ? <div>Sẽ thêm lên Beautiful: <b>{phanGui.join(', ')}</b>, áp dụng từ <b>{ngayGui}</b>.</div>
          : <div className="text-[var(--ink-2)]">Beautiful đã đúng với cột Sẽ đặt: không có gì cần đặt.</div>}
        {gui.loi.length > 0 && <ul className="m-0 pl-4 text-[var(--critical,#b42318)]">{gui.loi.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        {coDay && !daKichHoat && <div className="text-[var(--ink-3)]">Hợp đồng chưa kích hoạt: kích hoạt rồi mới đặt được. Có thể sửa trước cột Sẽ đặt.</div>}
        {coDay && !duocDay && <div className="text-[var(--ink-3)]">Chỉ admin, người có quyền quản trị hoặc kích hoạt hợp đồng được đặt cấu hình.</div>}
        <div className="flex flex-wrap gap-2 items-center">
          <button className="btn btn-sm btn-primary" disabled={ban || !coDay || !daKichHoat || !duocDay || !coBang || gui.loi.length > 0}
            onClick={() => { if (confirm(`Thêm lên Beautiful: ${phanGui.join(', ')}, áp dụng từ ${ngayGui}?\nBeautiful không cho sửa hay xoá phiên bản đã thêm.`)) chay(() => datLenBeautiful(hdId)); }}>
            {ban ? 'Đang gửi…' : 'Đặt lên Beautiful'}</button>
          <button className="btn btn-sm" disabled title="Lệnh ghi admin chưa thử trên staging">Đặt lên Admin (chưa làm)</button>
        </div>
      </div>
      {tb && <div className={`text-[12px] mt-2 ${tb.ok ? '' : 'text-[var(--critical,#b42318)]'}`}>{tb.chu}</div>}

      <div className="flex flex-wrap items-center gap-2 mt-3 text-[12px]">
        {(Object.keys(NHAN) as HanhDong[]).filter((k) => kh.dem[k]).map((k) => <span key={k} className={`pill ${NHAN[k].lop}`}>{kh.dem[k]} {NHAN[k].ten.toLowerCase()}</span>)}
        {kh.muc.some((m) => m.sua) && <span className="pill pill-watch">{kh.muc.filter((m) => m.sua).length} đã sửa tay</span>}
        <span className="flex-1" />
        <button className={`btn btn-sm ${loc === 'can' ? 'btn-primary' : ''}`} onClick={() => setLoc('can')}>Cần xem</button>
        <button className={`btn btn-sm ${loc === 'tat' ? 'btn-primary' : ''}`} onClick={() => setLoc('tat')}>Tất cả {kh.muc.length} trường</button>
      </div>
      <div className="overflow-x-auto mt-2">
        <table className="tbl text-[12.5px]">
          <thead><tr><th>Nơi</th><th>Trường</th><th>Hiện tại</th><th>Sẽ đặt</th><th>Hành động</th><th></th></tr></thead>
          <tbody>
            {ds.map((m) => (
              <Fragment key={m.khoa}>
                <tr className="align-top">
                  <td className="whitespace-nowrap"><b>{m.noi}</b><div className="text-[11.5px] text-[var(--ink-3)]">{m.nhom}</div></td>
                  <td>{m.truong}{m.ghi_chu && <div className="text-[11.5px] text-[var(--ink-3)] mt-0.5">{m.ghi_chu}</div>}</td>
                  <td className={m.hien_tai === 'Trống' ? 'text-[var(--ink-3)]' : ''}>{m.hien_tai}</td>
                  <td>{m.se_dat}
                    {m.sua && <div className="text-[11.5px] text-[var(--ink-3)] mt-0.5">Sửa tay: {m.sua.nguoi_email ?? '—'}, {new Date(m.sua.luc).toLocaleString('vi-VN')}{m.sua.ly_do ? ` — ${m.sua.ly_do}` : ''}. Theo hợp đồng: {m.theo_hop_dong_chu}</div>}
                  </td>
                  <td>{m.khoa === 'bt.hieu_luc_tu' ? <span className="pill pill-neutral whitespace-nowrap">Ngày áp dụng</span> : <span className={`pill ${NHAN[m.hanh_dong].lop} whitespace-nowrap`}>{NHAN[m.hanh_dong].ten}</span>}</td>
                  <td className="whitespace-nowrap text-right">
                    {duocSua && coBang && <button className="btn btn-sm" onClick={() => { setDangSua(m.khoa); setGiaMoi(m.gia_tri ?? m.theo_hop_dong ?? null); setLyDo(''); setTb(null); }}>Sửa</button>}
                    {duocSua && coBang && m.sua && <button className="btn btn-sm ml-1" disabled={ban} onClick={() => { if (confirm('Bỏ giá trị sửa tay, quay về giá trị theo hợp đồng?')) chay(() => boSuaCauHinh(hdId, m.khoa)); }}>Bỏ sửa</button>}
                  </td>
                </tr>
                {dangSua === m.khoa && <tr><td colSpan={6}>
                  <div className="flex flex-col gap-2 py-1">
                    <div className="text-[12px]"><b>Sửa “Sẽ đặt”: {m.noi} · {m.truong}</b> <span className="text-[var(--ink-3)]">· theo hợp đồng: {m.theo_hop_dong_chu}</span></div>
                    <BoNhap m={m} onDoi={setGiaMoi} />
                    <input className="field" placeholder="Lý do (không bắt buộc)" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
                    <div className="flex gap-2">
                      <button className="btn btn-sm btn-primary" disabled={ban} onClick={() => chay(() => suaCauHinh(hdId, m.khoa, JSON.stringify(giaMoi ?? null), lyDo))}>Lưu</button>
                      <button className="btn btn-sm" onClick={() => setDangSua(null)}>Huỷ</button>
                    </div>
                  </div>
                </td></tr>}
              </Fragment>
            ))}
            {!ds.length && <tr><td colSpan={6} className="text-[var(--ink-3)]">Không có trường nào cần xem: mọi thứ đã đúng hoặc giữ nguyên.</td></tr>}
          </tbody>
        </table>
      </div>
      <details className="text-[12px] mt-3">
        <summary className="cursor-pointer text-[var(--ink-2)]">Nhật ký sửa và đặt cấu hình ({nhat.length})</summary>
        <div className="mt-2">{nhat.length === 0 ? <div className="text-[var(--ink-3)]">Chưa có.</div> : (
          <ul className="flex flex-col gap-1">{nhat.map((x, i) => {
            const m = kh.muc.find((y) => y.khoa === x.khoa);
            return <li key={i}>
              <span className="text-[var(--ink-3)]">{new Date(x.luc).toLocaleString('vi-VN')}</span> · {TEN_NHAT[x.loai] ?? x.loai}
              {x.loai === 'day_beautiful' ? <> · <b>{x.khoa === 'ky' ? 'Kỳ & hoá đơn' : 'Phí / chiết khấu'}</b> · {x.thanh_cong ? <span className="pill pill-stable">Thành công</span> : <span className="pill pill-critical">Lỗi: {x.ket_qua?.loi ?? ''}</span>}</>
                : <> · <b>{m ? `${m.noi} · ${m.truong}` : x.khoa}</b>{x.loai === 'sua' && m ? `: ${chuGiaTri(m.kieu, x.gia_tri_cu, m.lua_chon)} → ${chuGiaTri(m.kieu, x.gia_tri_moi, m.lua_chon)}` : ''}</>}
              {x.nguoi_email ? ` (${x.nguoi_email})` : ''}{x.ly_do ? ` — ${x.ly_do}` : ''}
            </li>;
          })}</ul>)}</div>
      </details>
    </div>
  );
}

