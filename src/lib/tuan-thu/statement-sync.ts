import { supabaseAdmin } from '@/lib/supabase/admin';
import { chiaKhoang, layKhoang, locTheoCorporate, thuLai, type DichVuStatement, type KhoangNgay } from './statement-loc';
import { tokenAdmin, xoaTokenAdmin } from './admin-session';
import { COT_KHACH_SAN, COT_VE, khachSanSangRaw, veSangRaw, xlsxTu } from './statement-map';
import { thamSoHieuLuc } from './db';
import { thongBaoPhong } from './thong-bao';

/**
 * Đồng bộ một kỳ (YYYY-MM) cho các hợp đồng đã liên kết corporate_id:
 *  1. Gọi Beautiful một lần cho mỗi dịch vụ và mỗi khoảng ngày của kỳ (không gọi theo từng khách).
 *  2. Mỗi khoảng thử lại tối đa 3 lần. Khoảng vẫn lỗi thì ghi lại và đánh dấu "thiếu" cho mọi khách của dịch vụ đó.
 *  3. Lọc theo corporate_id của từng khách ngay trong bộ nhớ; không lưu dòng của khách khác.
 *  4. Ghi trạng thái (khách, kỳ, dịch vụ) và tạo lần chạy bảng kê; báo phòng Kế toán khi có khách thiếu dữ liệu.
 *
 * Nguồn API: tài liệu "API dùng trong 4 trang Statement" (hotel, flight dùng booking_date_start/end, Unix giây).
 * Taxi (Card Core) và Be chưa đưa vào đồng bộ tự động vì chưa có cấu trúc raw tương ứng trong bộ xử lý.
 */

export type HopDongDongBo = { id: string; ma_khach: string; corporate_id: string };
export type KetQuaKy = { ky: string; khach: { ma: string; trang_thai: Record<string, 'du' | 'thieu' | 'khong_co_gd'>; lan_chay_id: string | null }[]; loi: string[] };

const DICH_VU: DichVuStatement[] = ['hotel', 'flight'];

/** Mốc đầu và cuối kỳ theo giờ Việt Nam, tính bằng Unix giây. */
export function khoangKy(ky: string): { tu: number; den: number } {
  const [y, m] = ky.split('-').map(Number);
  const dau = Date.UTC(y, m - 1, 1) / 1000 - 7 * 3600;
  const sau = Date.UTC(y, m, 1) / 1000 - 7 * 3600;
  return { tu: dau, den: sau - 1 };
}

async function layCoThuLai(dv: DichVuStatement, k: KhoangNgay, base: string): Promise<any[]> {
  return thuLai(async () => {
    const t = await tokenAdmin();
    try { return await layKhoang(dv, k, t, { baseUrl: base, timeoutMs: 60_000 }); }
    catch (e: any) { if (e?.code === 401) xoaTokenAdmin(); throw e; }
  }, 3);
}

export async function dongBoKy(orgId: string, ky: string, hopDongs: HopDongDongBo[]): Promise<KetQuaKy> {
  const sb = supabaseAdmin();
  const base = process.env.UTS_CHATBOT_API_URL;
  if (!base) throw new Error('Thiếu UTS_CHATBOT_API_URL (URL report của Beautiful).');
  const ketQua: KetQuaKy = { ky, khach: [], loi: [] };
  if (!hopDongs.length) return ketQua;
  const { tu, den } = khoangKy(ky);
  const khoangs = chiaKhoang(tu, den);

  // 1–2. Lấy dữ liệu một lần cho mỗi dịch vụ, ghi nhận khoảng lỗi
  const tatCa: Record<DichVuStatement, any[]> = { hotel: [], flight: [], be: [] };
  const loiTheoDv: Record<string, { tu: number; den: number; loi: string; so_lan: number }[]> = {};
  for (const dv of DICH_VU) {
    loiTheoDv[dv] = [];
    for (const k of khoangs) {
      try { tatCa[dv].push(...(await layCoThuLai(dv, k, base))); }
      catch (e) {
        const loi = e instanceof Error ? e.message : String(e);
        loiTheoDv[dv].push({ tu: k.tu, den: k.den, loi, so_lan: 3 });
        ketQua.loi.push(`${dv} ${new Date(k.tu * 1000).toISOString().slice(0, 10)}: ${loi}`);
      }
    }
  }

  // 3–4. Từng khách: lọc, ghi trạng thái, tạo lần chạy
  for (const hd of hopDongs) {
    const trang: Record<string, 'du' | 'thieu' | 'khong_co_gd'> = {};
    const dongKhach: Record<string, any[]> = {};
    for (const dv of DICH_VU) {
      const rows = locTheoCorporate(tatCa[dv], new Set([hd.corporate_id]));
      dongKhach[dv] = rows;
      const loi = loiTheoDv[dv];
      trang[dv] = loi.length ? 'thieu' : rows.length ? 'du' : 'khong_co_gd';
      await sb.from('tt_statement_trang_thai').upsert({
        org_id: orgId, hop_dong_id: hd.id, ky, dich_vu: dv, trang_thai: loi.length ? 'thieu' : 'du',
        khoang_loi: loi, loi_cuoi: loi.length ? loi[loi.length - 1].loi : null, so_dong: rows.length, cap_nhat_luc: new Date().toISOString(),
      }, { onConflict: 'org_id,hop_dong_id,ky,dich_vu' });
    }
    let lanChayId: string | null = null;
    const coGd = DICH_VU.some((dv) => dongKhach[dv].length > 0);
    // Đã có lần chạy cho khách và kỳ này thì không tạo thêm; dữ liệu trạng thái vẫn được cập nhật
    const { data: cu } = await sb.from('tt_lan_chay').select('id').eq('org_id', orgId).eq('hop_dong_id', hd.id).eq('thang', ky).is('dot', null).order('created_at', { ascending: false }).limit(1);
    if (cu?.length) lanChayId = cu[0].id;
    else if (coGd) lanChayId = await taoLanChayTuDong(orgId, hd, ky, dongKhach, trang);
    ketQua.khach.push({ ma: hd.ma_khach, trang_thai: trang, lan_chay_id: lanChayId });
    const thieu = DICH_VU.filter((dv) => trang[dv] === 'thieu');
    if (thieu.length) {
      await thongBaoPhong(orgId, ['ke_toan'], {
        tieuDe: `Thiếu dữ liệu ${hd.ma_khach} kỳ ${ky}: ${thieu.map((d) => d === 'hotel' ? 'Khách sạn' : 'Vé máy bay').join(', ')}`,
        noiDung: 'Hệ thống đã thử lại nhưng vẫn không lấy đủ dữ liệu. Bảng kê vẫn được tạo; bạn có thể duyệt có ghi nhận, hoặc thử lại khoảng lỗi trên lần chạy.',
        lienKet: lanChayId ? `/tuan-thu/chay/${lanChayId}` : '/tuan-thu/viec',
        entity: 'tt_hop_dong', entityId: hd.id,
      });
    }
  }
  return ketQua;
}

/** Tạo lần chạy bảng kê từ dữ liệu đã lọc, giống đường đi khi người dùng upload file. */
async function taoLanChayTuDong(orgId: string, hd: HopDongDongBo, ky: string, dongKhach: Record<string, any[]>, trang: Record<string, string>): Promise<string> {
  const { ghiRaw } = await import('@/app/(app)/tuan-thu/actions');
  const { xuLyLanChay } = await import('./xu-ly');
  const sb = supabaseAdmin();
  const { phien_ban } = await thamSoHieuLuc(hd.id, ky);
  const { data: lc, error } = await sb.from('tt_lan_chay').insert({
    org_id: orgId, hop_dong_id: hd.id, thang: ky, dot: null, phien_ban_quy_tac: phien_ban, che_do: 'raw',
  }).select('id').single();
  if (error || !lc) throw new Error(error?.message ?? 'Không tạo được lần chạy tự động.');
  const files: File[] = [];
  if (dongKhach.hotel.length) files.push(new File([new Uint8Array(await xlsxTu(COT_KHACH_SAN, khachSanSangRaw(dongKhach.hotel), 'khach_san'))], `hotel_${ky}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  if (dongKhach.flight.length) files.push(new File([new Uint8Array(await xlsxTu(COT_VE, veSangRaw(dongKhach.flight), 've_may_bay'))], `flight_${ky}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const { paths, ten } = await ghiRaw(lc.id, hd.ma_khach, ky, files, []);
  await sb.from('tt_lan_chay').update({ raw_paths: paths, raw_ten: ten }).eq('id', lc.id);
  const thieu = Object.entries(trang).filter(([, v]) => v === 'thieu').map(([k]) => k);
  if (thieu.length) await sb.from('tt_nhat_ky_lan_chay').insert({ org_id: orgId, lan_chay_id: lc.id, vong: 1, loai: 'thieu_du_lieu', noi_dung: `Thiếu dữ liệu từ Beautiful: ${thieu.join(', ')}. Đã tạo bảng kê từ phần lấy được.` });
  await xuLyLanChay(lc.id);
  return lc.id;
}

