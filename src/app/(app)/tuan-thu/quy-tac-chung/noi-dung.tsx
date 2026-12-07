import { supabaseAdmin } from '@/lib/supabase/admin';
import { coQuyen, nguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { TEN_MUC_DO, TEN_PHONG_BAN } from '@/lib/tuan-thu/types';
import { TEN_LOAI_CHUNG, type LoaiThayDoiChung } from '@/lib/tuan-thu/quy-tac-chung';
import { KhoiThongTinChung } from './thong-tin-server';
import { FormQuyTacChung, GoiYChungAgent, XoaQuyTacChung } from './admin-client';

/**
 * Quy tắc chung (07/12/2026): admin tự đặt, áp cho mọi khách. Agent mỗi phòng dùng khi rà soát bảng kê,
 * cùng điều khoản hợp đồng và tham số máy. Agent gợi ý quy tắc mới từ các lần chạy gần đây hoặc theo skill phòng.
 */
export default async function QuyTacChungNoiDung() {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem.</p>;
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const admin = n.laAdmin || coQuyen(n, 'quan_tri');
  const [{ data: chung, error: eChung }, { data: lichSu }, { data: roles }] = await Promise.all([
    sb.from('tt_quy_tac_chung').select('*').eq('org_id', org).order('ma'),
    sb.from('tt_quy_tac_chung_lich_su').select('*').eq('org_id', org).order('luc', { ascending: false }).limit(200),
    sb.from('tt_role').select('key, ten').eq('org_id', org).order('thu_tu').order('key'),
  ]);
  const header = (
    <p className="text-[12.5px] text-[var(--ink-2)] mb-3">
      Quy tắc áp cho mọi khách. Khi rà soát mỗi lần chạy bảng kê, agent của từng phòng đối chiếu với điều khoản hợp đồng, tham số máy của khách và các quy tắc chung thuộc phòng mình.
      Không có bộ quy tắc riêng cho từng khách. {admin ? 'Bạn là admin: thêm, sửa, xoá trực tiếp.' : 'Chỉ admin thay đổi được.'}
    </p>);
  if (eChung) return (<>{header}<div className="callout callout-high text-[12.5px]">Cần chạy SQL 88 (<span className="mono">88_tuan_thu_quy_tac_chung.sql</span>) trên Supabase để dùng quy tắc chung.</div></>);
  const phongs = ((roles ?? []) as any[]).map((r) => ({ key: r.key as string, ten: (r.ten || TEN_PHONG_BAN[r.key] || r.key) as string }));
  const dsChung = (chung ?? []) as any[];
  const khacPhong = dsChung.filter((c) => !phongs.some((p) => p.key === c.phong_ban));

  return (
    <>
      {header}
      {admin && (
        <section className="card card-pad mb-4">
          <h2 className="card-title mb-1">Agent gợi ý quy tắc chung</h2>
          <p className="text-[12px] text-[var(--ink-3)] mb-2">Agent xem cảnh báo và kết luận rà soát của các lần chạy gần đây (điều lặp lại ở nhiều khách), hoặc skill của phòng, rồi gợi ý quy tắc chưa có. Không lưu gì cho tới khi bạn bấm Thêm.</p>
          <GoiYChungAgent phongs={phongs} />
        </section>
      )}

      <section className="card card-pad mb-4">
        <div className="flex items-center gap-3 flex-wrap mb-2">
          <h2 className="card-title">Bộ quy tắc chung ({dsChung.length})</h2>
          {admin && <span className="ml-auto"><FormQuyTacChung phongs={phongs} nhanNut="+ Thêm quy tắc chung" /></span>}
        </div>
        {!dsChung.length && <p className="text-[12.5px] text-[var(--ink-3)]">Chưa có quy tắc chung.{admin ? ' Thêm tay hoặc nhờ agent gợi ý ở trên.' : ''}</p>}
        {[...phongs, ...(khacPhong.length ? [{ key: '__khac', ten: 'Phòng không còn trong cấu hình' }] : [])].map((p) => {
          const ds = p.key === '__khac' ? khacPhong : dsChung.filter((c) => c.phong_ban === p.key);
          if (!ds.length) return null;
          return (
            <div key={p.key} className="mb-4">
              <div className="label mb-1">{p.ten}</div>
              <table className="tbl"><thead><tr><th>Mã</th><th>Quy tắc</th><th>Giá trị</th><th>Mức độ</th><th>Phiên bản</th>{admin && <th style={{ minWidth: 200 }}></th>}</tr></thead>
                <tbody>{ds.map((c) => (
                  <tr key={c.id}>
                    <td className="mono">{c.ma}</td>
                    <td className="text-[12px]">{c.noi_dung}{c.can_cu && <div className="text-[11px] text-[var(--ink-3)]">{c.can_cu}</div>}</td>
                    <td className="text-[12px]">{c.gia_tri}</td>
                    <td className="text-[12px]">{TEN_MUC_DO[c.muc_do as keyof typeof TEN_MUC_DO] ?? c.muc_do}</td>
                    <td>v{c.phien_ban}<div className="text-[11px] text-[var(--ink-3)]">{c.nguoi_cap_nhat}</div></td>
                    {admin && <td><div className="flex flex-col gap-1 items-start">
                      <FormQuyTacChung id={c.id} mau={c} phongs={phongs} nhanNut="Sửa" />
                      <XoaQuyTacChung id={c.id} ma={c.ma} />
                    </div></td>}
                  </tr>))}</tbody></table>
            </div>);
        })}
        {!!(lichSu ?? []).length && (
          <details className="mt-2"><summary className="text-[12px] cursor-pointer">Lịch sử thay đổi ({(lichSu ?? []).length})</summary>
            <table className="tbl mt-2"><thead><tr><th>Lúc</th><th>Mã</th><th>Thay đổi</th><th>Nội dung</th><th>Người</th></tr></thead>
              <tbody>{((lichSu ?? []) as any[]).map((l) => (
                <tr key={l.id}><td className="text-[11.5px]">{new Date(l.luc).toLocaleString('vi-VN')}</td><td className="mono">{l.ma} v{l.phien_ban}</td>
                  <td className="text-[12px]">{TEN_LOAI_CHUNG[l.hanh_dong as LoaiThayDoiChung] ?? l.hanh_dong}</td><td className="text-[12px]">{l.noi_dung}{l.gia_tri ? ` · ${l.gia_tri}` : ''}</td><td className="text-[11.5px]">{l.nguoi}</td></tr>))}</tbody></table>
          </details>
        )}
      </section>

      <section className="card card-pad mb-4" id="thong-tin-chung">
        <h2 className="card-title mb-1">Thông tin chung</h2>
        <KhoiThongTinChung org={org} laAdmin={admin} />
      </section>
    </>
  );
}
