'use client';
import { useState } from 'react';
import { FormHanhDong, Nut } from '../ui';
import { deXuatSuaDoi, duyetSuaDoi, guiLaiSuaDoi } from '../actions';
import type { PhongBan } from '@/lib/tuan-thu/types';

type QT = { ma: string; noi_dung: string; gia_tri: string | null; phong_ban: string };
type Bac = { tu: string; den: string; ty: string };  // tu, den: đồng (den trống = không giới hạn); ty: %

/** Editor nhiều mốc chiết khấu: mỗi mốc có từ, đến (trống = trở lên) và tỷ lệ %. Xuất ra JSON cho máy chủ. */
function BacEditor({ ten, dau, onChange }: { ten: string; dau: Bac[]; onChange: (b: Bac[]) => void }) {
  const [rows, setRows] = useState<Bac[]>(dau);
  const cap = (r: Bac[]) => { setRows(r); onChange(r); };
  return (
    <div className="flex flex-col gap-2 text-[12px]">
      <span>{ten}</span>
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr 1fr auto' }}>
          <input className="field" placeholder="Từ (đ)" value={r.tu} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, tu: e.target.value } : x))} />
          <input className="field" placeholder="Đến (đ, trống = trở lên)" value={r.den} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, den: e.target.value } : x))} />
          <input className="field" placeholder="Tỷ lệ %" value={r.ty} onChange={(e) => cap(rows.map((x, j) => j === i ? { ...x, ty: e.target.value } : x))} />
          <button type="button" className="btn btn-sm" onClick={() => cap(rows.filter((_, j) => j !== i))}>Xoá</button>
        </div>
      ))}
      <div><button type="button" className="btn btn-sm" onClick={() => cap([...rows, { tu: '', den: '', ty: '' }])}>+ Thêm mốc</button></div>
    </div>
  );
}

export function FormDeXuat({ hopDong, quyTac, maChon, hdChon, canChonPb, loaiThayDoi = [] }: {
  hopDong: { id: string; ten: string }[]; quyTac: Record<string, QT[]>; maChon?: string; hdChon?: string; canChonPb: boolean;
  loaiThayDoi?: { loai: string; ten: string; buocKeys: string[]; canDuyet: boolean }[];
}) {
  const [hd, setHd] = useState(hdChon ?? hopDong[0]?.id ?? '');
  const [kieuCk, setKieuCk] = useState<'phang' | 'bac'>('phang');
  const [bacKs, setBacKs] = useState<Bac[]>([{ tu: '10000000', den: '100000000', ty: '0.5' }, { tu: '100000000', den: '200000000', ty: '1' }, { tu: '200000000', den: '300000000', ty: '1.5' }, { tu: '300000000', den: '500000000', ty: '2' }, { tu: '500000000', den: '', ty: '2.5' }]);
  const [bacVmb, setBacVmb] = useState<Bac[]>([]);
  const [ma, setMa] = useState(maChon ?? '');
  const [loaiDx, setLoaiDx] = useState('');
  const loaiDuocChon = loaiThayDoi.find((x) => x.loai === loaiDx) ?? null;
  const [loai, setLoai] = useState('');
  const qt = (quyTac[hd] ?? []).find((q) => q.ma === ma);
  const d = new Date(); d.setMonth(d.getMonth() + 1);
  const thangSau = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return (
    <FormHanhDong action={deXuatSuaDoi} nhanNut="Gửi đề xuất cho 4 head">
      <div className="grid gap-3 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-[12px]">Hợp đồng
          <select name="hop_dong_id" className="field" value={hd} onChange={(e) => setHd(e.target.value)}>
            {hopDong.map((h) => <option key={h.id} value={h.id}>{h.ten}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-[12px]">Quy tắc cần sửa
          <select name="ma_quy_tac" className="field" value={ma} onChange={(e) => setMa(e.target.value)} required>
            <option value="">— Chọn —</option>
            {(quyTac[hd] ?? []).map((q) => <option key={q.ma} value={q.ma}>{q.ma} · {q.noi_dung.slice(0, 60)}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-[12px]">Hiệu lực từ kỳ
          <input type="month" name="hieu_luc_tu" className="field" defaultValue={thangSau} required /></label>
      </div>
      {canChonPb && (
        <label className="flex flex-col gap-1 text-[12px] max-w-xs">Phòng ban đề xuất (admin làm thay)
          <select name="phong_ban" className="field" defaultValue={qt?.phong_ban ?? 'ke_toan'}>
            <option value="ke_toan">Kế toán</option><option value="demand">Demand</option><option value="supply">Supply</option><option value="ceo">CEO</option></select></label>
      )}
      {qt && <div className="callout callout-accent text-[12px]"><b>Đang áp dụng:</b> {qt.noi_dung}{qt.gia_tri ? ` — ${qt.gia_tri}` : ''}</div>}
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-[12px]">Nội dung quy tắc mới
          <textarea name="noi_dung_moi" className="field" rows={3} required /></label>
        <label className="flex flex-col gap-1 text-[12px]">Loại thay đổi
          <select name="loai" className="field" value={loaiDx} onChange={(e) => setLoaiDx(e.target.value)}>
            <option value="">Tự xác định (theo có đổi tham số tiền hay không)</option>
            {loaiThayDoi.map((x) => <option key={x.loai} value={x.loai}>{x.ten}{x.canDuyet ? '' : ' — áp dụng ngay'}</option>)}
          </select>
          <span className="text-[11.5px] text-[var(--ink-3)]">{loaiDuocChon ? (loaiDuocChon.canDuyet ? `Cần đồng ý của: ${loaiDuocChon.buocKeys.join(', ') || 'chưa chọn bước nào (không gửi được)'}` : 'Loại này không cần duyệt: áp dụng ngay khi gửi.') : 'Chọn loại để biết những bước nào phải đồng ý.'}</span>
        </label>
        <label className="flex flex-col gap-1 text-[12px]">Giá trị / ngưỡng mới
          <textarea name="gia_tri_moi" className="field" rows={3} /></label>
        <label className="flex flex-col gap-1 text-[12px]">Lý do
          <textarea name="ly_do" className="field" rows={2} required /></label>
        <label className="flex flex-col gap-1 text-[12px]">Căn cứ (phụ lục, email khách đồng ý…)
          <textarea name="can_cu" className="field" rows={2} placeholder="Điều 12 HĐ: sửa đổi cần văn bản ký dưới dạng phụ lục" /></label>
      </div>
      <div className="card card-pad">
        <label className="flex flex-col gap-1 text-[12px] max-w-md">Thay đổi tham số máy (để app tự áp vào bảng kê)
          <select name="loai_tham_so" className="field" value={loai} onChange={(e) => setLoai(e.target.value)}>
            <option value="">Không đổi tham số (chỉ đổi quy tắc dạng chữ)</option>
            <option value="ky_hai_dot">Kỳ bảng kê: chia 2 đợt</option><option value="ky_thang">Kỳ bảng kê: 1 kỳ/tháng</option>
            <option value="chiet_khau">Tỷ lệ chiết khấu</option><option value="phi">Phí dịch vụ</option>
            <option value="tai_khoan">Tài khoản nhận tiền</option><option value="han_muc">Hạn mức tháng</option>
            <option value="json">Nâng cao (JSON)</option></select></label>
        <div className="grid gap-3 md:grid-cols-3 mt-2">
          {loai === 'ky_hai_dot' && <label className="flex flex-col gap-1 text-[12px]">Ngày cuối của đợt 1<input name="ngay_cat" className="field" defaultValue="15" /></label>}
          {loai === 'chiet_khau' && <div className="col-span-3 flex flex-col gap-4">
            <div className="row"><label className="text-[12px]"><input type="radio" name="kieu_ck" value="phang" checked={kieuCk === 'phang'} onChange={() => setKieuCk('phang')} /> Một tỷ lệ</label>
              <label className="text-[12px]"><input type="radio" name="kieu_ck" value="bac" checked={kieuCk === 'bac'} onChange={() => setKieuCk('bac')} /> Nhiều mốc theo tổng tháng</label></div>
            {kieuCk === 'phang' ? <div className="grid gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-[12px]">Khách sạn (%)<input name="ck_ks" className="field" defaultValue="0" /></label>
              <label className="flex flex-col gap-1 text-[12px]">Vé máy bay (%)<input name="ck_vmb" className="field" defaultValue="0" /></label></div>
            : <>
              <BacEditor ten="Khách sạn — mốc theo tổng giá trị khách sạn trong tháng" dau={bacKs} onChange={setBacKs} />
              <BacEditor ten="Vé máy bay — mốc theo tổng giá trị vé trong tháng" dau={bacVmb} onChange={setBacVmb} />
              <input type="hidden" name="bac_ks" value={JSON.stringify(bacKs)} />
              <input type="hidden" name="bac_vmb" value={JSON.stringify(bacVmb)} />
            </>}
          </div>}
          {loai === 'phi' && <><label className="flex flex-col gap-1 text-[12px]">Phí/dòng khách sạn (đ, chưa VAT)<input name="phi_ks" className="field" defaultValue="0" /></label>
            <label className="flex flex-col gap-1 text-[12px]">Phí/dòng vé (đ, chưa VAT)<input name="phi_vmb" className="field" defaultValue="0" /></label></>}
          {loai === 'tai_khoan' && <><label className="flex flex-col gap-1 text-[12px]">Số tài khoản<input name="tk_so" className="field" /></label>
            <label className="flex flex-col gap-1 text-[12px]">Ngân hàng, chi nhánh<input name="tk_ngan_hang" className="field" /></label></>}
          {loai === 'han_muc' && <label className="flex flex-col gap-1 text-[12px]">Hạn mức (đ/tháng)<input name="han_muc" className="field" /></label>}
          {loai === 'json' && <label className="flex flex-col gap-1 text-[12px] md:col-span-3">JSON gộp vào bộ tham số<textarea name="json" className="field mono" rows={4} defaultValue="{}" /></label>}
        </div>
      </div>
    </FormHanhDong>
  );
}

/** Quyết định đề xuất đổi tham số: đồng ý / không đồng ý / trả về (cấp trước nếu có, hoặc người đề xuất; bắt buộc lý do). */
export function DuyetSuaDoi({ id, pb, capTruoc = null }: { id: string; pb: PhongBan; capTruoc?: number | null }) {
  const [y, setY] = useState('');
  return (
    <div className="flex flex-col gap-1">
      <input className="field !py-1 text-[12px]" placeholder="Ý kiến (bắt buộc khi không đồng ý / trả về)" value={y} onChange={(e) => setY(e.target.value)} />
      <div className="flex gap-1 flex-wrap">
        <Nut chay={() => duyetSuaDoi(id, pb, 'dong_y', y)} nhan="Đồng ý" kieu="btn-primary" />
        <Nut chay={() => duyetSuaDoi(id, pb, 'khong_dong_y', y)} nhan="Không đồng ý" kieu="btn-danger" />
        {capTruoc != null && <Nut chay={() => duyetSuaDoi(id, pb, 'tra_ve', y, 'cap_truoc')} nhan={`Trả về cấp ${capTruoc}`} />}
        <Nut chay={() => duyetSuaDoi(id, pb, 'tra_ve', y, 'nguoi_de_xuat')} nhan="Trả về người đề xuất" />
      </div>
    </div>
  );
}

/** Người đề xuất sửa đề xuất đổi tham số bị trả về rồi gửi lại (duyệt lại từ đầu). */
export function GuiLaiSuaDoi({ id, noiDung, giaTri }: { id: string; noiDung: string; giaTri: string }) {
  const [nd, setNd] = useState(noiDung);
  const [gt, setGt] = useState(giaTri);
  const [gc, setGc] = useState('');
  return (
    <div className="flex flex-col gap-1 mt-2">
      <textarea className="field text-[12px]" rows={3} value={nd} onChange={(e) => setNd(e.target.value)} />
      <input className="field !py-1 text-[12px]" placeholder="Giá trị mới (nếu có)" value={gt} onChange={(e) => setGt(e.target.value)} />
      <input className="field !py-1 text-[12px]" placeholder="Ghi chú: đã sửa gì" value={gc} onChange={(e) => setGc(e.target.value)} />
      <div><Nut chay={() => guiLaiSuaDoi(id, nd, gt, gc)} nhan="Sửa và gửi lại" kieu="btn-primary" /></div>
    </div>
  );
}
