'use client';
import { ngungKyHopDong } from '../actions';

/** Nút ngưng ký hợp đồng (admin): hỏi lý do rồi chuyển hợp đồng sang "Hết hiệu lực". Không xoá dữ liệu. */
export function NgungKyNut({ id, maKhach }: { id: string; maKhach: string }) {
  return (
    <button className="btn btn-sm" onClick={async () => {
      const ly = window.prompt(`Ngưng ký với ${maKhach}? Nhập lý do (dữ liệu vẫn được giữ):`);
      if (!ly) return;
      const r = await ngungKyHopDong(id, ly);
      if (r.ok) location.reload(); else alert(r.loi);
    }}>Ngưng ký</button>
  );
}
