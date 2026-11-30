'use client';
import { useState } from 'react';
import { luuQuyenAgentChung } from '../agent/chung-actions';

/** Phân quyền agent dùng chung: phòng nào được đề xuất sửa từng agent. Admin duyệt đề xuất. */
export function QuyenAgentChungEditor({ agents, roles, dau }: { agents: { ma: string; ten: string }[]; roles: { key: string; ten: string }[]; dau: Record<string, string[]> }) {
  const [chon, setChon] = useState<Record<string, string[]>>(dau);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <section className="card card-pad mt-6">
      <h2 className="card-title mb-1">Agent chung: ai được đề xuất sửa</h2>
      <p className="text-[12px] text-[var(--ink-2)] mb-3">Phòng được tick có thể gửi đề xuất sửa skill của agent đó trong Quản lý Agent. Đề xuất chỉ thành phiên bản mới khi admin duyệt. Admin luôn sửa trực tiếp được.</p>
      <table className="tbl text-[12.5px]">
        <thead><tr><th>Agent</th>{roles.map((r) => <th key={r.key}>{r.ten}</th>)}<th></th></tr></thead>
        <tbody>{agents.map((a) => (
          <tr key={a.ma}>
            <td className="font-semibold">{a.ten}</td>
            {roles.map((r) => <td key={r.key} className="text-center"><input type="checkbox" checked={(chon[a.ma] ?? []).includes(r.key)} onChange={() => setChon({ ...chon, [a.ma]: (chon[a.ma] ?? []).includes(r.key) ? (chon[a.ma] ?? []).filter((x) => x !== r.key) : [...(chon[a.ma] ?? []), r.key] })} /></td>)}
            <td><button className="btn btn-sm" onClick={async () => { const kq = await luuQuyenAgentChung(a.ma, chon[a.ma] ?? []); setMsg(kq.ok ? { ok: true, text: `Đã lưu ${a.ten}.` } : { ok: false, text: kq.loi }); }}>Lưu</button></td>
          </tr>))}</tbody>
      </table>
      {msg && <div className={`mt-2 text-[13px] ${msg.ok ? '' : 'text-[var(--red)]'}`}>{msg.text}</div>}
    </section>
  );
}
