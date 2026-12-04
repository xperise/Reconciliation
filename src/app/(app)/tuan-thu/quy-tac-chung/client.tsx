'use client';
import { DS_CAP } from '@/lib/tuan-thu/so-cap';
import { useState } from 'react';
import { Nut } from '../ui';
import { deXuatQuyTacChung, duyetQuyTacChung, guiLaiQuyTacChung, luuChinhSachQuyTacChung, xuLyCanhBaoChung } from './actions';
import type { LoaiThayDoiChung } from '@/lib/tuan-thu/quy-tac-chung';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string };
type Cap = { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean };
export type MauDeXuat = { ma: string; phong_ban: string; nhom?: string | null; noi_dung: string; gia_tri?: string | null; can_cu?: string | null; cach_kiem?: string | null; muc_do?: string | null };

const TEN_LOAI: Record<LoaiThayDoiChung, string> = { them: 'Thêm quy tắc chung', sua: 'Sửa nội dung', sua_nho: 'Sửa nhỏ (không đổi nghĩa)', bo: 'Bỏ quy tắc chung' };
const MUC_DO: [string, string][] = [['chan_gui', 'Chặn gửi'], ['giai_trinh', 'Giải trình'], ['theo_doi', 'Theo dõi']];
const CACH_KIEM: [string, string][] = [['tu_dong', 'Tự động'], ['head_xem', 'Head xem'], ['gd2', 'Giai đoạn 2']];
const CACH: [Cap['cach'], string][] = [['any', 'Một người bất kỳ'], ['majority', 'Đa số'], ['all', 'Tất cả']];

/**
 * Form đề xuất. `loai` cố định khi mở từ một quy tắc (sửa / sửa nhỏ / bỏ / nâng từ quy tắc riêng);
 * thêm mới thì người dùng nhập mã. Chỉ chọn được phòng của mình (admin chọn mọi phòng).
 */
export function DeXuatChung({ loai, mau, phongs, phongDuoc, nhanNut, tuQuyTacId, khachCo }: {
  loai: LoaiThayDoiChung; mau?: MauDeXuat; phongs: Phong[]; phongDuoc: string[]; nhanNut: string; tuQuyTacId?: string; khachCo?: number;
}) {
  const [mo, setMo] = useState(false);
  const [f, setF] = useState<MauDeXuat & { ly_do: string }>({
    ma: mau?.ma ?? '', phong_ban: mau?.phong_ban ?? phongDuoc[0] ?? '', nhom: mau?.nhom ?? '', noi_dung: mau?.noi_dung ?? '', gia_tri: mau?.gia_tri ?? '',
    can_cu: mau?.can_cu ?? '', cach_kiem: mau?.cach_kiem ?? 'head_xem', muc_do: mau?.muc_do ?? 'giai_trinh', ly_do: '',
  });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  if (!phongDuoc.length) return null;
  if (!mo) return <button type="button" className={`btn btn-sm ${loai === 'them' && !mau ? 'btn-primary' : ''}`} onClick={() => setMo(true)}>{nhanNut}</button>;
  const coDinh = loai !== 'them' || !!tuQuyTacId;
  return (
    <div className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-2 text-[12.5px] min-w-[280px]">
      <div className="font-semibold">{TEN_LOAI[loai]}{khachCo ? ` · đang có ở ${khachCo} khách` : ''}</div>
      <div className="grid gap-2 md:grid-cols-3">
        <label className="flex flex-col gap-1"><span className="label">Mã</span>
          <input className="field" value={f.ma} disabled={coDinh} onChange={(e) => set({ ma: e.target.value.toUpperCase() })} placeholder="VD: KT-12" /></label>
        <label className="flex flex-col gap-1"><span className="label">Phòng</span>
          <select className="field" value={f.phong_ban} disabled={coDinh} onChange={(e) => set({ phong_ban: e.target.value })}>
            {phongs.filter((p) => phongDuoc.includes(p.key) || p.key === f.phong_ban).map((p) => <option key={p.key} value={p.key}>{p.ten}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Nhóm</span><input className="field" value={f.nhom ?? ''} disabled={loai === 'bo'} onChange={(e) => set({ nhom: e.target.value })} /></label>
      </div>
      {loai !== 'bo' && <>
        <label className="flex flex-col gap-1"><span className="label">Nội dung</span><textarea className="field" rows={2} value={f.noi_dung} onChange={(e) => set({ noi_dung: e.target.value })} /></label>
        <div className="grid gap-2 md:grid-cols-2">
          <label className="flex flex-col gap-1"><span className="label">Giá trị / ngưỡng</span><input className="field" value={f.gia_tri ?? ''} onChange={(e) => set({ gia_tri: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Căn cứ</span><input className="field" value={f.can_cu ?? ''} onChange={(e) => set({ can_cu: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Cách kiểm</span>
            <select className="field" value={f.cach_kiem ?? 'head_xem'} onChange={(e) => set({ cach_kiem: e.target.value })}>{CACH_KIEM.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span className="label">Mức độ</span>
            <select className="field" value={f.muc_do ?? 'giai_trinh'} onChange={(e) => set({ muc_do: e.target.value })}>{MUC_DO.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        </div>
      </>}
      {loai === 'bo' && <p className="text-[var(--ink-3)]">Khách đang kế thừa quy tắc này sẽ được giữ lại dưới dạng quy tắc riêng và phòng được báo để xem lại.</p>}
      <label className="flex flex-col gap-1"><span className="label">Lý do đề xuất</span><input className="field" value={f.ly_do} onChange={(e) => set({ ly_do: e.target.value })} /></label>
      <div className="flex gap-2">
        <Nut kieu="btn-primary" nhan="Gửi đề xuất" sau={() => setMo(false)} chay={() => deXuatQuyTacChung({ loai, ma: f.ma, phong_ban: f.phong_ban, nhom: f.nhom ?? '', noi_dung: f.noi_dung, gia_tri: f.gia_tri ?? '', can_cu: f.can_cu ?? '', cach_kiem: f.cach_kiem ?? '', muc_do: f.muc_do ?? '', ly_do: f.ly_do, tu_quy_tac_id: tuQuyTacId ?? null })} />
        <button type="button" className="btn btn-sm" onClick={() => setMo(false)}>Huỷ</button>
      </div>
    </div>
  );
}

export function DuyetChung({ id, capTruoc }: { id: string; capTruoc?: number | null }) {
  const [y, setY] = useState('');
  return (
    <div className="flex flex-col gap-1">
      <input className="field !py-1 text-[12px]" placeholder="Ý kiến (bắt buộc khi không đồng ý / trả về)" value={y} onChange={(e) => setY(e.target.value)} />
      <div className="flex gap-1 flex-wrap">
        <Nut kieu="btn-primary" nhan="Đồng ý" chay={() => duyetQuyTacChung(id, 'dong_y', y)} />
        <Nut nhan="Không đồng ý" chay={() => duyetQuyTacChung(id, 'khong_dong_y', y)} />
        {capTruoc ? <Nut nhan={`Trả về cấp ${capTruoc}`} chay={() => duyetQuyTacChung(id, 'tra_ve', y, 'cap_truoc')} /> : null}
        <Nut nhan="Trả về người đề xuất" chay={() => duyetQuyTacChung(id, 'tra_ve', y, 'nguoi_de_xuat')} />
      </div>
    </div>
  );
}

/** Người đề xuất sửa đề xuất bị trả về rồi gửi lại (duyệt lại từ cấp đầu). */
export function GuiLaiChung({ id, bo, mau }: { id: string; bo: boolean; mau: { noi_dung?: string | null; gia_tri?: string | null; can_cu?: string | null; ly_do?: string | null } }) {
  const [mo, setMo] = useState(false);
  const [f, setF] = useState({ noi_dung: mau.noi_dung ?? '', gia_tri: mau.gia_tri ?? '', can_cu: mau.can_cu ?? '', ly_do: mau.ly_do ?? '' });
  if (!mo) return <button type="button" className="btn btn-sm btn-primary" onClick={() => setMo(true)}>Sửa và gửi lại</button>;
  return (
    <div className="flex flex-col gap-1 text-[12px] min-w-[240px]">
      {!bo && <>
        <textarea className="field" rows={2} placeholder="Nội dung" value={f.noi_dung} onChange={(e) => setF({ ...f, noi_dung: e.target.value })} />
        <input className="field !py-1" placeholder="Giá trị / ngưỡng" value={f.gia_tri} onChange={(e) => setF({ ...f, gia_tri: e.target.value })} />
        <input className="field !py-1" placeholder="Căn cứ" value={f.can_cu} onChange={(e) => setF({ ...f, can_cu: e.target.value })} />
      </>}
      <input className="field !py-1" placeholder="Lý do đề xuất" value={f.ly_do} onChange={(e) => setF({ ...f, ly_do: e.target.value })} />
      <div className="flex gap-1">
        <Nut kieu="btn-primary" nhan="Gửi lại" sau={() => setMo(false)} chay={() => guiLaiQuyTacChung(id, f)} />
        <button type="button" className="btn btn-sm" onClick={() => setMo(false)}>Huỷ</button>
      </div>
    </div>
  );
}

/** Phòng sở hữu chọn gộp quy tắc của khách vào bản chung, hoặc giữ bản riêng. */
export function XuLyCanhBao({ quyTacId, boChung }: { quyTacId: string; boChung: boolean }) {
  return (
    <div className="flex gap-1 flex-wrap">
      {!boChung && <Nut kieu="btn-primary" nhan="Gộp vào bản chung" xacNhan="Quy tắc của khách sẽ dùng nội dung bản chung (giữ căn cứ của hợp đồng). Tiếp tục?" chay={() => xuLyCanhBaoChung(quyTacId, 'gop')} />}
      <Nut nhan={boChung ? 'Đã xem, giữ riêng' : 'Giữ riêng'} chay={() => xuLyCanhBaoChung(quyTacId, 'giu_rieng')} />
    </div>
  );
}

type SuaTT = { loai: 'phong' | 'nguoi'; gia_tri: string };
export type ChinhSachChungDong = { loai: LoaiThayDoiChung; daCauHinh: boolean; canDuyet: boolean; cap: Cap[]; suaTrucTiep: SuaTT[] };

/** Chính sách theo loại thay đổi: cần duyệt hay không, các cấp (tối đa 4), người được sửa trực tiếp. Chưa cấu hình = cần admin duyệt. */
export function ChinhSachChung({ ds, phongs, nguoi, thieuSql89 }: { ds: ChinhSachChungDong[]; phongs: Phong[]; nguoi: Nguoi[]; thieuSql89?: boolean }) {
  const [rows, setRows] = useState(ds);
  const sua = (i: number, p: Partial<ChinhSachChungDong>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const suaCap = (i: number, so: number, p: Partial<Cap> | null) => {
    const r = rows[i];
    let cap = r.cap.filter((c) => p !== null || c.so !== so);
    if (p) cap = cap.some((c) => c.so === so) ? cap.map((c) => (c.so === so ? { ...c, ...p } : c)) : [...cap, { so, loai: 'phong', gia_tri: '', cach: 'any', can: true, ...p } as Cap];
    sua(i, { cap: cap.sort((a, b) => a.so - b.so).map((c, k) => ({ ...c, so: k + 1 })) });
  };
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <div key={r.loai} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-2 text-[12.5px]">
          <div className="flex items-center gap-3 flex-wrap">
            <b>{TEN_LOAI[r.loai]}</b>
            {!r.daCauHinh && <span className="pill pill-neutral">Chưa cấu hình: cần admin duyệt</span>}
            <label className="flex items-center gap-2 ml-auto"><input type="checkbox" checked={r.canDuyet} onChange={(e) => sua(i, { canDuyet: e.target.checked })} /> Cần duyệt</label>
          </div>
          {r.canDuyet && DS_CAP.slice(0, r.cap.length + 1).map((so) => {
            const c = r.cap.find((x) => x.so === so);
            return (
              <div key={so} className="grid gap-2 md:grid-cols-4 items-center">
                <div className="font-semibold">Cấp {so}</div>
                <select className="field" value={c ? `${c.loai}:${c.gia_tri}` : ''} onChange={(e) => { const [l, v] = e.target.value.split(':'); suaCap(i, so, l ? { loai: l as Cap['loai'], gia_tri: v } : null); }}>
                  <option value="">{so === 1 ? '— Không có cấp: admin duyệt —' : '— Không có cấp này —'}</option>
                  <optgroup label="Theo phòng">{phongs.map((p) => <option key={p.key} value={`phong:${p.key}`}>{p.ten}</option>)}</optgroup>
                  <optgroup label="Người cụ thể">{nguoi.map((n) => <option key={n.id} value={`nguoi:${n.id}`}>{n.ten}</option>)}</optgroup>
                </select>
                {c?.loai === 'phong' ? <select className="field" value={c.cach} onChange={(e) => suaCap(i, so, { cach: e.target.value as Cap['cach'] })}>{CACH.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select> : <span />}
                {c && <label className="flex items-center gap-2"><input type="checkbox" checked={c.can} onChange={(e) => suaCap(i, so, { can: e.target.checked })} /> Cần duyệt (bỏ = chỉ nhận thông tin)</label>}
              </div>
            );
          })}
          {!r.canDuyet && <p className="text-[var(--ink-3)]">Không cần duyệt: đề xuất có hiệu lực ngay, vẫn ghi phiên bản và nhật ký.</p>}
          {r.canDuyet && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="label">Người được sửa trực tiếp (không qua duyệt, vẫn chỉ trong phòng của mình):</span>
                {r.suaTrucTiep.map((x, k) => (
                  <span key={`${x.loai}:${x.gia_tri}`} className="pill pill-neutral">
                    {x.loai === 'phong' ? `Phòng ${phongs.find((p) => p.key === x.gia_tri)?.ten ?? x.gia_tri}` : nguoi.find((m) => m.id === x.gia_tri)?.ten ?? x.gia_tri}
                    <button type="button" className="ml-1" aria-label="Bỏ" onClick={() => sua(i, { suaTrucTiep: r.suaTrucTiep.filter((_, j) => j !== k) })}>×</button>
                  </span>
                ))}
                {!r.suaTrucTiep.length && <span className="text-[var(--ink-3)]">chưa có ai</span>}
              </div>
              <select className="field max-w-[320px]" value="" disabled={thieuSql89} onChange={(e) => { const [l, v] = e.target.value.split(':'); if (l && !r.suaTrucTiep.some((x) => x.loai === l && x.gia_tri === v)) sua(i, { suaTrucTiep: [...r.suaTrucTiep, { loai: l as SuaTT['loai'], gia_tri: v }] }); }}>
                <option value="">{thieuSql89 ? 'Cần chạy SQL 89 để đặt người sửa trực tiếp' : '+ Thêm phòng hoặc người'}</option>
                <optgroup label="Theo phòng">{phongs.map((p) => <option key={p.key} value={`phong:${p.key}`}>{p.ten}</option>)}</optgroup>
                <optgroup label="Người cụ thể">{nguoi.map((m) => <option key={m.id} value={`nguoi:${m.id}`}>{m.ten}</option>)}</optgroup>
              </select>
            </div>
          )}
          <div><Nut kieu="btn-primary" nhan={`Lưu "${TEN_LOAI[r.loai]}"`} chay={() => luuChinhSachQuyTacChung(r.loai, r.canDuyet, r.cap, r.suaTrucTiep)} /></div>
        </div>
      ))}
    </div>
  );
}
