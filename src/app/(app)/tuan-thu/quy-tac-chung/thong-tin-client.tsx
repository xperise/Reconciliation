'use client';
import { useState } from 'react';
import { Nut } from '../ui';
import { chonDoiChieuChung, luuThongTinChung } from './thong-tin-actions';

type Dong = { duong_dan: string; ten: string; gia_tri: string; goiY?: string; goiYSo?: number };

/** Admin sửa bộ thông tin chung: giá trị trống = không đối chiếu trường đó. Thêm được tham số dùng chung khác theo đường dẫn. */
export function ThongTinChungForm({ ds, sua }: { ds: Dong[]; sua: boolean }) {
  const [rows, setRows] = useState<Dong[]>(ds);
  const set = (i: number, p: Partial<Dong>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div className="flex flex-col gap-2 text-[12.5px]">
      <div className="overflow-auto">
        <table className="tbl"><thead><tr><th>Trường</th><th>Đường dẫn tham số</th><th style={{ minWidth: 260 }}>Giá trị chung</th><th>Gợi ý (phổ biến nhất)</th>{sua && <th></th>}</tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}>
              <td>{sua ? <input className="field !py-1" value={r.ten} onChange={(e) => set(i, { ten: e.target.value })} /> : r.ten}</td>
              <td className="mono text-[11.5px]">{sua ? <input className="field !py-1 mono" value={r.duong_dan} onChange={(e) => set(i, { duong_dan: e.target.value.trim() })} placeholder="vd. ben_ban.mst" /> : r.duong_dan}</td>
              <td>{sua ? <input className="field !py-1 w-full" value={r.gia_tri} onChange={(e) => set(i, { gia_tri: e.target.value })} placeholder="Trống = không đối chiếu" /> : (r.gia_tri || '—')}</td>
              <td className="text-[11.5px]">{r.goiY ? <>{r.goiY} <span className="text-[var(--ink-3)]">({r.goiYSo} khách)</span>
                {sua && r.goiY !== r.gia_tri && <button type="button" className="btn btn-sm ml-1" onClick={() => set(i, { gia_tri: r.goiY! })}>Dùng</button>}</> : '—'}</td>
              {sua && <td><button type="button" className="btn btn-sm" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Bỏ</button></td>}
            </tr>))}
          </tbody></table>
      </div>
      {sua && <div className="flex gap-2">
        <button type="button" className="btn btn-sm" onClick={() => setRows([...rows, { duong_dan: '', ten: '', gia_tri: '' }])}>+ Thêm trường</button>
        <Nut kieu="btn-primary" nhan="Lưu thông tin chung" chay={() => luuThongTinChung(rows.filter((r) => r.duong_dan).map(({ duong_dan, ten, gia_tri }) => ({ duong_dan, ten, gia_tri })))} />
      </div>}
    </div>
  );
}

/** Chọn cho một trường khác giá trị chung trên trang hợp đồng. */
export function ChonDoiChieu({ hopDongId, duongDan, banNhap }: { hopDongId: string; duongDan: string; banNhap: boolean }) {
  const [khac, setKhac] = useState<string | null>(null);
  return (
    <div className="flex gap-1 flex-wrap items-start">
      {banNhap && <Nut kieu="btn-primary" nhan="Dùng giá trị chung" chay={() => chonDoiChieuChung(hopDongId, duongDan, 'chung')} />}
      <Nut nhan="Giữ giá trị hợp đồng" chay={() => chonDoiChieuChung(hopDongId, duongDan, 'rieng')} />
      {banNhap && (khac === null
        ? <button type="button" className="btn btn-sm" onClick={() => setKhac('')}>Nhập giá trị khác</button>
        : <span className="inline-flex gap-1"><input className="field !py-1 text-[12px]" value={khac} onChange={(e) => setKhac(e.target.value)} placeholder="Giá trị" />
            <Nut nhan="Ghi" sau={(k) => { if (k.ok) setKhac(null); }} chay={() => chonDoiChieuChung(hopDongId, duongDan, 'khac', khac)} /></span>)}
    </div>
  );
}
