'use client';
import { useState } from 'react';
import { deXuatAgentChung, guiLaiDeXuatAgentChung, quyetDinhDeXuatAgent, suaAgentChungTrucTiep } from './chung-actions';

export type MucAgentChung = { ma: string; ten: string; mo_ta: string; phien_ban: number; noi_dung: string; quyen: 'admin' | 'truc_tiep' | 'de_xuat' | null; lichSu: { phien_ban: number; ly_do: string | null; luc: string }[] };
export type DeXuat = { id: number; ma: string; noi_dung_moi: string; ly_do: string; phong_ban: string; nguoi_email: string | null; luc: string; trangThai: string; capCho: number; tongCap: number; lyDoDuyet: string; choToi: boolean; capTruoc: number | null; laCuaToi: boolean };

const TEN_PHONG: Record<string, string> = { ke_toan: 'Kế toán', demand: 'Demand', supply: 'Supply', ceo: 'CEO', admin: 'Admin' };

/** Agent dùng chung: xem skill, lịch sử, đề xuất sửa (nếu được phân quyền), admin sửa trực tiếp hoặc duyệt đề xuất. */
export function AgentChungPanel({ items, dangCho }: { items: MucAgentChung[]; dangCho: DeXuat[] }) {
  const [thongBao, setThongBao] = useState('');
  const [loi, setLoi] = useState('');
  const bao = (kq: { ok: boolean; thongBao?: string; loi?: string }) => { if (kq.ok) { setThongBao(kq.thongBao ?? 'Xong.'); setLoi(''); location.reload(); } else { setLoi(kq.loi ?? 'Lỗi'); setThongBao(''); } };
  return (
    <div className="flex flex-col gap-4">
      {(thongBao || loi) && <div className={`callout text-[12.5px] ${loi ? 'callout-high' : ''}`}>{loi || thongBao}</div>}
      {items.map((m) => <AgentCard key={m.ma} m={m} bao={bao} />)}
      <section className="card card-pad">
        <h2 className="card-title mb-2">Đề xuất đang chờ duyệt / trả về</h2>
        {dangCho.length === 0 ? <p className="empty">Không có đề xuất chờ duyệt.</p> : dangCho.map((d) => (
          <DeXuatRow key={d.id} d={d} bao={bao} />))}
      </section>
    </div>
  );
}

/** Danh sách đề xuất agent chung kèm nút quyết định / gửi lại — dùng ở Việc của tôi. */
export function DsDeXuatAgent({ ds }: { ds: DeXuat[] }) {
  const [thongBao, setThongBao] = useState('');
  const [loi, setLoi] = useState('');
  const bao = (kq: { ok: boolean; thongBao?: string; loi?: string }) => { if (kq.ok) { setThongBao(kq.thongBao ?? 'Xong.'); setLoi(''); location.reload(); } else { setLoi(kq.loi ?? 'Lỗi'); setThongBao(''); } };
  return (
    <div>
      {(thongBao || loi) && <div className={`callout text-[12.5px] mb-2 ${loi ? 'callout-high' : ''}`}>{loi || thongBao}</div>}
      {ds.map((d) => <DeXuatRow key={d.id} d={d} bao={bao} />)}
    </div>
  );
}

function AgentCard({ m, bao }: { m: MucAgentChung; bao: (k: any) => void }) {
  const [sua, setSua] = useState(m.noi_dung);
  const [lyDo, setLyDo] = useState('');
  const [dangSua, setDangSua] = useState(false);
  const [dexuat, setDexuat] = useState('');
  const [lyDoDx, setLyDoDx] = useState('');
  return (
    <section className="card card-pad">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[260px]">
          <h2 className="card-title">{m.ten} <span className="text-[12px] text-[var(--ink-3)]">· phiên bản v{m.phien_ban}</span></h2>
          <div className="text-[12.5px] text-[var(--ink-2)]">{m.mo_ta}</div>
        </div>
        <span className="pill pill-ink">{m.quyen === 'admin' ? 'Bạn là admin' : m.quyen === 'truc_tiep' ? 'Được sửa trực tiếp, không cần duyệt' : m.quyen === 'de_xuat' ? 'Được đề xuất sửa' : 'Chỉ xem'}</span>
      </div>

      {!dangSua && <pre className="mt-3 whitespace-pre-wrap text-[12.5px] bg-[var(--surface-2)] rounded-[var(--r-sm)] p-3">{m.noi_dung}</pre>}

      {(m.quyen === 'admin' || m.quyen === 'truc_tiep') && !dangSua && <div className="mt-2"><button className="btn btn-sm" onClick={() => setDangSua(true)}>Sửa trực tiếp (thành phiên bản mới)</button></div>}
      {(m.quyen === 'admin' || m.quyen === 'truc_tiep') && dangSua && (
        <div className="mt-3 flex flex-col gap-2">
          <textarea className="field text-[12.5px]" rows={8} value={sua} onChange={(e) => setSua(e.target.value)} />
          <input className="field" placeholder="Lý do thay đổi" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
          <div className="flex gap-2"><button className="btn btn-primary btn-sm" onClick={async () => bao(await suaAgentChungTrucTiep(m.ma, sua, lyDo))}>Lưu phiên bản mới</button><button className="btn btn-sm" onClick={() => setDangSua(false)}>Huỷ</button></div>
        </div>
      )}

      {m.quyen === 'de_xuat' && (
        <div className="mt-3 flex flex-col gap-2">
          <div className="text-[12px] font-semibold">Đề xuất sửa (admin duyệt rồi mới thành phiên bản mới)</div>
          <textarea className="field text-[12.5px]" rows={6} placeholder="Nội dung chỉ dẫn đề xuất" value={dexuat} onChange={(e) => setDexuat(e.target.value)} />
          <input className="field" placeholder="Lý do đề xuất" value={lyDoDx} onChange={(e) => setLyDoDx(e.target.value)} />
          <div><button className="btn btn-primary btn-sm" onClick={async () => bao(await deXuatAgentChung(m.ma, dexuat, lyDoDx))}>Gửi đề xuất</button></div>
        </div>
      )}

      <details className="mt-3"><summary className="text-[12px] cursor-pointer">Lịch sử phiên bản ({m.lichSu.length})</summary>
        <table className="tbl mt-2"><thead><tr><th>Bản</th><th>Lúc</th><th>Lý do</th></tr></thead>
          <tbody>{m.lichSu.map((x) => <tr key={x.phien_ban}><td>v{x.phien_ban}</td><td className="text-xs">{new Date(x.luc).toLocaleString('vi-VN')}</td><td className="text-[12px]">{x.ly_do ?? ''}</td></tr>)}</tbody></table>
      </details>
    </section>
  );
}

function DeXuatRow({ d, bao }: { d: DeXuat; bao: (k: any) => void }) {
  const [lyDo, setLyDo] = useState('');
  const [noiDung, setNoiDung] = useState(d.noi_dung_moi);
  const [dangGui, setDangGui] = useState(false);
  const chay = async (f: () => Promise<any>) => { setDangGui(true); try { bao(await f()); } finally { setDangGui(false); } };
  const can = (msg: string) => { if (!lyDo.trim()) { bao({ ok: false, loi: msg }); return false; } return true; };
  return (
    <div className="border-t border-[var(--line)] py-3 flex flex-col gap-2">
      <div className="text-[12px] text-[var(--ink-3)]">{d.ma} · {TEN_PHONG[d.phong_ban] ?? d.phong_ban} · {d.nguoi_email} · {new Date(d.luc).toLocaleString('vi-VN')}
        {' · '}{d.trangThai === 'tra_ve' ? <span className="pill pill-watch">Trả về người đề xuất</span> : d.tongCap > 0 ? <span className="pill pill-neutral">Chờ cấp {d.capCho}/{d.tongCap}</span> : <span className="pill pill-neutral">Chờ admin</span>}</div>
      <div className="text-[12.5px]"><b>Lý do:</b> {d.ly_do}</div>
      {d.trangThai === 'tra_ve' && d.lyDoDuyet && <div className="callout text-[12.5px]"><b>Lý do trả về:</b> {d.lyDoDuyet}</div>}
      {!(d.trangThai === 'tra_ve' && d.laCuaToi) && <pre className="whitespace-pre-wrap text-[12px] bg-[var(--surface-2)] rounded-[var(--r-sm)] p-2">{d.noi_dung_moi}</pre>}
      {d.trangThai === 'tra_ve' && d.laCuaToi && <div className="flex flex-col gap-2">
        <textarea className="field text-[12.5px]" rows={6} value={noiDung} onChange={(e) => setNoiDung(e.target.value)} />
        <input className="field" placeholder="Ghi chú khi gửi lại (đã sửa gì)" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
        <div><button className="btn btn-primary btn-sm" disabled={dangGui} onClick={() => chay(() => guiLaiDeXuatAgentChung(d.id, noiDung, lyDo))}>Sửa và gửi lại</button></div>
      </div>}
      {d.choToi && <div className="flex gap-2 flex-wrap items-center">
        <input className="field" placeholder="Ghi chú khi duyệt; bắt buộc khi từ chối / trả về" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
        <button className="btn btn-primary btn-sm" disabled={dangGui} onClick={() => chay(() => quyetDinhDeXuatAgent(d.id, 'dong_y', lyDo))}>{d.tongCap > 0 && d.capCho < d.tongCap ? `Đồng ý cấp ${d.capCho}` : 'Duyệt thành phiên bản mới'}</button>
        <button className="btn btn-sm" disabled={dangGui} onClick={() => can('Ghi lý do từ chối.') && chay(() => quyetDinhDeXuatAgent(d.id, 'tu_choi', lyDo))}>Từ chối</button>
        {d.capTruoc != null && <button className="btn btn-sm" disabled={dangGui} onClick={() => can('Ghi lý do trả về.') && chay(() => quyetDinhDeXuatAgent(d.id, 'tra_ve', lyDo, 'cap_truoc'))}>Trả về cấp {d.capTruoc}</button>}
        <button className="btn btn-sm" disabled={dangGui} onClick={() => can('Ghi lý do trả về.') && chay(() => quyetDinhDeXuatAgent(d.id, 'tra_ve', lyDo, 'nguoi_de_xuat'))}>Trả về người đề xuất</button>
      </div>}
    </div>
  );
}
