'use client';
import { useState } from 'react';
import { luuQuyenQuyTac } from './cau-hinh-actions';
import { SAU_NHAN, TRUONG_QUY_TAC, type QuyenQuyTac } from '@/lib/tuan-thu/quyen-quy-tac';

/** Cấu hình ai sửa/xoá được quy tắc, sửa được trường nào, sau kích hoạt thì sao, và phòng nào được sửa thêm. */
export function QuyenQuyTacEditor({ roles, dau }: { roles: { key: string; ten: string }[]; dau: QuyenQuyTac[] }) {
  const [rows, setRows] = useState<QuyenQuyTac[]>(dau);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dang, setDang] = useState(false);
  const sua = (pb: string, p: Partial<QuyenQuyTac>) => setRows(rows.map((r) => r.phong_ban === pb ? { ...r, ...p } : r));
  const bat = (pb: string, k: 'truong_sua' | 'phong_khac_sua', v: string) => {
    const r = rows.find((x) => x.phong_ban === pb)!;
    sua(pb, { [k]: r[k].includes(v) ? r[k].filter((x) => x !== v) : [...r[k], v] } as any);
  };
  return (
    <section className="card card-pad mt-6">
      <h2 className="card-title mb-1">Quyền sửa và xoá quy tắc</h2>
      <p className="text-[12px] text-[var(--ink-2)] mb-3">Trước khi kích hoạt, ai có quyền trên hợp đồng sửa được. Sau khi kích hoạt, áp dụng các thiết lập dưới đây. Admin theo ô ở cuối.</p>
      <table className="tbl text-[12.5px]">
        <thead><tr><th>Phòng sở hữu quy tắc</th><th>Được sửa</th><th>Được xoá</th><th>Trường được sửa</th><th>Sau kích hoạt</th><th>Phòng khác được sửa</th></tr></thead>
        <tbody>{roles.map((ro) => {
          const r = rows.find((x) => x.phong_ban === ro.key) ?? { phong_ban: ro.key, cho_sua: true, cho_xoa: true, truong_sua: ['noi_dung', 'gia_tri', 'can_cu'], sau_kich_hoat: 'tu_do', phong_khac_sua: [], admin_tat_ca: true } as QuyenQuyTac;
          if (!rows.find((x) => x.phong_ban === ro.key)) setRows((x) => [...x, r]);
          return (
            <tr key={ro.key}>
              <td className="font-semibold">{ro.ten}</td>
              <td><input type="checkbox" checked={r.cho_sua} onChange={(e) => sua(ro.key, { cho_sua: e.target.checked })} /></td>
              <td><input type="checkbox" checked={r.cho_xoa} onChange={(e) => sua(ro.key, { cho_xoa: e.target.checked })} /></td>
              <td className="flex flex-col gap-1">{TRUONG_QUY_TAC.map((t) => <label key={t.key}><input type="checkbox" checked={r.truong_sua.includes(t.key)} onChange={() => bat(ro.key, 'truong_sua', t.key)} /> {t.ten}</label>)}</td>
              <td><select className="field" value={r.sau_kich_hoat} onChange={(e) => sua(ro.key, { sau_kich_hoat: e.target.value as any })}>
                {(Object.keys(SAU_NHAN) as (keyof typeof SAU_NHAN)[]).map((k) => <option key={k} value={k}>{SAU_NHAN[k]}</option>)}</select></td>
              <td className="flex flex-col gap-1">{roles.filter((x) => x.key !== ro.key).map((x) => <label key={x.key}><input type="checkbox" checked={r.phong_khac_sua.includes(x.key)} onChange={() => bat(ro.key, 'phong_khac_sua', x.key)} /> {x.ten}</label>)}</td>
            </tr>);
        })}</tbody>
      </table>
      <div className="mt-3 flex items-center gap-3 text-[12.5px]">
        <label><input type="checkbox" checked={rows[0]?.admin_tat_ca ?? true} onChange={(e) => setRows(rows.map((r) => ({ ...r, admin_tat_ca: e.target.checked })))} /> Admin sửa và xoá được mọi quy tắc của mọi phòng</label>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button className="btn btn-primary" disabled={dang} onClick={async () => { setDang(true); setMsg(null); const kq = await luuQuyenQuyTac(rows); setDang(false); setMsg(kq.ok ? { ok: true, text: kq.thongBao ?? 'Đã lưu.' } : { ok: false, text: kq.loi.join(' ') }); }}>Lưu quyền quy tắc</button>
        {msg && <span className={`text-[13px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</span>}
      </div>
    </section>
  );
}
