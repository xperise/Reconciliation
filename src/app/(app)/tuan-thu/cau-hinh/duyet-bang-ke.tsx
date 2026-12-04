'use client';
import { SO_CAP_TOI_DA } from '@/lib/tuan-thu/so-cap';
import { useState } from 'react';
import { luuCauHinh, luuDuyetBangKeKhach, xoaDuyetBangKeKhach, type BuocNhap, type RoleNhap } from './cau-hinh-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type BuocDau = { key: string; nhom: number; roleKey: string; mode: string; ketQua: string[]; nguoi?: string | null; suaDoi?: boolean; yeuCauDuyet?: boolean; chayKhi?: string };
type Cap = { cap: number; loai: 'phong' | 'nguoi'; gia: string; cach: 'any' | 'all' | 'quorum'; can: boolean; chayKhi: NonNullable<BuocNhap['chayKhi']> };

const CACH: [Cap['cach'], string][] = [['any', 'Một người bất kỳ'], ['quorum', 'Đa số'], ['all', 'Tất cả']];
const CHAY_KHI: [NonNullable<BuocNhap['chayKhi']>, string][] = [['luon', 'Luôn chạy'], ['canh_bao_chan', 'Khi có cảnh báo chặn gửi'], ['vuot_nguong', 'Khi tổng tiền vượt ngưỡng'], ['ngoai_le', 'Khi có ngoại lệ']];

/** Đổi các bước duyệt cũ thành cấp 1–4 để hiển thị theo từng cấp. */
function cacTuBuoc(buoc: BuocDau[]): Cap[] {
  const nhoms = Array.from(new Set(buoc.map((b) => b.nhom))).sort((a, b) => a - b).slice(0, SO_CAP_TOI_DA);
  return nhoms.map((nh, i) => {
    const b = buoc.find((x) => x.nhom === nh)!;
    return {
      cap: i + 1,
      loai: b.nguoi ? 'nguoi' : 'phong',
      gia: b.nguoi ?? b.roleKey,
      cach: (b.mode as Cap['cach']) ?? 'any',
      can: b.yeuCauDuyet !== false,
      chayKhi: (b.chayKhi as Cap['chayKhi']) ?? 'luon',
    };
  });
}

/** Duyệt bảng kê: tối đa 4 cấp, mỗi cấp chọn phòng hoặc người, cách đồng ý, cần duyệt hay chỉ nhận thông tin. */
export type BuocKhach = { hop_dong_id: string; buoc: BuocDau[] };

export function DuyetBangKe({ buocDau, roles, phongs, nguoi, khach = [], rieng = [], thieuBang = false }: { buocDau: BuocDau[]; roles: RoleNhap[]; phongs: Phong[]; nguoi: Nguoi[]; khach?: { id: string; ma_khach: string }[]; rieng?: BuocKhach[]; thieuBang?: boolean }) {
  // Phạm vi: '' = mặc định cho mọi khách; id hợp đồng = chuỗi riêng của khách đó (SQL 87)
  const [phamVi, setPhamVi] = useState('');
  const [caps, setCaps] = useState<Cap[]>(() => cacTuBuoc(buocDau));
  const coRieng = (id: string) => rieng.some((r) => r.hop_dong_id === id);
  const doiPhamVi = (id: string) => {
    setPhamVi(id); setMsg(null);
    const r = rieng.find((x) => x.hop_dong_id === id);
    setCaps(cacTuBuoc(r ? r.buoc : buocDau));
  };
  const tenKhach = (id: string) => khach.find((k) => k.id === id)?.ma_khach ?? id;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dang, setDang] = useState(false);
  const sua = (i: number, p: Partial<Cap>) => setCaps(caps.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const them = () => caps.length < SO_CAP_TOI_DA && setCaps([...caps, { cap: caps.length + 1, loai: 'phong', gia: '', cach: 'any', can: true, chayKhi: 'luon' }]);
  const bo = (i: number) => setCaps(caps.filter((_, j) => j !== i).map((c, j) => ({ ...c, cap: j + 1 })));

  async function luu() {
    setMsg(null);
    if (caps.some((c) => !c.gia)) { setMsg({ ok: false, text: 'Mỗi cấp cần chọn phòng hoặc người.' }); return; }
    if (caps.length === 0) { setMsg({ ok: false, text: 'Cần ít nhất một cấp duyệt. Bảng kê phải có người duyệt trước khi gửi khách.' }); return; }
    if (!caps[caps.length - 1].can) { setMsg({ ok: false, text: 'Cấp cuối cùng phải là cấp cần duyệt, vì sau cấp này bảng kê được gửi khách.' }); return; }
    const buoc: BuocNhap[] = caps.map((c) => {
      const nguoiChon = c.loai === 'nguoi' ? c.gia : null;
      const roleKey = c.loai === 'nguoi' ? (nguoi.find((n) => n.id === c.gia)?.phong ?? '') : c.gia;
      const coDuyet = c.can;
      return {
        key: `cap_${c.cap}`, nhom: c.cap, roleKey, che_do: c.cach,
        ketQua: coDuyet ? ['duyet', 'tra_ve', 'chan'] : ['tra_ve'],
        nguoi: nguoiChon, suaDoi: true, yeuCauDuyet: coDuyet, chayKhi: c.chayKhi,
      } as BuocNhap;
    });
    setDang(true);
    const r = phamVi ? await luuDuyetBangKeKhach(phamVi, buoc) : await luuCauHinh({ roles, buoc });
    setDang(false);
    if (r.ok) { setMsg({ ok: true, text: r.thongBao ?? 'Đã lưu chính sách duyệt bảng kê.' }); location.reload(); }
    else setMsg({ ok: false, text: r.loi.join(' ') });
  }
  async function boRieng() {
    if (!phamVi || !confirm(`Bỏ chuỗi duyệt riêng của ${tenKhach(phamVi)}? Khách sẽ theo chuỗi mặc định.`)) return;
    const r = await xoaDuyetBangKeKhach(phamVi);
    if (r.ok) location.reload(); else setMsg({ ok: false, text: r.loi.join(' ') });
  }

  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai duyệt bảng kê trước khi gửi khách</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Mỗi cấp là một bước: duyệt theo phòng hoặc theo người cụ thể. Cấp "chỉ nhận thông tin" không chặn việc. Chọn phạm vi: mặc định cho mọi khách, hoặc chuỗi riêng của một khách (khách riêng thắng mặc định). Lần chạy đã tạo giữ chuỗi lúc tạo; chỉ lần chạy mới dùng cấu hình mới.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3 text-[12.5px]">
        <label className="flex flex-col gap-1 text-[12px]">Phạm vi
          <select className="field" value={phamVi} onChange={(e) => doiPhamVi(e.target.value)}>
            <option value="">Mặc định cho tất cả khách</option>
            {khach.map((k) => <option key={k.id} value={k.id}>{k.ma_khach}{coRieng(k.id) ? ' (đang có chuỗi riêng)' : ''}</option>)}
          </select></label>
        {phamVi && !coRieng(phamVi) && <span className="text-[var(--ink-3)]">Khách này đang theo mặc định; lưu để tạo chuỗi riêng.</span>}
        {phamVi && coRieng(phamVi) && <button className="btn btn-sm" onClick={boRieng}>Bỏ chuỗi riêng</button>}
      </div>
      {rieng.length > 0 && <div className="text-[12px] text-[var(--ink-3)]">Khách có chuỗi riêng: {rieng.map((r) => tenKhach(r.hop_dong_id)).join(', ')}.</div>}
      {phamVi && thieuBang && <div className="text-[12.5px] text-[var(--red)]">Cần chạy SQL 87 (87_tuan_thu_duyet_bang_ke_theo_khach.sql) trước khi lưu chuỗi riêng.</div>}
      {caps.length === 0 && <div className="text-[12.5px] text-[var(--ink-3)]">Chưa có cấp nào. Bảng kê đi thẳng tới bước gửi.</div>}
      {caps.map((c, i) => (
        <div key={i} className="rounded-[var(--r-sm)] border border-[var(--line)] p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="font-semibold text-[12.5px]">Cấp {c.cap}</div>
            <button className="text-[12px] underline" onClick={() => bo(i)}>Bỏ cấp này</button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-[12px]">Người duyệt
              <select className="field" value={c.loai === 'nguoi' ? `nguoi:${c.gia}` : `phong:${c.gia}`} onChange={(e) => { const [l, v] = e.target.value.split(':'); sua(i, { loai: l as any, gia: v }); }}>
                <option value="">— Chọn —</option>
                <optgroup label="Theo phòng">{phongs.map((p) => <option key={p.key} value={`phong:${p.key}`}>{p.ten}</option>)}</optgroup>
                <optgroup label="Người cụ thể">{nguoi.map((n) => <option key={n.id} value={`nguoi:${n.id}`}>{n.ten} ({phongs.find((p) => p.key === n.phong)?.ten ?? ''})</option>)}</optgroup>
              </select></label>
            {c.loai === 'phong' && (
              <label className="flex flex-col gap-1 text-[12px]">Đồng ý khi
                <select className="field" value={c.cach} onChange={(e) => sua(i, { cach: e.target.value as any })}>
                  {CACH.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select></label>
            )}
            <label className="flex flex-col gap-1 text-[12px]">Chạy khi
              <select className="field" value={c.chayKhi} onChange={(e) => sua(i, { chayKhi: e.target.value as any })}>
                {CHAY_KHI.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select></label>
          </div>
          <div className="flex gap-4 text-[12.5px]">
            <label><input type="radio" checked={c.can} onChange={() => sua(i, { can: true })} /> Cần duyệt</label>
            <label><input type="radio" checked={!c.can} onChange={() => sua(i, { can: false })} /> Chỉ nhận thông tin</label>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-sm" disabled={caps.length >= SO_CAP_TOI_DA} onClick={them}>+ Thêm cấp (tối đa {SO_CAP_TOI_DA})</button>
        <button className="btn btn-sm btn-primary" disabled={dang} onClick={luu}>{dang ? 'Đang lưu…' : phamVi ? `Lưu chuỗi riêng của ${tenKhach(phamVi)}` : 'Lưu chính sách duyệt bảng kê'}</button>
        {msg && <span className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</span>}
      </div>
    </section>
  );
}
