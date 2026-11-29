'use client';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { taoHopDong } from '../../actions';
import { taiLenTrucTiep } from '../../tai-len';

type Truong = 'ma_khach' | 'ten_khach' | 'ten_cong_ty_raw' | 'so_hop_dong' | 'ngay_ky' | 'hieu_luc_tu' | 'group_id' | 'cc_them' | 'phong_ban';
type TrichKQ = { ten_khach: string | null; ten_cong_ty_raw: string | null; so_hop_dong: string | null; ngay_ky: string | null; hieu_luc_tu: string | null; phong_ban: { ten: string; ma: string }[]; khong_tim_thay: string[]; trich_dan: Record<string, string> };

export function FormHopDong({ nhom }: { nhom: { id: string; ten: string }[] }) {
  const router = useRouter();
  const [dang, bat] = useTransition();
  const [buoc, setBuoc] = useState('');
  const [loi, setLoi] = useState('');
  const d = new Date();
  const thang = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

  const [gt, setGt] = useState<Record<Truong, string>>({ ma_khach: '', ten_khach: '', ten_cong_ty_raw: '', so_hop_dong: '', ngay_ky: '', hieu_luc_tu: thang, group_id: '', cc_them: '', phong_ban: '' });
  // Trường do agent điền và chưa ai sửa tay: có nhãn "AI điền", và được ghi đè khi đọc file mới
  const [aiDien, setAiDien] = useState<Partial<Record<Truong, string>>>({});
  const [suaTay, setSuaTay] = useState<Partial<Record<Truong, boolean>>>({});
  const [trich, setTrich] = useState<TrichKQ | null>(null);
  const [dangDoc, setDangDoc] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const sua = (k: Truong, v: string) => { setGt((g) => ({ ...g, [k]: v })); setSuaTay((s) => ({ ...s, [k]: true })); };

  async function docHopDong() {
    const f = fileRef.current?.files;
    if (!f || !f.length) return;
    setDangDoc(true); setLoi(''); setTrich(null);
    try {
      const fd = new FormData();
      for (const x of Array.from(f)) fd.append('tep', x);
      const r = await fetch('/api/tuan-thu/trich-hop-dong', { method: 'POST', body: fd });
      const j: any = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) { setLoi(`Không đọc được hợp đồng tự động: ${j?.error ?? `HTTP ${r.status}`}. Bạn vẫn có thể nhập tay.`); return; }
      const kq: TrichKQ = j.ketQua;
      setTrich(kq);
      const diens: Partial<Record<Truong, string>> = {};
      const ghi: Partial<Record<Truong, string>> = {};
      const dat = (k: Truong, v: string | null) => { if (!v) return; if (suaTay[k] && gt[k]) return; ghi[k] = v; diens[k] = v; };
      dat('ten_khach', kq.ten_khach);
      dat('ten_cong_ty_raw', kq.ten_cong_ty_raw);
      dat('so_hop_dong', kq.so_hop_dong);
      dat('ngay_ky', kq.ngay_ky);
      dat('hieu_luc_tu', kq.hieu_luc_tu);
      if (kq.phong_ban.length && !(suaTay.phong_ban && gt.phong_ban)) {
        const dong = kq.phong_ban.map((p) => (p.ma ? `${p.ten};${p.ma}` : p.ten)).join('\n');
        ghi.phong_ban = dong; diens.phong_ban = dong;
      }
      setGt((g) => ({ ...g, ...ghi }));
      setAiDien((a) => ({ ...a, ...diens }));
    } finally { setDangDoc(false); }
  }

  const nhan = (k: Truong) => aiDien[k] && !suaTay[k] ? <span className="pill pill-watch" style={{ marginLeft: 6, fontSize: 10 }} title={trich?.trich_dan?.[k] ?? 'Điền từ hợp đồng'}>AI điền</span> : null;
  const chuaThay = (k: string) => trich?.khong_tim_thay?.includes(k);

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => {
      e.preventDefault(); setLoi('');
      const fd = new FormData(e.currentTarget);
      bat(async () => {
        try {
          setBuoc('Đang tải file hợp đồng lên…');
          await taiLenTrucTiep(fd, 'tep', 'tep_json', 'hop_dong', String(fd.get('ma_khach') ?? ''));
          setBuoc('Đang tạo hợp đồng…');
          const k = await taoHopDong(fd);
          if (!k.ok) { setLoi(k.loi); setBuoc(''); return; }
          setBuoc('Agent đang đọc hợp đồng: tóm tắt điều khoản, tham số và quy tắc của 4 phòng (thường 1–3 phút)…');
          const r = await fetch('/api/tuan-thu/doc-hop-dong', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: k.id }) });
          const j: any = await r.json().catch(() => null);
          if (!j) { router.push(`/tuan-thu/quy-tac/${k.id}`); return; }
          if (!r.ok || !j.ok) { setLoi(`Đã lưu hợp đồng nhưng agent đọc lỗi: ${j.error ?? `HTTP ${r.status}`}. Bấm "Agent đọc lại" ở trang hợp đồng.`); setBuoc(''); return; }
          router.push(`/tuan-thu/quy-tac/${k.id}`);
        } catch (err) { setLoi(err instanceof Error ? err.message : String(err)); setBuoc(''); }
      });
    }}>
      <div className="callout callout-accent text-[12px]">
        <b>Bước 1: chọn file hợp đồng.</b> Agent đọc file và điền sẵn các ô bên dưới (ô có nhãn <b>AI điền</b>). Kiểm lại từng ô với hợp đồng, sửa nếu chưa đúng, rồi tạo hợp đồng.
      </div>

      <label className="flex flex-col gap-1 text-[12px]">Hợp đồng và phụ lục còn hiệu lực (PDF, chọn được nhiều file)
        <input ref={fileRef} name="tep" type="file" accept="application/pdf,.pdf" multiple required className="text-[12px]" onChange={docHopDong} /></label>
      {dangDoc && <div className="text-[12px]">Agent đang đọc hợp đồng để điền sẵn…</div>}
      {trich && (
        <div className="callout text-[12px]">
          Đã điền sẵn từ hợp đồng. {trich.khong_tim_thay.length > 0 && <>Không tìm thấy trong văn bản: <b>{trich.khong_tim_thay.join(', ')}</b>, hãy nhập tay.</>}
        </div>
      )}
      {loi && <div className="callout callout-critical text-[12px]">{loi}</div>}

      <div className="grid gap-3 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-[12px]">Mã khách (viết tắt, không dấu)<input name="ma_khach" className="field" placeholder="VD: NAB" required value={gt.ma_khach} onChange={(e) => sua('ma_khach', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px]">Tên khách (hiển thị, in trên thư){nhan('ten_khach')}<input name="ten_khach" className="field" required value={gt.ten_khach} onChange={(e) => sua('ten_khach', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px]">Tên ở cột "Tên công ty" của raw{nhan('ten_cong_ty_raw')}<input name="ten_cong_ty_raw" className="field" placeholder="đúng như file raw xuất từ hệ thống" value={gt.ten_cong_ty_raw} onChange={(e) => sua('ten_cong_ty_raw', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px]">Số hợp đồng{nhan('so_hop_dong')}{chuaThay('so_hop_dong') && <span className="muted">không thấy trong văn bản</span>}<input name="so_hop_dong" className="field" required value={gt.so_hop_dong} onChange={(e) => sua('so_hop_dong', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px]">Ngày ký{nhan('ngay_ky')}<input name="ngay_ky" type="date" className="field" value={gt.ngay_ky} onChange={(e) => sua('ngay_ky', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px]">Áp dụng cho bảng kê từ tháng{nhan('hieu_luc_tu')}<input name="hieu_luc_tu" type="month" className="field" required value={gt.hieu_luc_tu} onChange={(e) => sua('hieu_luc_tu', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px]">Nhóm Master Data (email đầu mối, CC)
          <select name="group_id" className="field" value={gt.group_id} onChange={(e) => sua('group_id', e.target.value)}><option value="">— Gắn sau —</option>{nhom.map((g) => <option key={g.id} value={g.id}>{g.ten}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-[12px] md:col-span-2">CC thêm (cách nhau dấu phẩy)<input name="cc_them" className="field" value={gt.cc_them} onChange={(e) => sua('cc_them', e.target.value)} /></label>
      </div>

      <label className="flex flex-col gap-1 text-[12px]">Danh mục phòng ban / cost center (tùy chọn — mỗi dòng: Tên phòng ban;mã cost center). Để trống thì sheet tổng hợp lấy theo phòng ban có trong raw.{nhan('phong_ban')}
        <textarea name="phong_ban" rows={4} className="field mono text-[12px]" value={gt.phong_ban} onChange={(e) => sua('phong_ban', e.target.value)} /></label>

      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={dang || dangDoc}>{dang ? 'Đang xử lý…' : 'Tạo hợp đồng & cho agent đọc'}</button>
        {buoc && <span className="text-[12px]">{buoc}</span>}
      </div>
      <div className="callout callout-accent text-[12px]">Mẫu bảng kê của khách mới hiện dùng mẫu chuẩn (Tiền phòng, Tiền vé, Chi phí phòng ban — theo cấu trúc PL01). Khách cần mẫu riêng thì báo để cấu hình thêm.</div>
    </form>
  );
}
