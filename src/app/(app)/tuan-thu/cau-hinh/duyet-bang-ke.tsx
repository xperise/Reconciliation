'use client';
import { useState } from 'react';
import { luuCauHinh, type BuocNhap, type RoleNhap } from './cau-hinh-actions';

type Phong = { key: string; ten: string };
type Nguoi = { id: string; ten: string; phong: string };
type BuocDau = { key: string; nhom: number; roleKey: string; mode: string; ketQua: string[]; nguoi?: string | null; suaDoi?: boolean; yeuCauDuyet?: boolean; chayKhi?: string };
type Cap = { cap: number; loai: 'phong' | 'nguoi'; gia: string; cach: 'any' | 'all' | 'quorum'; can: boolean; chayKhi: NonNullable<BuocNhap['chayKhi']> };

const CACH: [Cap['cach'], string][] = [['any', 'Một người bất kỳ'], ['quorum', 'Đa số'], ['all', 'Tất cả']];
const CHAY_KHI: [NonNullable<BuocNhap['chayKhi']>, string][] = [['luon', 'Luôn chạy'], ['canh_bao_chan', 'Khi có cảnh báo chặn gửi'], ['vuot_nguong', 'Khi tổng tiền vượt ngưỡng'], ['ngoai_le', 'Khi có ngoại lệ']];

/** Đổi các bước duyệt cũ thành cấp 1–3 để hiển thị theo ba bước. */
function cacTuBuoc(buoc: BuocDau[]): Cap[] {
  const nhoms = Array.from(new Set(buoc.map((b) => b.nhom))).sort((a, b) => a - b).slice(0, 3);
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

/** Duyệt bảng kê: tối đa 3 cấp, mỗi cấp chọn phòng hoặc người, cách đồng ý, cần duyệt hay chỉ nhận thông tin. */
export function DuyetBangKe({ buocDau, roles, phongs, nguoi }: { buocDau: BuocDau[]; roles: RoleNhap[]; phongs: Phong[]; nguoi: Nguoi[] }) {
  const [caps, setCaps] = useState<Cap[]>(() => cacTuBuoc(buocDau));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dang, setDang] = useState(false);
  const sua = (i: number, p: Partial<Cap>) => setCaps(caps.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const them = () => caps.length < 3 && setCaps([...caps, { cap: caps.length + 1, loai: 'phong', gia: '', cach: 'any', can: true, chayKhi: 'luon' }]);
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
    const r = await luuCauHinh({ roles, buoc });
    setDang(false);
    if (r.ok) { setMsg({ ok: true, text: 'Đã lưu chính sách duyệt bảng kê.' }); location.reload(); }
    else setMsg({ ok: false, text: r.loi.join(' ') });
  }

  return (
    <section className="card card-pad flex flex-col gap-4">
      <div>
        <h2 className="card-title mb-1">Ai duyệt bảng kê trước khi gửi khách</h2>
        <p className="text-[12px] text-[var(--ink-3)]">Mỗi cấp là một bước: duyệt theo phòng hoặc theo người cụ thể. Cấp "chỉ nhận thông tin" không chặn việc. Hiện áp dụng chung cho cả tổ chức; phạm vi riêng theo khách chưa hỗ trợ cho bước này.</p>
      </div>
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
        <button className="btn btn-sm" disabled={caps.length >= 3} onClick={them}>+ Thêm cấp (tối đa 3)</button>
        <button className="btn btn-sm btn-primary" disabled={dang} onClick={luu}>{dang ? 'Đang lưu…' : 'Lưu chính sách duyệt bảng kê'}</button>
        {msg && <span className={`text-[12.5px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</span>}
      </div>
    </section>
  );
}
