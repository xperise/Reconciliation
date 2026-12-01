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
export type KetQuaKy = { ky: string; khach: { ma: string; trang_thai: Record<string, 'du' | 'thieu' | 'khong_co_gd'>; lan_chay_id: string | null; ghi_chu: string }[]; loi: string[] };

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
      try { const rows = await layCoThuLai(dv, k, base); tatCa[dv].push(...rows); await luuKhoangKhach(orgId, hopDongs, ky, dv, k, rows); }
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
    let ghiChu: string;
    if (cu?.length) { lanChayId = cu[0].id; ghiChu = 'Đã có lần chạy cho kỳ này nên không tạo thêm'; }
    else if (coGd) { lanChayId = await taoLanChayTuDong(orgId, hd, ky, dongKhach, trang); ghiChu = 'Đã tạo lần chạy mới'; }
    else ghiChu = 'Không có giao dịch trong kỳ nên không tạo lần chạy';
    ketQua.khach.push({ ma: hd.ma_khach, trang_thai: trang, lan_chay_id: lanChayId, ghi_chu: ghiChu });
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
  const { pinAgentChung } = await import('./agent-chung');
  const { data: lc, error } = await sb.from('tt_lan_chay').insert({
    org_id: orgId, hop_dong_id: hd.id, thang: ky, dot: null, phien_ban_quy_tac: phien_ban, che_do: 'raw',
    agent_chung_phien_ban: await pinAgentChung(orgId),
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



/** Lưu dòng của từng khách trong một khoảng ngày (thay thế dòng cũ của khoảng đó). */
async function luuKhoangKhach(orgId: string, hopDongs: HopDongDongBo[], ky: string, dv: DichVuStatement, k: KhoangNgay, rows: any[]) {
  const sb = supabaseAdmin();
  for (const hd of hopDongs) {
    const f = locTheoCorporate(rows, new Set([hd.corporate_id]));
    await sb.from('tt_statement_khoang').delete().eq('org_id', orgId).eq('hop_dong_id', hd.id).eq('ky', ky).eq('dich_vu', dv).eq('tu', k.tu);
    if (f.length) await sb.from('tt_statement_khoang').insert({ org_id: orgId, hop_dong_id: hd.id, ky, dich_vu: dv, tu: k.tu, den: k.den, so_dong: f.length, dong: f });
  }
}

/**
 * Thử lại các khoảng ngày lỗi của một kỳ và một dịch vụ, cho mọi khách đã liên kết.
 * Khoảng thành công được gỡ khỏi danh sách lỗi; trạng thái khách cập nhật theo.
 */
export async function thuLaiKyDv(orgId: string, ky: string, dv: DichVuStatement): Promise<{ khoang_ok: number; khoang_loi: number; loi: string[] }> {
  const sb = supabaseAdmin();
  const base = process.env.UTS_CHATBOT_API_URL;
  if (!base) throw new Error('Thiếu UTS_CHATBOT_API_URL.');
  const { data: trang } = await sb.from('tt_statement_trang_thai').select('hop_dong_id, khoang_loi').eq('org_id', orgId).eq('ky', ky).eq('dich_vu', dv).eq('trang_thai', 'thieu');
  const cua = (trang ?? []) as any[];
  const cacKhoang = new Map<number, KhoangNgay>();
  for (const t of cua) for (const x of (t.khoang_loi ?? []) as any[]) cacKhoang.set(x.tu, { tu: x.tu, den: x.den });
  const { data: hds } = await sb.from('tt_hop_dong').select('id, ma_khach, corporate_id').eq('org_id', orgId).eq('trang_thai', 'hieu_luc').not('corporate_id', 'is', null);
  const hopDongs = (hds ?? []) as HopDongDongBo[];
  const thanhCong = new Set<number>();
  const loi: string[] = [];
  for (const k of cacKhoang.values()) {
    try {
      const rows = await layCoThuLai(dv, k, base);
      await luuKhoangKhach(orgId, hopDongs, ky, dv, k, rows);
      thanhCong.add(k.tu);
    } catch (e) { loi.push(`${new Date(k.tu * 1000).toISOString().slice(0, 10)}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  for (const t of cua) {
    const conLai = ((t.khoang_loi ?? []) as any[]).filter((x) => !thanhCong.has(x.tu));
    await sb.from('tt_statement_trang_thai').update({ khoang_loi: conLai, trang_thai: conLai.length ? 'thieu' : 'du', loi_cuoi: loi.length ? loi[loi.length - 1] : null, cap_nhat_luc: new Date().toISOString() })
      .eq('org_id', orgId).eq('hop_dong_id', t.hop_dong_id).eq('ky', ky).eq('dich_vu', dv);
  }
  return { khoang_ok: thanhCong.size, khoang_loi: cacKhoang.size - thanhCong.size, loi };
}

/**
 * Làm lại file raw và phân tích lại lần chạy từ dữ liệu đã lưu theo khoảng.
 * Chỉ làm khi bảng kê còn ở bước kế toán (chưa duyệt).
 */
export async function taoLaiRawLanChay(orgId: string, lanId: string): Promise<{ so_dong: number }> {
  const { ghiRaw } = await import('@/app/(app)/tuan-thu/actions');
  const { xuLyLanChay } = await import('./xu-ly');
  const sb = supabaseAdmin();
  const { data: lc } = await sb.from('tt_lan_chay').select('id, hop_dong_id, thang, buoc').eq('org_id', orgId).eq('id', lanId).single();
  if (!lc) throw new Error('Không tìm thấy lần chạy.');
  if (lc.buoc !== 'cho_ke_toan') throw new Error('Chỉ làm lại khi bảng kê còn ở bước kế toán.');
  const { data: hd } = await sb.from('tt_hop_dong').select('ma_khach').eq('org_id', orgId).eq('id', lc.hop_dong_id).single();
  const docDv = async (dv: DichVuStatement) => {
    const { data } = await sb.from('tt_statement_khoang').select('dong').eq('org_id', orgId).eq('hop_dong_id', lc.hop_dong_id).eq('ky', lc.thang).eq('dich_vu', dv).order('tu');
    return ((data ?? []) as any[]).flatMap((x) => x.dong as any[]);
  };
  const hotel = await docDv('hotel'), flight = await docDv('flight');
  if (!hotel.length && !flight.length) throw new Error('Chưa có dữ liệu đã lưu cho kỳ này để làm lại.');
  const files: File[] = [];
  const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (hotel.length) files.push(new File([new Uint8Array(await xlsxTu(COT_KHACH_SAN, khachSanSangRaw(hotel), 'khach_san'))], `hotel_${lc.thang}.xlsx`, { type: XLSX_TYPE }));
  if (flight.length) files.push(new File([new Uint8Array(await xlsxTu(COT_VE, veSangRaw(flight), 've_may_bay'))], `flight_${lc.thang}.xlsx`, { type: XLSX_TYPE }));
  const { paths, ten } = await ghiRaw(lc.id, hd?.ma_khach ?? 'KHACH', lc.thang, files, []);
  await sb.from('tt_lan_chay').update({ raw_paths: paths, raw_ten: ten }).eq('org_id', orgId).eq('id', lc.id);
  await sb.from('tt_nhat_ky_lan_chay').insert({ org_id: orgId, lan_chay_id: lc.id, vong: null, loai: 'lam_lai_raw', noi_dung: `Làm lại bảng kê từ dữ liệu đã lấy: ${hotel.length} dòng khách sạn, ${flight.length} dòng vé. Cảnh báo được phân tích lại.` });
  await xuLyLanChay(lc.id);
  return { so_dong: hotel.length + flight.length };
}

/**
 * Đồng bộ một kỳ theo từng phần để không vượt thời gian cho phép của một lần gọi.
 * Danh sách việc cố định: trước là các khoảng ngày (dịch vụ × khoảng), sau là từng khách (tạo lần chạy).
 * Mỗi lần gọi làm đúng `soLuong` việc bắt đầu từ `bat`; trả về `tiep` để giao diện gọi tiếp.
 */
export async function dongBoTungPhan(orgId: string, ky: string, hopDongs: HopDongDongBo[], bat: number, soLuong: number) {
  const sb = supabaseAdmin();
  const base = process.env.UTS_CHATBOT_API_URL;
  if (!base) throw new Error('Thiếu UTS_CHATBOT_API_URL (URL report của Beautiful).');
  const { tu, den } = khoangKy(ky);
  const khoangs = chiaKhoang(tu, den);
  const viec: ({ t: 'khoang'; dv: DichVuStatement; k: KhoangNgay } | { t: 'khach'; hd: HopDongDongBo })[] = [];
  for (const dv of DICH_VU) for (const k of khoangs) viec.push({ t: 'khoang', dv, k });
  for (const hd of hopDongs) viec.push({ t: 'khach', hd });
  const het = Math.min(bat + soLuong, viec.length);
  const loi: string[] = [];
  const khachXong: { ma: string; ghi_chu: string; lan_chay_id: string | null }[] = [];

  for (let i = bat; i < het; i++) {
    const v = viec[i];
    if (v.t === 'khoang') {
      try {
        const rows = await layCoThuLai(v.dv, v.k, base);
        await luuKhoangKhach(orgId, hopDongs, ky, v.dv, v.k, rows);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        loi.push(`${v.dv} ${new Date(v.k.tu * 1000).toISOString().slice(0, 10)}: ${msg}`);
        // Ghi khoảng lỗi cho mọi khách của kỳ (vì chưa lọc được theo khách)
        for (const hd of hopDongs) {
          const { data: cu } = await sb.from('tt_statement_trang_thai').select('khoang_loi').eq('org_id', orgId).eq('hop_dong_id', hd.id).eq('ky', ky).eq('dich_vu', v.dv).maybeSingle();
          const ds = ((cu?.khoang_loi ?? []) as any[]).filter((x) => x.tu !== v.k.tu);
          ds.push({ tu: v.k.tu, den: v.k.den, loi: msg, so_lan: 3 });
          await sb.from('tt_statement_trang_thai').upsert({ org_id: orgId, hop_dong_id: hd.id, ky, dich_vu: v.dv, trang_thai: 'thieu', khoang_loi: ds, loi_cuoi: msg, cap_nhat_luc: new Date().toISOString() }, { onConflict: 'org_id,hop_dong_id,ky,dich_vu' });
        }
      }
    } else {
      const hd = v.hd;
      const trang: Record<string, 'du' | 'thieu' | 'khong_co_gd'> = {};
      const dongKhach: Record<string, any[]> = {};
      for (const dv of DICH_VU) {
        const { data: st } = await sb.from('tt_statement_trang_thai').select('trang_thai, khoang_loi').eq('org_id', orgId).eq('hop_dong_id', hd.id).eq('ky', ky).eq('dich_vu', dv).maybeSingle();
        const { data: kh } = await sb.from('tt_statement_khoang').select('dong').eq('org_id', orgId).eq('hop_dong_id', hd.id).eq('ky', ky).eq('dich_vu', dv).order('tu');
        const rows = ((kh ?? []) as any[]).flatMap((x) => x.dong as any[]);
        dongKhach[dv] = rows;
        const thieu = st?.trang_thai === 'thieu';
        trang[dv] = thieu ? 'thieu' : rows.length ? 'du' : 'khong_co_gd';
        await sb.from('tt_statement_trang_thai').upsert({ org_id: orgId, hop_dong_id: hd.id, ky, dich_vu: dv, trang_thai: thieu ? 'thieu' : 'du', khoang_loi: st?.khoang_loi ?? [], loi_cuoi: null, so_dong: rows.length, cap_nhat_luc: new Date().toISOString() }, { onConflict: 'org_id,hop_dong_id,ky,dich_vu' });
      }
      const { data: cu } = await sb.from('tt_lan_chay').select('id').eq('org_id', orgId).eq('hop_dong_id', hd.id).eq('thang', ky).is('dot', null).order('created_at', { ascending: false }).limit(1);
      let lanChayId: string | null = cu?.[0]?.id ?? null;
      let ghiChu: string;
      if (lanChayId) ghiChu = 'Đã có lần chạy cho kỳ này nên không tạo thêm';
      else if (DICH_VU.some((dv) => dongKhach[dv].length > 0)) { lanChayId = await taoLanChayTuDong(orgId, hd, ky, dongKhach, trang); ghiChu = 'Đã tạo lần chạy mới'; }
      else ghiChu = 'Không có giao dịch trong kỳ nên không tạo lần chạy';
      khachXong.push({ ma: hd.ma_khach, ghi_chu: ghiChu, lan_chay_id: lanChayId });
      const thieuDv = DICH_VU.filter((dv) => trang[dv] === 'thieu');
      if (thieuDv.length) await thongBaoPhong(orgId, ['ke_toan'], { tieuDe: `Thiếu dữ liệu ${hd.ma_khach} kỳ ${ky}: ${thieuDv.map((d) => d === 'hotel' ? 'Khách sạn' : 'Vé máy bay').join(', ')}`, noiDung: 'Hệ thống đã thử lại nhưng vẫn không lấy đủ dữ liệu. Bạn có thể duyệt có ghi nhận, hoặc thử lại khoảng lỗi trên lần chạy.', lienKet: lanChayId ? `/tuan-thu/chay/${lanChayId}` : '/tuan-thu/viec', entity: 'tt_hop_dong', entityId: hd.id });
    }
  }
  return { tong: viec.length, tiep: het < viec.length, tiep_tu: het, loi, khach: khachXong };
}
