'use client';
import { useState } from 'react';

type Tao = { id: string; ma_khach: string; ten: string };

/**
 * Đồng bộ hợp đồng: lấy công ty đã duyệt có hợp đồng và file PDF trên admin mà hệ thống chưa có.
 * Bước 1 (một request): tạo hợp đồng nháp và lưu PDF. Bước 2: agent đọc lần lượt từng hợp đồng, mỗi hợp đồng một request
 * (mỗi lượt đọc mất 1–3 phút, gộp chung sẽ quá giới hạn 300 giây của máy chủ).
 */
export function DongBoHopDong() {
  const [dang, setDang] = useState(false);
  const [kq, setKq] = useState('');
  const [tienDo, setTienDo] = useState('');
  const [chiTiet, setChiTiet] = useState<string[]>([]);
  async function chay() {
    setDang(true); setKq(''); setTienDo(''); setChiTiet([]);
    try {
      const r = await fetch('/api/tuan-thu/dong-bo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ loai: 'hop_dong' }) });
      const j: any = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) { setKq(j?.loi ?? `Lỗi HTTP ${r.status}`); return; }
      const tao: Tao[] = j.tao ?? [];
      const dong: string[] = [];
      dong.push(`Admin có ${j.tim_thay} công ty đã duyệt, có hợp đồng và file PDF mà hệ thống chưa có. Đã tạo ${j.tao_moi} hợp đồng nháp.`);
      if (j.con_lai) dong.push(`Còn ${j.con_lai} công ty chưa lấy (mỗi lượt tối đa 10): đọc xong lượt này thì bấm lại.`);
      if (j.co_the_trung?.length) dong.push(`Không tạo ${j.co_the_trung.length} công ty vì có thể trùng hợp đồng đang có: ${j.co_the_trung.join(' | ')}`);
      if (j.loi?.length) dong.push(`Lỗi: ${j.loi.join(' | ')}`);
      setKq(dong.join(' '));
      // Bước 2: agent đọc từng hợp đồng
      let xong = 0;
      for (let i = 0; i < tao.length; i++) {
        const t = tao[i];
        setTienDo(`Agent đang đọc ${i + 1}/${tao.length}: ${t.ma_khach} — ${t.ten} (1–3 phút mỗi hợp đồng, giữ trang này mở)…`);
        try {
          const rr = await fetch('/api/tuan-thu/doc-hop-dong', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: t.id }) });
          const jj: any = await rr.json().catch(() => null);
          if (jj?.ok) { xong++; setChiTiet((x) => [...x, `${t.ma_khach}: đọc xong, ${jj.so_quy_tac} quy tắc, ${jj.cau_hoi_mo} điểm còn mở.`]); }
          else setChiTiet((x) => [...x, `${t.ma_khach}: ${jj?.error ?? `máy chủ không trả kết quả (HTTP ${rr.status})`} — mở hợp đồng và bấm "Agent đọc lại hợp đồng".`]);
        } catch (e) {
          setChiTiet((x) => [...x, `${t.ma_khach}: ${e instanceof Error ? e.message : String(e)} — mở hợp đồng và bấm đọc lại.`]);
        }
      }
      setTienDo(tao.length ? `Agent đã đọc xong ${xong}/${tao.length} hợp đồng. Các hợp đồng mới ở trạng thái "Chờ chốt": tải lại trang để xem.` : '');
    } catch (e) { setKq(e instanceof Error ? e.message : String(e)); }
    finally { setDang(false); }
  }
  return (
    <div className="card card-pad mb-4">
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-sm btn-primary" disabled={dang} onClick={chay}>{dang ? 'Đang đồng bộ…' : 'Đồng bộ hợp đồng từ admin'}</button>
        <span className="text-[11.5px] text-[var(--ink-3)]">Lấy công ty đã duyệt có hợp đồng và file PDF trên admin mà hệ thống chưa có, rồi cho agent đọc từng hợp đồng.</span>
      </div>
      {kq && <div className="text-[12.5px] mt-3">{kq}</div>}
      {tienDo && <div className="text-[12.5px] mt-2"><b>{tienDo}</b></div>}
      {chiTiet.length > 0 && <ul className="text-[12px] mt-2 list-disc pl-5">{chiTiet.map((x, i) => <li key={i}>{x}</li>)}</ul>}
    </div>
  );
}
