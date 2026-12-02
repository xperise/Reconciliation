'use client';
import { useState } from 'react';
import type { KeHoach, HanhDong } from '@/lib/tuan-thu/ke-hoach-cau-hinh';

const NHAN: Record<HanhDong, { ten: string; lop: string }> = {
  them_moi: { ten: 'Thêm mới', lop: 'pill-watch' },
  da_khop: { ten: 'Đã đúng', lop: 'pill-stable' },
  xung_dot: { ten: 'Xung đột: không ghi đè', lop: 'pill-critical' },
  mac_dinh: { ten: 'Theo mặc định', lop: 'pill-high' },
  giu_nguyen: { ten: 'Giữ nguyên', lop: 'pill-neutral' },
  dien_tay: { ten: 'Cần điền tay', lop: 'pill-high' },
};
const CAN_XU_LY: HanhDong[] = ['xung_dot', 'dien_tay', 'mac_dinh'];

/**
 * Kế hoạch cấu hình Admin và Sheet (Quy trình A). Chế độ xem trước: không ghi gì.
 * Cho người kiểm tra thấy từng trường sẽ được đặt thế nào và tải file Excel để dán vào bản sao sheet.
 */
export function KeHoachCauHinh({ hdId, kh, lienKet, loiAdmin, loiSheet }: { hdId: string; kh: KeHoach; lienKet: boolean; loiAdmin?: string | null; loiSheet?: string | null }) {
  const [loc, setLoc] = useState<'can' | 'tat'>('can');
  const ds = loc === 'can' ? kh.muc.filter((m) => CAN_XU_LY.includes(m.hanh_dong) || m.hanh_dong === 'them_moi') : kh.muc;
  return (
    <div className="card card-pad mt-4" id="ke-hoach-cau-hinh">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-[15px] font-semibold">Cấu hình Admin và Sheet</h3>
        <span className="pill pill-neutral">Quy trình A · chế độ xem trước</span>
        <span className="flex-1" />
        <a className="btn btn-sm" href={`/api/tuan-thu/ke-hoach-cau-hinh?hd=${hdId}`}>Tải file Excel để thử trên bản sao sheet</a>
      </div>
      <div className="callout callout-accent text-[12.5px] mt-3">
        Hệ thống <b>chưa ghi gì</b> lên Admin hay Google Sheet. Bảng dưới cho thấy từng trường sẽ được đặt thế nào khi cấu hình tự động.
        Quy tắc an toàn: chỉ thêm vào chỗ đang trống; chỗ đang có giá trị khác là <b>Xung đột</b> và không bao giờ bị ghi đè;
        bậc rebate ghi vào gói riêng của khách, không sửa gói mặc định nhiều khách dùng chung.
      </div>
      {!lienKet && <div className="callout callout-high text-[12px] mt-2">Hợp đồng chưa liên kết corporate_id nên chưa đọc được cấu hình hiện tại: mọi trường hiện “Trống”. Điền corporate_id ở phần thông tin hợp đồng để so đúng.</div>}
      {loiAdmin && <div className="callout callout-high text-[12px] mt-2">Không đọc được Admin: {loiAdmin}</div>}
      {loiSheet && <div className="callout callout-high text-[12px] mt-2">Không đọc được Sheet: {loiSheet}</div>}
      <div className="flex flex-wrap items-center gap-2 mt-3 text-[12px]">
        {(Object.keys(NHAN) as HanhDong[]).filter((k) => kh.dem[k]).map((k) => <span key={k} className={`pill ${NHAN[k].lop}`}>{kh.dem[k]} {NHAN[k].ten.toLowerCase()}</span>)}
        <span className="flex-1" />
        <button className={`btn btn-sm ${loc === 'can' ? 'btn-primary' : ''}`} onClick={() => setLoc('can')}>Cần xem</button>
        <button className={`btn btn-sm ${loc === 'tat' ? 'btn-primary' : ''}`} onClick={() => setLoc('tat')}>Tất cả {kh.muc.length} trường</button>
      </div>
      <div className="overflow-x-auto mt-2">
        <table className="tbl text-[12.5px]">
          <thead><tr><th>Nơi</th><th>Trường</th><th>Hiện tại</th><th>Sẽ đặt</th><th>Hành động</th></tr></thead>
          <tbody>
            {ds.map((m, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap"><b>{m.noi}</b><div className="text-[11.5px] text-[var(--ink-3)]">{m.nhom}</div></td>
                <td>{m.truong}{m.ghi_chu && <div className="text-[11.5px] text-[var(--ink-3)] mt-0.5">{m.ghi_chu}</div>}</td>
                <td className={m.hien_tai === 'Trống' ? 'text-[var(--ink-3)]' : ''}>{m.hien_tai}</td>
                <td>{m.se_dat}</td>
                <td><span className={`pill ${NHAN[m.hanh_dong].lop} whitespace-nowrap`}>{NHAN[m.hanh_dong].ten}</span></td>
              </tr>
            ))}
            {!ds.length && <tr><td colSpan={5} className="text-[var(--ink-3)]">Không có trường nào cần xem: mọi thứ đã đúng hoặc giữ nguyên.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-[11.5px] text-[var(--ink-3)] mt-2">
        Dòng mới cho sheet: statement {kh.dong_sheet.statement.length}, rebate {kh.dong_sheet.rebate.length}, transportation_rebate {kh.dong_sheet.transportation_rebate.length}, statement_date {kh.dong_sheet.statement_date.length} (tab đã có dòng của khách thì không tạo dòng mới).
      </p>
    </div>
  );
}
