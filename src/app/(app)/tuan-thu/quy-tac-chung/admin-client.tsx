'use client';
import { useState } from 'react';
import { Nut } from '../ui';
import { goiYQuyTacChung, luuQuyTacChung, xoaQuyTacChung, type GoiYChung, type QuyTacChungNhap } from './admin-actions';

type Phong = { key: string; ten: string };
const MUC: [string, string][] = [['chan_gui', 'Chặn gửi'], ['giai_trinh', 'Giải trình'], ['theo_doi', 'Theo dõi']];

/** Form thêm / sửa quy tắc chung (admin). */
export function FormQuyTacChung({ id, mau, phongs, nhanNut, moSan = false, sau }: {
  id?: string | null; mau?: Partial<QuyTacChungNhap>; phongs: Phong[]; nhanNut: string; moSan?: boolean; sau?: () => void;
}) {
  const [mo, setMo] = useState(moSan);
  const [x, setX] = useState<QuyTacChungNhap>({ ma: mau?.ma ?? '', phong_ban: mau?.phong_ban ?? phongs[0]?.key ?? '', noi_dung: mau?.noi_dung ?? '',
    gia_tri: mau?.gia_tri ?? '', can_cu: mau?.can_cu ?? '', muc_do: mau?.muc_do ?? 'giai_trinh' });
  const dat = (k: keyof QuyTacChungNhap) => (e: { target: { value: string } }) => setX((v) => ({ ...v, [k]: e.target.value }));
  if (!mo) return <button type="button" className="btn btn-sm" onClick={() => setMo(true)}>{nhanNut}</button>;
  return (
    <div className="card card-pad flex flex-col gap-2 text-[12px] w-full">
      <div className="grid gap-2 md:grid-cols-3">
        <label className="flex flex-col gap-1">Mã<input className="field mono" value={x.ma} onChange={dat('ma')} placeholder="KT-C01" /></label>
        <label className="flex flex-col gap-1">Phòng<select className="field" value={x.phong_ban} onChange={dat('phong_ban')}>{phongs.map((p) => <option key={p.key} value={p.key}>{p.ten}</option>)}</select></label>
        <label className="flex flex-col gap-1">Mức độ<select className="field" value={x.muc_do} onChange={dat('muc_do')}>{MUC.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      </div>
      <label className="flex flex-col gap-1">Nội dung<textarea className="field" rows={2} value={x.noi_dung} onChange={dat('noi_dung')} placeholder="Ví dụ: Chiết khấu từng dòng đúng mốc trong tham số hợp đồng" /></label>
      <div className="grid gap-2 md:grid-cols-2">
        <label className="flex flex-col gap-1">Giá trị / ngưỡng<input className="field" value={x.gia_tri ?? ''} onChange={dat('gia_tri')} placeholder="Theo tham số hợp đồng" /></label>
        <label className="flex flex-col gap-1">Căn cứ<input className="field" value={x.can_cu ?? ''} onChange={dat('can_cu')} placeholder="Quy định nội bộ, điều khoản thường gặp…" /></label>
      </div>
      <div className="flex gap-2">
        <Nut chay={() => luuQuyTacChung(id ?? null, x)} nhan="Lưu" kieu="btn-primary" sau={() => { setMo(moSan); sau?.(); }} />
        {!moSan && <button type="button" className="btn btn-sm" onClick={() => setMo(false)}>Huỷ</button>}
      </div>
    </div>
  );
}

export function XoaQuyTacChung({ id, ma }: { id: string; ma: string }) {
  return <Nut chay={() => xoaQuyTacChung(id)} nhan="Xoá" kieu="btn-danger" xacNhan={`Xoá quy tắc chung ${ma}? Agent sẽ không dùng quy tắc này khi rà soát nữa.`} />;
}

/** Agent gợi ý quy tắc chung: từ các lần chạy bảng kê gần đây hoặc theo skill của phòng. Không ghi gì cho tới khi admin bấm Thêm. */
export function GoiYChungAgent({ phongs }: { phongs: Phong[] }) {
  const [nguon, setNguon] = useState<'lan_chay' | 'skill'>('lan_chay');
  const [phong, setPhong] = useState('');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [ds, setDs] = useState<GoiYChung[] | null>(null);
  const [daXuLy, setDaXuLy] = useState<Set<number>>(new Set());
  const tenPhong = (k: string) => phongs.find((p) => p.key === k)?.ten ?? k;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2 flex-wrap items-end text-[12px]">
        <label className="flex flex-col gap-1">Dựa vào<select className="field" value={nguon} onChange={(e) => setNguon(e.target.value as any)}>
          <option value="lan_chay">Các lần chạy bảng kê gần đây (cảnh báo + kết luận rà soát)</option><option value="skill">Skill của phòng</option></select></label>
        <label className="flex flex-col gap-1">Phòng<select className="field" value={phong} onChange={(e) => setPhong(e.target.value)}>
          <option value="">Mọi phòng</option>{phongs.map((p) => <option key={p.key} value={p.key}>{p.ten}</option>)}</select></label>
        <button type="button" className="btn btn-sm btn-primary" disabled={dang} onClick={async () => {
          setDang(true); setLoi(''); setDs(null); setDaXuLy(new Set());
          try {
            const r = await goiYQuyTacChung(nguon, phong || null);
            if (r.ok) setDs(r.ds); else setLoi(r.loi);
          } catch (e) { setLoi(e instanceof Error ? e.message : String(e)); }
          setDang(false);
        }}>{dang ? 'Agent đang xem…' : 'Agent gợi ý'}</button>
      </div>
      {loi && <div className="callout callout-high text-[12px]">{loi}</div>}
      {ds && !ds.length && <p className="text-[12.5px] text-[var(--ink-3)]">Agent không có gợi ý mới.</p>}
      {ds && ds.map((g, i) => daXuLy.has(i) ? null : (
        <div key={i} className="card card-pad text-[12.5px] flex flex-col gap-2">
          <div><b className="mono">{g.ma}</b> · {tenPhong(g.phong_ban)} — {g.noi_dung}{g.gia_tri ? <> · <i>{g.gia_tri}</i></> : null}</div>
          <div className="text-[11.5px] text-[var(--ink-3)]">Vì sao: {g.ly_do}</div>
          <div className="flex gap-2 flex-wrap items-start">
            <FormQuyTacChung mau={g} phongs={phongs} nhanNut="Thêm (xem / sửa trước khi lưu)" sau={() => setDaXuLy((s) => new Set(s).add(i))} />
            <button type="button" className="btn btn-sm" onClick={() => setDaXuLy((s) => new Set(s).add(i))}>Bỏ qua</button>
          </div>
        </div>
      ))}
    </div>
  );
}
