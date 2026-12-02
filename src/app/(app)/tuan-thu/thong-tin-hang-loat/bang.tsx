'use client';
import { useState } from 'react';
import { luuThongTinHangLoat } from '../actions';

export type Dong = { hop_dong_id: string; ma_khach: string; trang_thai: string; group_id: string | null; ten_nhom: string | null; pm: string; email_l1: string; email_l2: string; email_l3: string; email_ke_toan: string; email_pm: string; email_high_level: string; email_cc: string; ngay_gui_bang_ke_thuc_te: string; sla_chap_nhan_thuc_te: string; sla_phan_hoi_dieu_chinh: string; sla_ky_bien_ban: string; sla_hstt: string; payment_term: string; ho_so_thanh_toan: string };

const NHOM_COT = [
  { nhom: 'Phụ trách', cot: [['pm', 'PM phụ trách']] },
  { nhom: 'Email đầu mối', cot: [['email_l1', 'Đầu mối 1'], ['email_l2', 'Đầu mối 2'], ['email_l3', 'Đầu mối 3'], ['email_ke_toan', 'Kế toán'], ['email_pm', 'PM'], ['email_high_level', 'Cấp cao'], ['email_cc', 'CC']] },
  { nhom: 'Lịch & SLA', cot: [['ngay_gui_bang_ke_thuc_te', 'Ngày gửi bảng kê'], ['sla_chap_nhan_thuc_te', 'SLA chấp nhận'], ['sla_phan_hoi_dieu_chinh', 'SLA phản hồi điều chỉnh'], ['sla_ky_bien_ban', 'SLA kỳ biên bản'], ['sla_hstt', 'SLA hồ sơ thanh toán'], ['payment_term', 'Hạn thanh toán']] },
  { nhom: 'Khác', cot: [['ho_so_thanh_toan', 'Hồ sơ thanh toán']] },
] as const;

type Khoa = keyof Dong;

/** Bảng sửa hàng loạt: mỗi dòng một khách, ô đổi màu khi đã sửa; lưu một lần cho tất cả. */
export function BangHangLoat({ ds, duocSua }: { ds: Dong[]; duocSua: boolean }) {
  const [goc] = useState(() => Object.fromEntries(ds.map((d) => [d.hop_dong_id, d])));
  const [sua, setSua] = useState<Record<string, Partial<Dong>>>({});
  const [loc, setLoc] = useState('');
  const [msg, setMsg] = useState('');
  const [dang, setDang] = useState(false);
  const soDoi = Object.keys(sua).length;
  const hien = ds.filter((d) => !loc || `${d.ma_khach} ${d.ten_nhom ?? ''} ${d.pm}`.toLowerCase().includes(loc.toLowerCase()));
  const doi = (d: Dong, k: Khoa, v: string) => setSua((s) => ({ ...s, [d.hop_dong_id]: { ...(s[d.hop_dong_id] ?? {}), [k]: v } }));
  const giaTri = (d: Dong, k: Khoa) => (sua[d.hop_dong_id]?.[k] ?? d[k] ?? '') as string;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input className="field" style={{ minWidth: 260 }} placeholder="Lọc theo mã khách, nhóm, PM..." value={loc} onChange={(e) => setLoc(e.target.value)} />
        <span className="text-[12px] text-[var(--ink-3)]">{hien.length} khách</span>
        {duocSua && soDoi > 0 && <span className="pill pill-watch">{soDoi} khách đã sửa</span>}
        <div className="ml-auto flex gap-2">
          {soDoi > 0 && <button className="btn btn-sm" onClick={() => setSua({})}>Huỷ thay đổi</button>}
          {duocSua && <button className="btn btn-sm btn-primary" disabled={dang || soDoi === 0} onClick={async () => {
            setDang(true); setMsg('');
            const thayDoi = Object.entries(sua).map(([id, truong]) => ({ group_id: goc[id]?.group_id ?? '', truong: truong as Record<string, string> })).filter((x) => x.group_id);
            const r = await luuThongTinHangLoat(thayDoi as any);
            setDang(false);
            if (r.ok) { setSua({}); setMsg(r.thongBao ?? 'Đã lưu.'); setTimeout(() => location.reload(), 600); } else setMsg(r.loi);
          }}>{dang ? 'Đang lưu…' : `Lưu ${soDoi} khách`}</button>}
        </div>
      </div>
      {msg && <div className="text-[12.5px]">{msg}</div>}
      <div className="overflow-auto rounded-[var(--r-sm)] border border-[var(--line)]" style={{ maxHeight: '70vh' }}>
        <table className="tbl text-[12px]" style={{ minWidth: 1500 }}>
          <thead>
            <tr>
              <th rowSpan={2} className="sticky left-0 bg-[var(--surface-2)]" style={{ minWidth: 160 }}>Khách</th>
              {NHOM_COT.map((g) => <th key={g.nhom} colSpan={g.cot.length} className="text-center border-l border-[var(--line)]">{g.nhom}</th>)}
            </tr>
            <tr>
              {NHOM_COT.flatMap((g) => g.cot.map(([k, ten]) => <th key={k} className="whitespace-nowrap">{ten}</th>))}
            </tr>
          </thead>
          <tbody>
            {hien.map((d) => (
              <tr key={d.hop_dong_id}>
                <td className="sticky left-0 bg-[var(--surface)]">
                  <div className="font-semibold mono">{d.ma_khach}</div>
                  <div className="text-[11px] text-[var(--ink-3)]">{d.group_id ? (d.ten_nhom ?? '') : 'Chưa gắn nhóm Master Data'}</div>
                </td>
                {NHOM_COT.flatMap((g) => g.cot.map(([k]) => (
                  <td key={k}>
                    {duocSua && d.group_id ? (
                      <input className="field" style={{ minWidth: 120, padding: '3px 6px', fontSize: 12, background: sua[d.hop_dong_id]?.[k] !== undefined ? 'var(--accent-soft)' : undefined }}
                        value={giaTri(d, k)} onChange={(e) => doi(d, k, e.target.value)} />
                    ) : <span className="text-[var(--ink-2)]">{d[k] || '—'}</span>}
                  </td>
                )))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!duocSua && <div className="text-[12px] text-[var(--ink-3)]">Bạn chỉ xem được. Sửa cần quyền admin hoặc phòng Kế toán.</div>}
    </div>
  );
}
