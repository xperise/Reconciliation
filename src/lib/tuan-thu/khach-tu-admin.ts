import { supabaseAdmin } from '@/lib/supabase/admin';
import { layHopDongAdmin, danhSachCongTyDaDuyet } from './corporate-api';
import { luuTep } from './xu-ly';
import { docHopDong } from './doc-hop-dong';
import { themOrg } from './to-chuc';

/** Mã khách tự sinh từ tên: bỏ dấu, chỉ chữ và số, tối đa 12 ký tự; trùng thì thêm số. */
export function maKhachTuTen(ten: string, daCo: Set<string>): string {
  const base = ten.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'KHACH';
  let ma = base, i = 2;
  while (daCo.has(ma)) ma = `${base.slice(0, 12 - String(i).length)}${i++}`;
  return ma;
}

/** Tạo hợp đồng nháp từ một công ty trên admin: lưu PDF rồi cho agent đọc (chờ chốt quy tắc). */
export async function taoHopDongTuAdminCore(orgId: string, corporateId: string, ma: string, nguoiId: string | null, cTruoc?: Awaited<ReturnType<typeof layHopDongAdmin>>): Promise<string> {
  const sb = supabaseAdmin();
  const c = cTruoc ?? await layHopDongAdmin(corporateId);
  if (!c.so_hop_dong) throw new Error('Công ty chưa có hợp đồng trên admin.');
  if (!c.file_url) throw new Error('Hợp đồng trên admin chưa có file PDF.');
  const hieuLuc = c.hieu_luc_tu ?? new Date().toISOString().slice(0, 7);
  const { data: hd, error } = await sb.from('tt_hop_dong').insert(themOrg({
    ma_khach: ma, ten_khach: c.ten_hien_thi || c.ten, so_hop_dong: c.so_hop_dong, ngay_ky: c.ngay_ky,
    ten_cong_ty_raw: c.ten, hieu_luc_tu: hieuLuc, trang_thai: 'dang_doc', tao_boi: nguoiId, corporate_id: c.corporate_id,
  }, orgId)).select('id').single();
  if (error || !hd) throw new Error(error?.message ?? 'Không tạo được hợp đồng.');
  const r = await fetch(c.file_url, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`Không tải được PDF (HTTP ${r.status}).`);
  const p = `tuan-thu/${ma}/hop-dong/${hd.id}/admin_${Date.now().toString(36)}.pdf`;
  await luuTep(p, Buffer.from(await r.arrayBuffer()), 'application/pdf');
  await sb.from('tt_hop_dong').update({ tep_hop_dong: [{ path: p, ten: `hop-dong-${c.so_hop_dong.replace(/[^\w-]+/g, '_')}.pdf` }], admin_dong_bo_luc: new Date().toISOString() }).eq('org_id', orgId).eq('id', hd.id);
  await docHopDong(hd.id);
  return hd.id;
}

/**
 * Quét các công ty đã duyệt trên admin; công ty nào chưa có trong tổ chức thì tạo hợp đồng nháp.
 * Giới hạn số công ty mới mỗi lần chạy để không quá thời gian; phần còn lại làm ở lần chạy sau.
 */
export async function quetKhachMoi(orgId: string, toiDa = 5): Promise<{ tim_thay: number; tao_moi: number; bo_qua_khong_co_file: number; loi: string[] }> {
  const sb = supabaseAdmin();
  const { data: da } = await sb.from('tt_hop_dong').select('corporate_id, ma_khach').eq('org_id', orgId);
  const corpDaCo = new Set((da ?? []).map((x: any) => x.corporate_id).filter(Boolean));
  const maDaCo = new Set((da ?? []).map((x: any) => x.ma_khach));
  const ds = await danhSachCongTyDaDuyet();
  const moi = ds.filter((c) => !corpDaCo.has(c.corporate_id));
  const loi: string[] = [];
  let taoMoi = 0, boQua = 0;
  for (const c of moi) {
    if (taoMoi >= toiDa) break;
    try {
      // Chỉ lấy công ty có hợp đồng và file PDF trên admin; không có thì bỏ qua (không báo lỗi)
      const chiTiet = await layHopDongAdmin(c.corporate_id);
      if (!chiTiet.so_hop_dong || !chiTiet.file_url) { boQua++; continue; }
      const ma = maKhachTuTen(c.ten_hien_thi || c.ten, maDaCo);
      await taoHopDongTuAdminCore(orgId, c.corporate_id, ma, null, chiTiet);
      maDaCo.add(ma); taoMoi++;
    } catch (e) { loi.push(`${c.ten}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return { tim_thay: moi.length, tao_moi: taoMoi, bo_qua_khong_co_file: boQua, loi };
}
