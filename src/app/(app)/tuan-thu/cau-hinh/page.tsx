import { PageHeader } from '@/components/PageHeader';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { ThuVien } from './thu-vien';
import NguoiDungPage from './nguoi-dung-page';
import PhongBanPage from './phong-ban-page';
import ChinhSachPage from './chinh-sach-page';
import QuyTacChungNoiDung from '../quy-tac-chung/noi-dung';
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const TABS = [['phong-ban', 'Phòng ban'], ['thanh-vien', 'Người dùng'], ['chinh-sach', 'Chính sách phê duyệt'], ['quy-tac-chung', 'Quy tắc chung'], ['thu-vien', 'Thư viện mẫu']] as const;
type Tab = (typeof TABS)[number][0];

/**
 * Cấu hình: phòng ban, người dùng, chính sách phê duyệt, quy tắc chung, thư viện mẫu. Admin / quyền quản trị thấy mọi tab;
 * người khác chỉ thấy tab Quy tắc chung (xem bộ chung và đề xuất cho phòng mình).
 */
export default async function Page({ searchParams }: { searchParams: { tab?: string } }) {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem.</p>;
  const quanTri = coQuyen(n, 'quan_tri');
  const duocXem = TABS.filter(([k]) => quanTri || k === 'quy-tac-chung');
  const tab: Tab = (duocXem.find(([k]) => k === searchParams.tab)?.[0] ?? (quanTri ? 'chinh-sach' : 'quy-tac-chung')) as Tab;
  const mau = tab === 'thu-vien' ? (((await supabaseAdmin().from('tt_hub_mau').select('id, ma, ten, mo_ta, nguon, kiem_dinh').order('nguon').order('ma')).data ?? []) as any[]) : [];
  return (
    <>
      <PageHeader eyebrow="Tuân thủ bảng kê" title="Cấu hình"
        description={quanTri ? 'Phòng ban, người dùng, chính sách phê duyệt, quy tắc chung cho mọi khách và thư viện mẫu của tổ chức.' : 'Quy tắc chung cho mọi khách: xem bộ hiện hành và đề xuất thay đổi cho phòng của bạn. Các mục cấu hình khác chỉ admin xem được.'} />
      <nav className="tabs mb-4">
        {duocXem.map(([k, t]) => <Link key={k} href={`/tuan-thu/cau-hinh?tab=${k}`} className="tab" data-active={tab === k}>{t}</Link>)}
      </nav>
      {tab === 'quy-tac-chung' ? <QuyTacChungNoiDung /> : tab === 'thu-vien' ? <ThuVien mau={mau} /> : tab === 'phong-ban' ? <PhongBanPage /> : tab === 'chinh-sach' ? <ChinhSachPage /> : <NguoiDungPage />}
    </>
  );
}
