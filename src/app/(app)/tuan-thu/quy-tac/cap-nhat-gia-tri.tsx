'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { capNhatGiaTriTheoThamSo } from '../actions';

/** Nút viết lại Giá trị của quy tắc theo tham số máy hiện tại (bản nháp). */
export function CapNhatGiaTri({ hopDongId, quyTacId }: { hopDongId: string; quyTacId: string | null }) {
  const [tb, setTb] = useState(''); const [dang, setDang] = useState(false);
  const router = useRouter();
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" className="btn btn-sm" disabled={dang} onClick={async () => {
        setDang(true);
        const r = await capNhatGiaTriTheoThamSo(hopDongId, quyTacId);
        setDang(false);
        setTb(r.ok ? (r.thongBao ?? 'Đã cập nhật.') : r.loi);
        if (r.ok) router.refresh();
      }}>{dang ? 'Đang cập nhật…' : 'Cập nhật giá trị theo tham số'}</button>
      {tb && <span className="text-[11px]">{tb}</span>}
    </span>
  );
}
