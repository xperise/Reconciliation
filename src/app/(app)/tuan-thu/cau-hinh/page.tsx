import { PageHeader } from '@/components/PageHeader';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { docCauHinhQuyTrinh } from '@/lib/tuan-thu/cau-hinh-db';
import { ThuVien } from './thu-vien';
import { AGENT_CHUNG, MAC_DINH_CHUNG } from '@/lib/tuan-thu/agent-chung';
import { quyenCua } from '@/lib/tuan-thu/quyen-quy-tac';
import NguoiDungPage from './nguoi-dung-page';
import PhongBanPage from './phong-ban-page';
import ChinhSachPage from './chinh-sach-page';
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Cấu hình quy trình: role và bước của tổ chức. Chỉ admin hoặc người được cấp quyền quản trị. */
export default async function Page({ searchParams }: { searchParams: { tab?: string } }) {
  const n = await nguoiTT();
  if (!n || !coQuyen(n, 'quan_tri')) return <p className="p-6 text-[var(--ink-2)]">Chỉ admin hoặc người được cấp quyền quản trị mới sửa cấu hình.</p>;
  const tab = searchParams.tab === 'thanh-vien' ? 'thanh-vien' : searchParams.tab === 'phong-ban' ? 'phong-ban' : searchParams.tab === 'chinh-sach' ? 'chinh-sach' : searchParams.tab === 'thu-vien' ? 'thu-vien' : 'chinh-sach';
  const { data: mauRows } = await supabaseAdmin().from('tt_hub_mau').select('id, ma, ten, mo_ta, nguon, kiem_dinh').order('nguon').order('ma');
  const mau = (mauRows ?? []) as any[];
  const org = await toChucHienTai();
  const cau = await docCauHinhQuyTrinh(org);
  const { data: tvRows } = await supabaseAdmin().from('tt_thanh_vien').select('user_id, phong_ban, profiles(email, full_name)').eq('org_id', org);
  const { data: quyenRows } = await supabaseAdmin().from('tt_quyen_quy_tac').select('*').eq('org_id', org);
  const { data: quyenAgentRows } = await supabaseAdmin().from('tt_agent_chung_quyen').select('ma, phong_ban').eq('org_id', org);
  const { data: loaiRows } = await supabaseAdmin().from('tt_quorum_loai').select('loai, ten, buoc_keys, can_duyet').eq('org_id', org).order('loai');
  const loai = ((loaiRows ?? []) as any[]).map((r) => ({ loai: r.loai as string, ten: r.ten as string, buocKeys: (r.buoc_keys ?? []) as string[], canDuyet: r.can_duyet !== false }));
  const thanhVien = ((tvRows ?? []) as any[]).map((t) => ({ id: t.user_id as string, role: t.phong_ban as string, ten: (t.profiles?.full_name || t.profiles?.email || t.user_id) as string }));
  const tabs = [['phong-ban', 'Phòng ban'], ['thanh-vien', 'Người dùng'], ['chinh-sach', 'Chính sách phê duyệt'], ['thu-vien', 'Thư viện mẫu']] as const;
  return (
    <>
      <PageHeader eyebrow="Tuân thủ bảng kê" title="Cấu hình quy trình"
        description="Đặt role và bước duyệt của tổ chức. Máy trạng thái hiện hỗ trợ hai mức bước: mức đầu (kế toán) và mức cuối (CEO). Bước kiểm soát chỉ chặn hoặc trả về, không duyệt." />
      <nav className="tabs mb-4">
        {tabs.map(([k, t]) => <Link key={k} href={`/tuan-thu/cau-hinh?tab=${k}`} className="tab" data-active={tab === k}>{t}</Link>)}
      </nav>
      {tab === 'thu-vien' ? <ThuVien mau={mau} /> : tab === 'phong-ban' ? <PhongBanPage /> : tab === 'chinh-sach' ? <ChinhSachPage /> : <NguoiDungPage />}
    </>
  );
}
