import { supabaseAdmin } from '@/lib/supabase/admin';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { gopLichSu, lichSuPhienBan, soSanhJson, tuAudit, type MucLichSu } from '@/lib/tuan-thu/lich-su';
import { LocLichSu } from './lich-su-client';

const NGUON_THAM_SO: Record<string, string> = { agent: 'Agent đọc hợp đồng đề xuất', nguoi_sua: 'Người sửa', chap_nhan_agent: 'Chấp nhận đề xuất của agent', doi_chieu_chung: 'Đối chiếu thông tin chung' };
const QD: Record<string, string> = { dong_y: 'đồng ý', khong_dong_y: 'không đồng ý', tu_choi: 'từ chối', tra_ve: 'trả về' };

/**
 * Lịch sử thay đổi của hợp đồng: tham số bản nháp, phiên bản tham số (so từng trường với bản trước),
 * sửa đổi quy tắc và các quyết định, đề xuất sửa quy tắc, audit (sửa / xoá quy tắc, kích hoạt, cấu hình duyệt riêng).
 * Mỗi nguồn lỗi (chưa chạy SQL) thì bỏ qua nguồn đó, không làm hỏng trang.
 */
export async function KhoiLichSu({ hd }: { hd: any }) {
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const [nk, bo, sds, dxs, qts] = await Promise.all([
    sb.from('tt_tham_so_nhat_ky').select('luc, duong_dan, gia_tri_cu, gia_tri_moi, nguon, ly_do, nguoi_email').eq('org_id', org).eq('hop_dong_id', hd.id).order('luc', { ascending: false }).limit(300),
    sb.from('tt_bo_quy_tac').select('phien_ban, tham_so, hieu_luc_tu, ghi_chu, created_at').eq('org_id', org).eq('hop_dong_id', hd.id),
    sb.from('tt_sua_doi').select('*, tt_sua_doi_duyet(*)').eq('org_id', org).eq('hop_dong_id', hd.id),
    sb.from('tt_de_xuat_quy_tac').select('*, tt_de_xuat_quy_tac_duyet(*), tt_quy_tac(ma, noi_dung, gia_tri, can_cu)').eq('org_id', org).eq('hop_dong_id', hd.id),
    sb.from('tt_quy_tac').select('id').eq('org_id', org).eq('hop_dong_id', hd.id),
  ]);
  const idQt = ((qts.data ?? []) as any[]).map((x) => x.id as string);
  const idSd = ((sds.data ?? []) as any[]).map((x) => x.id as string);
  const COT = 'created_at, action, entity, entity_id, actor_email, before_data, after_data, note';
  const auditQ = await Promise.all([
    sb.from('audit_log').select(COT).eq('entity', 'tt_hop_dong').eq('entity_id', hd.id).order('created_at', { ascending: false }).limit(200),
    idQt.length ? sb.from('audit_log').select(COT).eq('entity', 'tt_quy_tac').in('entity_id', idQt).order('created_at', { ascending: false }).limit(300) : Promise.resolve({ data: [] as any[] }),
    // Quy tắc đã xoá không còn id trong bảng: nhận qua hop_dong_id ghi kèm trong before_data
    sb.from('audit_log').select(COT).eq('entity', 'tt_quy_tac').eq('action', 'tuan_thu.xoa_quy_tac').eq('before_data->>hop_dong_id', hd.id).limit(100),
    idSd.length ? sb.from('audit_log').select(COT).eq('entity', 'tt_sua_doi').in('entity_id', idSd).order('created_at', { ascending: false }).limit(200) : Promise.resolve({ data: [] as any[] }),
    sb.from('audit_log').select(COT).in('entity', ['tt_quorum_loai_khach', 'tt_buoc_quy_trinh_khach']).like('entity_id', `${hd.id}%`).limit(100),
  ]);

  // Tên người cho các id (người quyết định sửa đổi, người đề xuất)
  const idNguoi = new Set<string>();
  for (const s of (sds.data ?? []) as any[]) { if (s.de_xuat_boi) idNguoi.add(s.de_xuat_boi); for (const d of s.tt_sua_doi_duyet ?? []) if (d.nguoi) idNguoi.add(d.nguoi); }
  const { data: pfs } = idNguoi.size ? await sb.from('profiles').select('id, email, full_name').in('id', [...idNguoi]) : { data: [] as any[] };
  const ten = (id?: string | null) => { if (!id) return null; const p = ((pfs ?? []) as any[]).find((x) => x.id === id); return p?.full_name || p?.email || id; };

  const thamSo: MucLichSu[] = ((nk.data ?? []) as any[]).map((r) => ({
    luc: r.luc, loai: 'tham_so', tieuDe: `${NGUON_THAM_SO[r.nguon] ?? r.nguon}: ${r.duong_dan}`, nguoi: r.nguoi_email, ghiChu: r.ly_do,
    khac: soSanhJson(r.gia_tri_cu, r.gia_tri_moi).map((k) => ({ ...k, duong_dan: k.duong_dan ? `${r.duong_dan}.${k.duong_dan}` : r.duong_dan })),
  }));
  const phienBan = lichSuPhienBan((bo.data ?? []) as any[]);
  const suaDoi: MucLichSu[] = [];
  for (const s of (sds.data ?? []) as any[]) {
    const ma = `SĐ-${String(s.so).padStart(2, '0')} · ${s.ma_quy_tac}`;
    suaDoi.push({
      luc: s.created_at, loai: 'sua_doi', tieuDe: `${ma}: đề xuất (hiệu lực từ ${s.hieu_luc_tu})`, nguoi: ten(s.de_xuat_boi), ghiChu: `Lý do: ${s.ly_do}${s.can_cu ? ` · Căn cứ: ${s.can_cu}` : ''}`,
      khac: [{ duong_dan: 'Nội dung', cu: s.noi_dung_goc, moi: `${s.noi_dung_moi}${s.gia_tri_moi ? ` — ${s.gia_tri_moi}` : ''}` }, ...(s.thay_doi_tham_so ? soSanhJson({}, s.thay_doi_tham_so).map((k) => ({ ...k, duong_dan: `Tham số ${k.duong_dan}` })) : [])],
    });
    for (const d of (s.tt_sua_doi_duyet ?? []) as any[]) {
      if (d.cap === 0 && d.y_kien === 'Phòng đề xuất') continue;
      suaDoi.push({ luc: d.luc, loai: 'sua_doi', tieuDe: `${ma}: ${QD[d.quyet_dinh] ?? d.quyet_dinh}${d.cap > 0 ? ` (cấp ${d.cap})` : ` (phòng ${d.phong_ban})`}${(d.vong ?? 1) > 1 ? ` · vòng ${d.vong}` : ''}`, nguoi: ten(d.nguoi), ghiChu: d.y_kien, khac: [] });
    }
  }
  const deXuat: MucLichSu[] = [];
  for (const d of (dxs.data ?? []) as any[]) {
    const qt = d.tt_quy_tac ?? {};
    const xoa = d.hanh_dong === 'xoa';
    const maQt = qt.ma ?? d.ma_quy_tac ?? '';
    deXuat.push({
      luc: d.created_at, loai: 'de_xuat', tieuDe: `Đề xuất ${xoa ? 'xoá' : 'sửa'} quy tắc ${maQt}`, nguoi: d.nguoi_de_xuat, ghiChu: d.trang_thai === 'cho_duyet' ? `Đang chờ cấp ${d.cap_cho}` : null,
      khac: [
        { duong_dan: 'Nội dung', cu: qt.noi_dung ?? null, moi: d.noi_dung_moi },
        { duong_dan: 'Giá trị', cu: qt.gia_tri ?? null, moi: d.gia_tri_moi },
        { duong_dan: 'Căn cứ', cu: qt.can_cu ?? null, moi: d.can_cu_moi },
      ].filter((k) => !xoa && k.moi !== null && JSON.stringify(k.cu) !== JSON.stringify(k.moi)),
    });
    for (const q of (d.tt_de_xuat_quy_tac_duyet ?? []) as any[]) {
      deXuat.push({ luc: q.luc, loai: 'de_xuat', tieuDe: `Đề xuất ${xoa ? 'xoá' : 'sửa'} quy tắc ${maQt}: ${QD[q.quyet_dinh] ?? q.quyet_dinh} (cấp ${q.cap})`, nguoi: q.nguoi_duyet, ghiChu: q.ly_do, khac: [] });
    }
  }
  // Audit: bỏ trùng (cùng thời điểm và hành động), bỏ các hành động đã có nguồn chi tiết hơn ở trên
  const daCo = new Set(['tuan_thu.de_xuat_sua_doi', 'tuan_thu.sua_doi_dong_y', 'tuan_thu.sua_doi_khong_dong_y', 'tuan_thu.de_xuat_sua_quy_tac', 'tuan_thu.de_xuat_xoa_quy_tac']);
  const thay = new Set<string>();
  const audit: MucLichSu[] = auditQ.flatMap((q) => ((q.data ?? []) as any[]))
    .filter((a) => !daCo.has(a.action) && !thay.has(`${a.created_at}|${a.action}|${a.entity_id}`) && thay.add(`${a.created_at}|${a.action}|${a.entity_id}`))
    .map(tuAudit);

  const ds = gopLichSu(thamSo, phienBan, suaDoi, deXuat, audit);
  const loi = [nk.error && 'nhật ký tham số (SQL 67)', dxs.error && 'đề xuất sửa quy tắc (SQL 80)'].filter(Boolean);
  return (
    <section className="card card-pad mb-6">
      <h2 className="card-title mb-1">Lịch sử thay đổi</h2>
      <p className="text-[12px] text-[var(--ink-3)] mb-3">Mọi thay đổi của hợp đồng này, mới nhất trước. Mở từng dòng để xem trường nào đổi, giá trị trước và sau.</p>
      {loi.length > 0 && <div className="callout callout-high text-[12px] mb-2">Chưa đọc được {loi.join(', ')}; các nguồn khác vẫn hiện.</div>}
      <LocLichSu ds={ds} />
    </section>
  );
}
