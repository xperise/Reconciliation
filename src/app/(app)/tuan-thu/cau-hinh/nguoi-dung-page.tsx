import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { MoiForm, ThuHoi } from '../thanh-vien/moi-form';
import { NguoiDungBang, type NguoiDung } from './nguoi-dung-bang';

export const dynamic = 'force-dynamic';

/** Mục Người dùng trong Cấu hình: danh sách người dùng của Xperise, gán vào Tuân thủ và chỉnh vai trò. */
export default async function NguoiDungPage() {
  const n = await nguoiTT();
  if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) return <div className="callout callout-high">Chỉ admin quản lý người dùng.</div>;
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const [{ data: users }, { data: tv }, { data: roles }, { data: qs }, { data: cv }, { data: loiMoi }] = await Promise.all([
    sb.from('profiles').select('id, email, full_name, is_active').order('email'),
    sb.from('tt_thanh_vien').select('*').eq('org_id', org),
    sb.from('tt_role').select('key, ten').eq('org_id', org).order('thu_tu').order('key'),
    sb.from('tt_quyen').select('user_id, quyen').eq('org_id', org),
    sb.from('tt_chuc_vu').select('ten').eq('org_id', org).order('ten'),
    sb.from('tt_loi_moi').select('id, email, het_han').eq('org_id', org).eq('trang_thai', 'dang_cho').order('created_at', { ascending: false }),
  ]);
  const tvMap = new Map((tv ?? []).map((x: any) => [x.user_id, x]));
  // Tài khoản Xperise đã khoá vẫn hiện nếu còn trong Tuân thủ (để ngưng / chuyển việc)
  const ds: NguoiDung[] = ((users ?? []) as any[]).filter((u) => u.is_active !== false || tvMap.has(u.id)).map((u) => {
    const t: any = tvMap.get(u.id);
    const quyenAdmin = ((qs ?? []) as any[]).some((q) => q.user_id === u.id && q.quyen === 'quan_tri');
    return { id: u.id, email: u.email, ten: u.full_name ?? '', trongTuanThu: !!t, phong: t?.phong_ban ?? '', chucVu: t?.chuc_vu ?? '', vaiTro: quyenAdmin ? 'admin' : (t?.vai_tro ?? 'user'),
      ngung: !!t && (t.ngung === true || u.is_active === false), khoaXperise: u.is_active === false };
  });
  const coSql92 = ((tv ?? []) as any[]).length === 0 || 'ngung' in ((tv ?? [])[0] as any);
  const chucVuGoiY = Array.from(new Set([...((cv ?? []) as any[]).map((c) => c.ten), ...ds.map((d) => d.chucVu).filter(Boolean)])).sort();
  return (
    <div className="flex flex-col gap-4">
      <section className="card card-pad">
        <h2 className="card-title mb-2">Thêm người vào Tuân thủ bằng email</h2>
        <p className="text-[12px] text-[var(--ink-3)] mb-2">Người được mời phải có tài khoản Xperise. Chỉ người được thêm vào Tuân thủ mới thấy tab Tuân thủ.</p>
        <MoiForm roles={(roles ?? []) as any} />
        {(loiMoi ?? []).length > 0 && (
          <ul className="mt-3 text-[13px] space-y-1">
            {(loiMoi ?? []).map((m: any) => (
              <li key={m.id}>Đang chờ: <b>{m.email}</b> · hết hạn {new Date(m.het_han).toLocaleDateString('vi-VN')} · <ThuHoi id={m.id} /></li>
            ))}
          </ul>
        )}
      </section>
      <section className="card card-pad">
        <h2 className="card-title mb-2">Người dùng</h2>
        <NguoiDungBang ds={ds} phongs={(roles ?? []) as any} chucVuGoiY={chucVuGoiY} coSql92={coSql92} bangTaiChucVu="Email không sửa được. Vai trò Admin có toàn quyền trong Tuân thủ; Kế toán chỉ up bảng kê và giải trình; Người dùng làm việc theo phòng và chính sách được gán. Người đã nghỉ: bấm Ngưng (việc chỉ định đích danh tạm về admin, admin được báo), rồi Chuyển việc để giao hẳn cho người khác." />
      </section>
    </div>
  );
}
