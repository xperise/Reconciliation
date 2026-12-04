'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const MUC = [
  { href: '/tuan-thu/huong-dan', label: 'Hướng dẫn A→Z' },
  { href: '/tuan-thu/viec', label: 'Việc của tôi' },
  { href: '/tuan-thu', label: 'Lần chạy bảng kê', exact: true },
  { href: '/tuan-thu/ceo', label: 'Tổng quan CEO' },
  { href: '/tuan-thu/cau-hinh', label: 'Cấu hình' },
  { href: '/tuan-thu/quy-tac', label: 'Khách hàng & Hợp đồng' },
  { href: '/tuan-thu/agent', label: 'Quản lý Agent' },
];

export function SubNav({ laAdmin, vaiTro }: { laAdmin: boolean; vaiTro: string }) {
  const p = usePathname() ?? '';
  const on = (m: (typeof MUC)[number]) => (m.exact ? p === m.href || p.startsWith('/tuan-thu/chay') : p.startsWith(m.href) || (m.href === '/tuan-thu/viec' && p.startsWith('/tuan-thu/de-xuat-quy-tac')) || (m.href === '/tuan-thu/cau-hinh' && p.startsWith('/tuan-thu/quy-tac-chung')));
  return (
    <nav className="tabs no-print" aria-label="Tuân thủ bảng kê">
      {MUC.map((m) => (
        <Link key={m.href} href={m.href} className="tab" data-active={on(m)}>{m.label}</Link>
      ))}
      <span className="ml-auto self-center text-[11.5px] text-[var(--ink-3)] pr-2">Vai trò: <b>{vaiTro}</b></span>
    </nav>
  );
}
