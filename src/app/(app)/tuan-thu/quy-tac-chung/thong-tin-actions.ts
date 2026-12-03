'use server';

/** Thông tin chung (admin) và lựa chọn đối chiếu của từng hợp đồng (đặc tả A.7, SQL 94). */
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { batBuoc, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { writeAudit } from '@/lib/audit';
import { NGUONG_GOI_Y } from '@/lib/tuan-thu/quy-tac-chung';
import { datTheoDuong, demCungGiaTri, duongDanHopLe, layTheoDuong } from '@/lib/tuan-thu/thong-tin-chung';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };
const CAN_SQL = 'Cần chạy SQL 94 (94_tuan_thu_thong_tin_chung.sql) trên Supabase.';
const lam = async (fn: () => Promise<KQ>): Promise<KQ> => {
  try { return await fn(); } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    return { ok: false, loi: /tt_thong_tin_chung|tt_doi_chieu_chung|schema cache/i.test(m) ? CAN_SQL : m };
  }
};

/** Admin lưu bộ thông tin chung (thay toàn bộ danh sách). Giá trị trống = trường không đối chiếu. */
export async function luuThongTinChung(ds: { duong_dan: string; ten: string; gia_tri: string }[]): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    if (!(n.laAdmin || coQuyen(n, 'quan_tri'))) throw new Error('Chỉ admin sửa thông tin chung.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const dong = ds.map((d) => ({ duong_dan: d.duong_dan.trim(), ten: d.ten.trim() || d.duong_dan.trim(), gia_tri: d.gia_tri.trim() || null }));
    for (const d of dong) if (!duongDanHopLe(d.duong_dan)) throw new Error(`Đường dẫn "${d.duong_dan}" không hợp lệ (chữ thường, số, gạch dưới, ngăn bằng dấu chấm).`);
    if (new Set(dong.map((d) => d.duong_dan)).size !== dong.length) throw new Error('Có đường dẫn bị trùng.');
    const { data: cu, error: e0 } = await sb.from('tt_thong_tin_chung').select('*').eq('org_id', org);
    if (e0) throw new Error(e0.message);
    const bo = ((cu ?? []) as any[]).map((x) => x.duong_dan).filter((d) => !dong.some((x) => x.duong_dan === d));
    if (bo.length) await sb.from('tt_thong_tin_chung').delete().eq('org_id', org).in('duong_dan', bo);
    if (dong.length) {
      const { error } = await sb.from('tt_thong_tin_chung').upsert(dong.map((d) => ({ ...d, org_id: org, nguoi_sua: n.email, updated_at: new Date().toISOString() })), { onConflict: 'org_id,duong_dan' });
      if (error) throw new Error(error.message);
    }
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_thong_tin_chung', entity: 'tt_thong_tin_chung', entityId: org, before: { ds: cu ?? [] }, after: { ds: dong } });
    revalidatePath('/tuan-thu', 'layout');
    return { ok: true, thongBao: 'Đã lưu thông tin chung.' };
  });
}

/**
 * Chọn cho một trường khác giá trị chung của hợp đồng: dùng giá trị chung / giữ riêng / nhập khác.
 * Dùng chung hoặc nhập khác sửa tham số bản nháp (trước kích hoạt) và ghi nhật ký tham số; hợp đồng đã kích hoạt
 * chỉ chọn được giữ riêng (đổi tham số qua đề xuất sửa đổi). Mọi lựa chọn ghi người, thời điểm, giá trị.
 */
export async function chonDoiChieuChung(hopDongId: string, duongDan: string, chon: 'chung' | 'rieng' | 'khac', giaTriKhac?: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: tt, error: e0 } = await sb.from('tt_thong_tin_chung').select('*').eq('org_id', org).eq('duong_dan', duongDan).maybeSingle();
    if (e0) throw new Error(e0.message);
    if (!tt) throw new Error('Trường này không còn trong thông tin chung.');
    const { data: hd } = await sb.from('tt_hop_dong').select('id, ma_khach, trang_thai').eq('org_id', org).eq('id', hopDongId).single();
    if (!hd) throw new Error('Không tìm thấy hợp đồng.');
    const { data: bos } = await sb.from('tt_bo_quy_tac').select('id, phien_ban, tham_so').eq('org_id', org).eq('hop_dong_id', hopDongId).order('phien_ban', { ascending: false });
    const hienHanh = (bos ?? [])[0] as any;
    if (!hienHanh) throw new Error('Hợp đồng chưa có tham số.');
    const giaTriHd = layTheoDuong(hienHanh.tham_so, duongDan);
    let giaTriChon: unknown = giaTriHd;
    if (chon !== 'rieng') {
      if (hd.trang_thai === 'hieu_luc' || hd.trang_thai === 'het_hieu_luc') throw new Error('Hợp đồng đã kích hoạt — đổi tham số qua đề xuất sửa đổi; ở đây chỉ chọn được giữ riêng.');
      const bn = ((bos ?? []) as any[]).find((b) => b.phien_ban === 1);
      if (!bn) throw new Error('Chưa có bản nháp tham số.');
      const tho = chon === 'chung' ? tt.gia_tri : (giaTriKhac ?? '').trim();
      if (tho == null || tho === '') throw new Error('Nhập giá trị.');
      // Giữ kiểu số nếu tham số hiện tại là số
      giaTriChon = typeof giaTriHd === 'number' && typeof tho === 'string' && tho.trim() !== '' && !Number.isNaN(Number(tho)) ? Number(tho) : tho;
      const cu = layTheoDuong(bn.tham_so, duongDan);
      if (JSON.stringify(cu) !== JSON.stringify(giaTriChon)) {
        const { error } = await sb.from('tt_bo_quy_tac').update({ tham_so: datTheoDuong(bn.tham_so ?? {}, duongDan, giaTriChon) }).eq('id', bn.id);
        if (error) throw new Error(error.message);
        const nk = { org_id: org, hop_dong_id: hopDongId, duong_dan: duongDan, gia_tri_cu: cu ?? null, gia_tri_moi: giaTriChon, ly_do: chon === 'chung' ? 'Đối chiếu thông tin chung: dùng giá trị chung' : 'Đối chiếu thông tin chung: nhập giá trị khác', nguoi_email: n.email };
        const { error: eNk } = await sb.from('tt_tham_so_nhat_ky').insert({ ...nk, nguon: 'doi_chieu_chung' });
        if (eNk) await sb.from('tt_tham_so_nhat_ky').insert({ ...nk, nguon: 'nguoi_sua' }); // chưa chạy SQL 94: ghi như người sửa
      }
    }
    const { error } = await sb.from('tt_doi_chieu_chung').upsert({
      org_id: org, hop_dong_id: hopDongId, duong_dan: duongDan, gia_tri_chung: tt.gia_tri, gia_tri_hop_dong: giaTriHd ?? null,
      chon, gia_tri_chon: giaTriChon ?? null, nguoi_email: n.email, luc: new Date().toISOString(),
    }, { onConflict: 'hop_dong_id,duong_dan' });
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.doi_chieu_chung', entity: 'tt_hop_dong', entityId: hopDongId, before: { hop_dong_id: hopDongId, duong_dan: duongDan, gia_tri: giaTriHd ?? null }, after: { hop_dong_id: hopDongId, duong_dan: duongDan, chon, gia_tri: giaTriChon ?? null, gia_tri_chung: tt.gia_tri } });

    let thongBao = chon === 'chung' ? 'Đã dùng giá trị chung.' : chon === 'khac' ? 'Đã ghi giá trị khác (riêng của khách).' : 'Đã giữ giá trị riêng của hợp đồng.';
    if (chon !== 'chung') {
      // Khác này có lặp ở khách khác không → gợi ý sửa thông tin chung hoặc giữ riêng
      const { data: tatCa } = await sb.from('tt_bo_quy_tac').select('hop_dong_id, phien_ban, tham_so').eq('org_id', org).neq('hop_dong_id', hopDongId);
      const moiNhat = new Map<string, any>();
      for (const b of (tatCa ?? []) as any[]) if (!moiNhat.has(b.hop_dong_id) || moiNhat.get(b.hop_dong_id).phien_ban < b.phien_ban) moiNhat.set(b.hop_dong_id, b);
      const so = demCungGiaTri(Array.from(moiNhat.values()).map((b) => b.tham_so), duongDan, giaTriChon);
      if (so >= NGUONG_GOI_Y) thongBao += ` Giá trị này cũng có ở ${so} khách khác — cân nhắc sửa thông tin chung (trang Quy tắc chung) hoặc giữ riêng.`;
    }
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao };
  });
}
