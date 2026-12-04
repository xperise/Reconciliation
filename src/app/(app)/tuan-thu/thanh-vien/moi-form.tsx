'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { guiLaiLoiMoi, moiThanhVien, thuHoiLoiMoi } from '../loi-moi-actions';
import type { QuyenTT } from '@/lib/tuan-thu/db';

const NHAN_QUYEN: Record<QuyenTT, string> = { quan_tri: 'Quản trị', kich_hoat: 'Kích hoạt hợp đồng', xem_bao_cao: 'Xem tổng quan CEO' };

export function MoiForm({ roles }: { roles: { key: string; ten: string }[] }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(roles[0]?.key ?? '');
  const [quyen, setQuyen] = useState<QuyenTT[]>([]);
  const [kq, setKq] = useState<KetQua | null>(null);
  const [dang, setDang] = useState(false);
  const router = useRouter();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input className="field !py-1 text-[13px]" type="email" placeholder="email người được mời" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className="field !py-1 text-[13px]" value={role} onChange={(e) => setRole(e.target.value)}>
          {roles.map((r) => <option key={r.key} value={r.key}>{r.ten}</option>)}
        </select>
        {(Object.keys(NHAN_QUYEN) as QuyenTT[]).map((q) => (
          <label key={q} className="text-[12px] flex items-center gap-1">
            <input type="checkbox" checked={quyen.includes(q)} onChange={() => setQuyen(quyen.includes(q) ? quyen.filter((x) => x !== q) : [...quyen, q])} />
            {NHAN_QUYEN[q]}
          </label>
        ))}
        <button className="btn btn-primary" disabled={dang} onClick={async () => {
          setKq(null); setDang(true);
          try { const k = await moiThanhVien(email, role, quyen); setKq(k); if (k.ok) { setEmail(''); router.refresh(); } } finally { setDang(false); }
        }}>{dang ? 'Đang gửi…' : 'Gửi lời mời'}</button>
      </div>
      {kq && <KetQuaMoi kq={kq} />}
    </div>
  );
}

type KetQua = Awaited<ReturnType<typeof moiThanhVien>>;

/** Kết quả mời: gửi được thì báo; email lỗi thì báo lý do + đường dẫn để chép gửi tay. */
function KetQuaMoi({ kq }: { kq: KetQua }) {
  if (!kq.ok) return <div className="callout callout-high text-[12.5px]">{kq.loi}</div>;
  if (!kq.canhBao) return <div className="text-[13px]">{kq.thongBao}</div>;
  return (
    <div className="callout callout-high text-[12.5px] flex flex-col gap-1">
      <span>{kq.thongBao}</span>
      {kq.duongDan && <span className="flex gap-1 items-center">
        <input className="field !py-1 text-[12px] flex-1 mono" readOnly value={kq.duongDan} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(kq.duongDan!)}>Chép</button>
      </span>}
    </div>
  );
}

export function ThuHoi({ id }: { id: string }) {
  const [kq, setKq] = useState<KetQua | null>(null);
  const router = useRouter();
  return (
    <span>
      <button className="text-[12px] underline" onClick={async () => { const k = await guiLaiLoiMoi(id); setKq(k); if (k.ok && !k.canhBao) router.refresh(); }}>Gửi lại</button>
      {' · '}
      <button className="text-[12px] underline" onClick={async () => { const k = await thuHoiLoiMoi(id); setKq(k); if (k.ok) router.refresh(); }}>Thu hồi</button>
      {kq && <div className="mt-1"><KetQuaMoi kq={kq} /></div>}
    </span>
  );
}
