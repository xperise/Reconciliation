import { supabaseAdmin } from '@/lib/supabase/admin';
import { layHopDongAdmin, danhSachCongTyDaDuyet, type HopDongAdmin } from './corporate-api';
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

/** Khoá so sánh tên / số hợp đồng: bỏ dấu, viết hoa, chỉ giữ chữ và số. */
export const khoaSoSanh = (s: string | null | undefined) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Lỗi do chưa chạy migration thêm cột liên kết admin (72, 73): đổi sang thông báo tiếng Việt chỉ rõ file SQL cần chạy. */
export const CAN_CHAY_SQL = 'Cơ sở dữ liệu chưa có cột liên kết admin: cần chạy trên Supabase (SQL Editor) lần lượt supabase/migrations/72_tuan_thu_corporate_id.sql, 73_tuan_thu_dong_bo_admin.sql, 74_tuan_thu_thu_lai_khoang.sql rồi bấm lại.';
const thieuCot = (m?: string | null) => !!m && /(corporate_id|admin_dong_bo_luc).*(schema cache|does not exist)|column .*(corporate_id|admin_dong_bo_luc)/i.test(m);

/** Tải mọi file PDF của hợp đồng về bộ nhớ trước khi ghi gì vào hệ thống (lỗi thì không để lại dữ liệu dở). */
async function taiPdfAdmin(c: HopDongAdmin): Promise<{ ten: string; buf: Buffer }[]> {
  const tep = c.tep?.length ? c.tep : c.file_url ? [{ url: c.file_url, ten: 'hop-dong.pdf' }] : [];
  if (!tep.length) throw new Error('Hợp đồng trên admin chưa có file PDF.');
  const out: { ten: string; buf: Buffer }[] = [];
  for (const t of tep) {
    const r = await fetch(t.url, { signal: AbortSignal.timeout(60_000) });
    if (r.status === 403 || r.status === 404) throw new Error(`File "${t.ten}" trên admin không mở được (HTTP ${r.status}; kho lưu trữ báo từ chối truy cập, thường do file đã bị xoá hoặc upload chưa xong). Mở công ty trên admin để tải lại file hợp đồng, hoặc tải PDF thủ công trong Tuân thủ.`);
    if (!r.ok) throw new Error(`Không tải được file "${t.ten}" từ admin (HTTP ${r.status}).`);
    out.push({ ten: t.ten, buf: Buffer.from(await r.arrayBuffer()) });
  }
  return out;
}

/**
 * Tạo hợp đồng nháp từ một công ty trên admin: tải PDF, tạo hợp đồng, lưu file; `doc` = true thì cho agent đọc ngay.
 * Không đọc ngay thì hợp đồng ở trạng thái "Agent đang đọc" chờ gọi /api/tuan-thu/doc-hop-dong.
 */
export async function taoHopDongTuAdminCore(orgId: string, corporateId: string, ma: string, nguoiId: string | null,
  cTruoc?: HopDongAdmin, doc = true): Promise<string> {
  const sb = supabaseAdmin();
  const c = cTruoc ?? await layHopDongAdmin(corporateId);
  if (!c.so_hop_dong) throw new Error('Công ty chưa có hợp đồng trên admin.');
  const files = await taiPdfAdmin(c);
  const hieuLuc = c.hieu_luc_tu ?? new Date().toISOString().slice(0, 7);
  const { data: hd, error } = await sb.from('tt_hop_dong').insert(themOrg({
    ma_khach: ma, ten_khach: c.ten_hien_thi || c.ten, so_hop_dong: c.so_hop_dong, ngay_ky: c.ngay_ky,
    ten_cong_ty_raw: c.ten, hieu_luc_tu: hieuLuc, trang_thai: doc ? 'dang_doc' : 'loi', loi_doc: doc ? null : 'Chờ agent đọc — bấm "Đọc lại" để đọc.', tao_boi: nguoiId, corporate_id: c.corporate_id,
  }, orgId)).select('id').single();
  if (thieuCot(error?.message)) throw new Error(CAN_CHAY_SQL);
  if (error || !hd) throw new Error(/duplicate|unique/i.test(error?.message ?? '') ? 'Khách này đã có hợp đồng cùng số hoặc cùng công ty trên admin.' : error?.message ?? 'Không tạo được hợp đồng.');
  try {
    const goc = `tuan-thu/${ma.replace(/[^A-Za-z0-9_-]/g, '_')}/hop-dong/${hd.id}`, dau = Date.now().toString(36);
    const tep: { path: string; ten: string }[] = [];
    for (let i = 0; i < files.length; i++) {
      const p = `${goc}/admin_${dau}_${i + 1}.pdf`;
      await luuTep(p, files[i].buf, 'application/pdf');
      tep.push({ path: p, ten: files[i].ten });
    }
    const { error: e2 } = await sb.from('tt_hop_dong').update({ tep_hop_dong: tep, admin_dong_bo_luc: new Date().toISOString() }).eq('org_id', orgId).eq('id', hd.id);
    if (e2) throw new Error(thieuCot(e2.message) ? CAN_CHAY_SQL : e2.message);
  } catch (e) {
    // Lưu file lỗi: xoá hợp đồng vừa tạo để lần sau tạo lại được (không để dòng kẹt "đang đọc")
    await sb.from('tt_hop_dong').delete().eq('org_id', orgId).eq('id', hd.id);
    throw e;
  }
  if (doc) await docHopDong(hd.id);
  return hd.id;
}

export type KetQuaQuet = {
  tim_thay: number;              // công ty đã duyệt, có hợp đồng + PDF, chưa có trong hệ thống
  tao_moi: number;
  tao: { id: string; ma_khach: string; ten: string }[];
  da_doc: number;                // số hợp đồng agent đã đọc xong ngay trong lượt này
  con_lai: number;               // còn chưa tạo (vượt giới hạn lượt) — chạy lại để lấy tiếp
  bo_qua_khong_co_file: number;  // công ty đã duyệt nhưng chưa có hợp đồng hoặc file PDF
  co_the_trung: string[];        // trùng tên / số hợp đồng với hợp đồng chưa liên kết corporate_id: không tạo, cần liên kết tay
  loi: string[];
};

/**
 * Quét công ty đã duyệt trên admin; công ty có hợp đồng + PDF mà tổ chức chưa có thì tạo hợp đồng nháp.
 *  - Danh sách admin đã kèm hợp đồng nên không gọi chi tiết từng công ty.
 *  - Bỏ qua công ty trùng tên pháp nhân / số hợp đồng với hợp đồng đang có nhưng chưa liên kết corporate_id (tránh tạo trùng).
 *  - `docNgay` = false (nút trên web): chỉ tạo nháp và lưu PDF, trình duyệt gọi agent đọc từng hợp đồng sau (mỗi lượt một request).
 *    `docNgay` = true (cron): đọc lần lượt cho tới khi gần hết `hanDocMs`; hợp đồng chưa kịp đọc giữ trạng thái chờ đọc.
 */
export async function quetKhachMoi(orgId: string, toiDa = 5, tuyChon: { docNgay?: boolean; hanDocMs?: number } = {}): Promise<KetQuaQuet> {
  const docNgay = tuyChon.docNgay ?? true;
  const batDau = Date.now(), han = tuyChon.hanDocMs ?? 200_000;
  const sb = supabaseAdmin();
  const { data: da, error: eDa } = await sb.from('tt_hop_dong').select('corporate_id, ma_khach, ten_khach, ten_cong_ty_raw, so_hop_dong').eq('org_id', orgId);
  // Chưa chạy SQL 72: dừng sớm với một thông báo rõ (trước đây mỗi công ty báo lỗi tiếng Anh và bỏ qua kiểm tra trùng)
  if (eDa) throw new Error(thieuCot(eDa.message) ? CAN_CHAY_SQL : `Không đọc được danh sách hợp đồng: ${eDa.message}`);
  const dsDa = (da ?? []) as any[];
  const corpDaCo = new Set(dsDa.map((x) => x.corporate_id).filter(Boolean));
  const maDaCo = new Set(dsDa.map((x) => x.ma_khach));
  const chuaLienKet = dsDa.filter((x) => !x.corporate_id);
  const ds = await danhSachCongTyDaDuyet();
  const coHopDong = ds.filter((c) => c.so_hop_dong && c.tep.length);
  const moi = coHopDong.filter((c) => !corpDaCo.has(c.corporate_id));
  const kq: KetQuaQuet = { tim_thay: moi.length, tao_moi: 0, tao: [], da_doc: 0, con_lai: 0,
    bo_qua_khong_co_file: ds.length - coHopDong.length, co_the_trung: [], loi: [] };
  for (const c of moi) {
    const trung = chuaLienKet.find((x) => {
      const ten = [khoaSoSanh(x.ten_cong_ty_raw), khoaSoSanh(x.ten_khach)].filter(Boolean);
      return ten.includes(khoaSoSanh(c.ten)) || (c.ten_hien_thi && ten.includes(khoaSoSanh(c.ten_hien_thi)))
        || (khoaSoSanh(x.so_hop_dong) && khoaSoSanh(x.so_hop_dong) === khoaSoSanh(c.so_hop_dong));
    });
    if (trung) { kq.co_the_trung.push(`${c.ten_hien_thi || c.ten} có thể là hợp đồng ${trung.ma_khach} (${trung.so_hop_dong}) đang có: mở hợp đồng ${trung.ma_khach} và điền corporate_id ${c.corporate_id}`); continue; }
    if (kq.tao_moi >= toiDa) { kq.con_lai++; continue; }
    try {
      const ma = maKhachTuTen(c.ten_hien_thi || c.ten, maDaCo);
      const id = await taoHopDongTuAdminCore(orgId, c.corporate_id, ma, null, c, false);
      maDaCo.add(ma); kq.tao_moi++; kq.tao.push({ id, ma_khach: ma, ten: c.ten_hien_thi || c.ten });
    } catch (e) { kq.loi.push(`${c.ten_hien_thi || c.ten}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (docNgay) {
    for (const t of kq.tao) {
      if (Date.now() - batDau > han) break;   // gần hết thời gian: để lượt sau / người bấm đọc lại
      try { await docHopDong(t.id); kq.da_doc++; }
      catch (e) { kq.loi.push(`${t.ma_khach} (agent đọc): ${e instanceof Error ? e.message : String(e)}`); }
    }
  }
  return kq;
}
