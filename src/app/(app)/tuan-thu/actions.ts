'use server';

import { nemLoiGhi } from '@/lib/tuan-thu/so-cap';
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { thanhVienHoatDongTheoPhong } from '@/lib/tuan-thu/nguoi-ngung';
import { writeAudit } from '@/lib/audit';
import { thongBaoCapHienTai } from './de-xuat-quy-tac-actions';
import { sendMail } from '@/lib/google/gmail';
import { refSubject, tplBangKe } from '@/lib/email-templates';
import { periodFull } from '@/lib/period';
import { signedUrl } from '@/lib/storage';
import { batBuoc, BuocDuyet, coQuyen, duocLam, gopSau, nguoiTT, QuyenTT, thamSoHieuLuc, BUCKET_TT, dsDangChan, tenAnToan, NguoiTT } from '@/lib/tuan-thu/db';
import { docDongLanChay, luuTep, xuLyLanChay } from '@/lib/tuan-thu/xu-ly';
import { deXuatBuoc, ketHopDeXuat, textDeXuat } from '@/lib/tuan-thu/de-xuat';
import { PhongBan, TEN_PHONG_BAN } from '@/lib/tuan-thu/types';
import { baoChoPhongBan } from '@/lib/tuan-thu/thong-bao';
import { CauTrucMau, hocMau } from '@/lib/tuan-thu/mau-bang-ke';
import { goiYGhepCot } from '@/lib/tuan-thu/mau-ai';
import { chuanHoaMa, coChan, coDuyet, coQuyenKichHoat, trangThaiDuocDuyet, TRANG_THAI_CHO, vaiTroChiKiemSoat, vaiTroCoDuyet, vaiTroTheoTrangThai } from '@/lib/tuan-thu/cau-hinh';
import { docCauHinhLanChay, docCauHinhQuyTrinh } from '@/lib/tuan-thu/cau-hinh-db';
import { thongBaoPhong } from '@/lib/tuan-thu/thong-bao';
import { nhomChoDayDu } from '@/lib/tuan-thu/may-trang-thai';
import { buocBoQua, buocTiep, chuanHoaBuoc, coTheDuyet, coTheKiemSoat, DA_GUI, duocTuGui, nhomCho, nhomHienTai, quorumSuaDoiDat, trangThaiBatDau, trangThaiNhom, type NgCanh } from '@/lib/tuan-thu/may-trang-thai';
import { themOrg } from '@/lib/tuan-thu/to-chuc';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { coQuyenTepCuaToChuc, duongDanTepTo } from '@/lib/tuan-thu/to-chuc';
import { dongBoGiaTriQuyTac } from '@/lib/tuan-thu/dong-bo-gia-tri-quy-tac';

type KQ = { ok: true; id?: string; thongBao?: string } | { ok: false; loi: string };
const loi = (e: unknown): KQ => ({ ok: false, loi: e instanceof Error ? e.message : String(e) });
const lam = async (fn: () => Promise<KQ>): Promise<KQ> => { try { return await fn(); } catch (e) { return loi(e); } };

export async function ghiRaw(lanId: string, maKhach: string, thang: string, files: File[], daTai: { path: string; ten: string }[] = []) {
  const paths: Record<string, string> = {}, ten: Record<string, string> = {};
  for (const t of daTai) { const k = `tep_${Object.keys(paths).length + 1}`; paths[k] = t.path; ten[k] = t.ten; }
  for (const f of files) {
    if (!f || !f.size) continue;
    const buf = Buffer.from(await f.arrayBuffer());
    const safe = tenAnToan(f.name);
    const p = `tuan-thu/${maKhach.replace(/[^A-Za-z0-9_-]/g, '_')}/${thang}/${lanId}/raw/${Date.now().toString(36)}_${safe}`;
    await luuTep(p, buf);
    const k = `tep_${Object.keys(paths).length + 1}`;
    paths[k] = p; ten[k] = f.name;
  }
  if (!Object.keys(paths).length) throw new Error('Chưa chọn file raw.');
  return { paths, ten };
}

// ---------------------------------------------------------------------
// Lần chạy bảng kê
// ---------------------------------------------------------------------
export async function taoLanChay(fd: FormData): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const hopDongId = String(fd.get('hop_dong_id') ?? '');
    const thang = String(fd.get('thang') ?? '');
    const dotS = String(fd.get('dot') ?? '');
    if (!/^\d{4}-\d{2}$/.test(thang)) throw new Error('Chọn tháng.');
    const { data: hd } = await sb.from('tt_hop_dong').select('*').eq('org_id', await toChucHienTai()).eq('id', hopDongId).single();
    if (!hd) throw new Error('Không tìm thấy hợp đồng.');
    if (hd.trang_thai && hd.trang_thai !== 'hieu_luc') throw new Error('Hợp đồng chưa kích hoạt — 4 head phải chốt quy tắc và CEO kích hoạt trước.');
    const { phien_ban } = await thamSoHieuLuc(hopDongId, thang);
    const cheDo = String(fd.get('che_do') ?? 'raw') === 'da_format' ? 'da_format' : 'raw';
    const bk = tepDaTai(fd, 'bk_json', await toChucHienTai());
    if (cheDo === 'da_format' && !bk.length) throw new Error('Chọn file bảng kê đã format.');
    const { data: lc, error } = await sb.from('tt_lan_chay').insert(themOrg({
      hop_dong_id: hopDongId, thang, dot: dotS ? Number(dotS) : null, phien_ban_quy_tac: phien_ban, created_by: n.id,
      ...(cheDo === 'da_format' ? { che_do: cheDo, bk_goc_path: bk[0].path, bk_goc_ten: bk[0].ten } : {}),
    }, await toChucHienTai())).select('id').single();
    if (error && /che_do|bk_goc/.test(error.message)) throw new Error('Cần chạy supabase/migrations/45_tuan_thu_bang_ke_da_format.sql.');
    if (error || !lc) throw new Error(error?.message ?? 'Không tạo được lần chạy.');
    // Ghim chuỗi duyệt (SQL 90), skill từng phòng (SQL 57), phiên bản quy tắc chung (SQL 97) và agent dùng chung (SQL 71):
    // đổi cấu hình sau đó không ảnh hưởng lần chạy này. Cột chưa có thì bỏ qua.
    const cauLc = await (await import('@/lib/tuan-thu/ghim-lan-chay')).ghimLanChay(await toChucHienTai(), lc.id, hopDongId);
    await sb.from('tt_lan_chay').update({ agent_chung_phien_ban: await (await import('@/lib/tuan-thu/agent-chung')).pinAgentChung(await toChucHienTai()) }).eq('org_id', await toChucHienTai()).eq('id', lc.id);
    try {
      const rawFiles = (fd.getAll('raw') as File[]).filter((f) => f && f.size), rawDaTai = tepDaTai(fd, 'raw_json', await toChucHienTai());
      if (cheDo === 'raw' || rawFiles.length || rawDaTai.length) {
        const { paths, ten } = await ghiRaw(lc.id, hd.ma_khach, thang, rawFiles, rawDaTai);
        await sb.from('tt_lan_chay').update({ raw_paths: paths, raw_ten: ten }).eq('org_id', await toChucHienTai()).eq('id', lc.id);
        await ghiLichSuTep(lc.id, 1, 'raw', Object.entries(paths).map(([k, p]) => ({ path: p, ten: ten[k] })), n.email);
      }
      if (bk.length) await ghiLichSuTep(lc.id, 1, 'bk_upload', bk, n.email);
      await xuLyLanChay(lc.id);
      await baoChoPhongBan(lc.id, vaiTroChiKiemSoat(cauLc) as PhongBan[], 'xu_ly');
      {
        const cau = cauLc;
        const dau = nhomChoDayDu(cau)[0];
        const roles = [...new Set(cau.buoc.filter((b) => (b.nhom ?? b.thuTu) === dau).map((b) => b.roleKey))];
        await thongBaoPhong(await toChucHienTai(), roles, { tieuDe: `Bảng kê ${hd.ma_khach} tháng ${thang} mới — đến lượt bạn xử lý`, noiDung: `Vòng 1. Mở lần chạy để xem cảnh báo và xử lý.`, lienKet: `/tuan-thu/chay/${lc.id}`, entity: 'tt_lan_chay', entityId: lc.id });
      }
    } catch (e) {
      await sb.from('tt_lan_chay').update({ loi: e instanceof Error ? e.message : String(e) }).eq('org_id', await toChucHienTai()).eq('id', lc.id);
    }
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tao_lan_chay', entity: 'tt_lan_chay', entityId: lc.id, after: { thang, dot: dotS } });
    revalidatePath('/tuan-thu');
    return { ok: true, id: lc.id };
  });
}

/** Kế toán tự sửa raw rồi tải lại: xử lý lại từ đầu, mọi duyệt trước đó mất hiệu lực (vòng mới). */
export async function taiLaiRaw(fd: FormData): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const id = String(fd.get('id'));
    const { data: lc } = await sb.from('tt_lan_chay').select('*, tt_hop_dong(ma_khach)').eq('org_id', await toChucHienTai()).eq('id', id).single();
    if (!lc) throw new Error('Không tìm thấy lần chạy.');
    if (lc.buoc === 'da_gui') throw new Error('Bảng kê đã gửi, không tải lại được. Tạo lần chạy mới.');
    const { phien_ban } = await thamSoHieuLuc(lc.hop_dong_id, lc.thang);
    const capNhat: any = { vong: lc.vong + 1, buoc: 'cho_ke_toan', phien_ban_quy_tac: phien_ban };
    const bk = tepDaTai(fd, 'bk_json', await toChucHienTai());
    // Kế toán upload bảng kê chỉnh tay (kể cả lần chạy đang từ raw) → kiểm tra file đó, tạo bản đã sửa nếu cần
    if (bk.length) Object.assign(capNhat, { che_do: 'da_format', bk_goc_path: bk[0].path, bk_goc_ten: bk[0].ten, ban_gui: null, bang_ke_path: null, bk_sua_path: null });
    const rawFiles = (fd.getAll('raw') as File[]).filter((f) => f && f.size), rawDaTai = tepDaTai(fd, 'raw_json', await toChucHienTai());
    let rawMoi: { path: string; ten: string }[] = [];
    if (rawFiles.length || rawDaTai.length) { const { paths, ten } = await ghiRaw(id, (lc as any).tt_hop_dong.ma_khach, lc.thang, rawFiles, rawDaTai); Object.assign(capNhat, { raw_paths: paths, raw_ten: ten }); rawMoi = Object.entries(paths).map(([k, p]) => ({ path: p, ten: ten[k] })); }
    else if (!bk.length) throw new Error(lc.che_do === 'da_format' ? 'Chọn file bảng kê đã sửa (và raw nếu có).' : 'Chọn file raw, hoặc bảng kê đã chỉnh tay.');
    if (bk.length) await ghiLichSuTep(id, lc.vong + 1, 'bk_upload', bk, n.email);
    if (rawMoi.length) await ghiLichSuTep(id, lc.vong + 1, 'raw', rawMoi, n.email);
    await sb.from('tt_lan_chay').update(capNhat).eq('org_id', await toChucHienTai()).eq('id', id);
    await xuLyLanChay(id);
    await baoChoPhongBan(id, vaiTroChiKiemSoat(await docCauHinhLanChay(lc)) as PhongBan[], 'xu_ly');
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tai_lai_raw', entity: 'tt_lan_chay', entityId: id });
    revalidatePath(`/tuan-thu/chay/${id}`);
    return { ok: true, thongBao: 'Đã xử lý lại raw. Các duyệt trước đó cần làm lại.' };
  });
}

/** Đường dẫn một tham số cấp cao nhất (ví dụ "bac_chiet_khau") trong bản nháp v1 của hợp đồng. */
async function banNhapThamSo(sb: ReturnType<typeof supabaseAdmin>, hopDongId: string) {
  const org = await toChucHienTai();
  const { data: hd } = await sb.from('tt_hop_dong').select('trang_thai').eq('org_id', org).eq('id', hopDongId).single();
  if (!hd) throw new Error('Không tìm thấy hợp đồng.');
  if (hd.trang_thai === 'hieu_luc') throw new Error('Hợp đồng đã kích hoạt — đổi tham số qua đề xuất sửa đổi.');
  const { data: bn } = await sb.from('tt_bo_quy_tac').select('id, tham_so, de_xuat_agent').eq('org_id', org).eq('hop_dong_id', hopDongId).eq('phien_ban', 1).single();
  if (!bn) throw new Error('Chưa có bản nháp tham số.');
  return bn;
}

/** Ai cũng sửa được một mục tham số trong bản nháp (trước kích hoạt). Lý do không bắt buộc; nhật ký ghi mọi thay đổi. */
export async function suaThamSoDong(hopDongId: string, duongDan: string, giaTriJson: string, lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    const bn = await banNhapThamSo(sb, hopDongId);
    let moi: any; try { moi = JSON.parse(giaTriJson); } catch { throw new Error('Giá trị không đúng định dạng JSON.'); }
    if (duongDan === 'bac_chiet_khau' && moi) {
      for (const loai of Object.keys(moi)) {
        const ds = [...(moi[loai] ?? [])].sort((a: any, b: any) => a.tu - b.tu);
        ds.forEach((b: any, i: number) => {
          if (!(b.tu >= 0)) throw new Error(`${loai}: mốc từ phải không âm.`);
          if (b.den !== null && !(b.den > b.tu)) throw new Error(`${loai}: mốc đến phải lớn hơn từ.`);
          if (!(b.ty >= 0 && b.ty <= 1)) throw new Error(`${loai}: tỷ lệ phải từ 0 đến 100%.`);
          if (i > 0 && (ds[i - 1].den === null || ds[i - 1].den > b.tu)) throw new Error(`${loai}: các mốc chồng lấn nhau.`);
        });
      }
    }
    const cu = (bn.tham_so ?? {})[duongDan];
    if (JSON.stringify(cu) === JSON.stringify(moi)) return { ok: true, thongBao: 'Không có thay đổi.' };
    const tsMoi = { ...(bn.tham_so ?? {}), [duongDan]: moi };
    const { error } = await sb.from('tt_bo_quy_tac').update({ tham_so: tsMoi }).eq('id', bn.id);
    if (error) throw new Error(error.message);
    await sb.from('tt_tham_so_nhat_ky').insert(themOrg({ hop_dong_id: hopDongId, duong_dan: duongDan, gia_tri_cu: cu ?? null, gia_tri_moi: moi, nguon: 'nguoi_sua', ly_do: lyDo.trim() || null, nguoi_email: n.email }, await toChucHienTai()));
    const soQt = await dongBoGiaTriQuyTac(hopDongId, await toChucHienTai(), [duongDan], tsMoi);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã lưu thay đổi.${soQt ? ` Cập nhật giá trị ${soQt} quy tắc theo tham số mới.` : ''}` };
  });
}

/** Chấp nhận đề xuất của agent cho một mục hoặc cho tất cả mục đang khác đề xuất. */
export async function chapNhanDeXuatThamSo(hopDongId: string, duongDan: string[] | 'tat_ca'): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    const bn = await banNhapThamSo(sb, hopDongId);
    const deXuat = bn.de_xuat_agent ?? {};
    const cacKhoa = duongDan === 'tat_ca' ? Object.keys(deXuat) : duongDan;
    const tsMoi = { ...(bn.tham_so ?? {}) };
    const nhat: any[] = [];
    const org = await toChucHienTai();
    for (const k of cacKhoa) {
      if (!(k in deXuat)) continue;
      if (JSON.stringify(tsMoi[k]) === JSON.stringify(deXuat[k])) continue;
      nhat.push(themOrg({ hop_dong_id: hopDongId, duong_dan: k, gia_tri_cu: tsMoi[k] ?? null, gia_tri_moi: deXuat[k], nguon: 'chap_nhan_agent', ly_do: 'Chấp nhận đề xuất của agent', nguoi_email: n.email }, org));
      tsMoi[k] = deXuat[k];
    }
    if (!nhat.length) return { ok: true, thongBao: 'Không có mục nào khác đề xuất.' };
    const { error } = await sb.from('tt_bo_quy_tac').update({ tham_so: tsMoi }).eq('id', bn.id);
    if (error) throw new Error(error.message);
    await sb.from('tt_tham_so_nhat_ky').insert(nhat);
    const soQt = await dongBoGiaTriQuyTac(hopDongId, org, nhat.map((x) => x.duong_dan), tsMoi);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã chấp nhận ${nhat.length} mục đề xuất.${soQt ? ` Cập nhật giá trị ${soQt} quy tắc theo tham số mới.` : ''}` };
  });
}

/** Kế toán bỏ qua xác nhận các ô app tự sửa (một ô, nhiều ô, hoặc tất cả), có lý do. Số giữ nguyên như app đã sửa. */
export async function boQuaThayDoi(lanId: string, ids: number[] | 'tat_ca', lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    if (!lyDo.trim()) throw new Error('Bỏ qua xác nhận phải ghi lý do.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    let q = sb.from('tt_thay_doi').update({ bo_qua: true, bo_qua_ly_do: lyDo.trim(), bo_qua_boi: n.id, bo_qua_luc: new Date().toISOString() })
      .eq('org_id', org).eq('lan_chay_id', lanId).eq('xac_nhan', false).eq('bo_qua', false);
    if (ids !== 'tat_ca') q = q.in('id', ids);
    const { data, error } = await q.select('id');
    if (error) throw new Error(error.message);
    const so = (data ?? []).length;
    if (!so) throw new Error('Không có ô nào cần bỏ qua.');
    await ghiNhatKy(sb, lanId, null, 'bo_qua_o', `Bỏ qua xác nhận ${so} ô app tự sửa: ${lyDo.trim()}`, n.email);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.bo_qua_o_tu_sua', entity: 'tt_lan_chay', entityId: lanId, after: { so, ly_do: lyDo.trim() } });
    revalidatePath(`/tuan-thu/chay/${lanId}`);
    return { ok: true, thongBao: `Đã bỏ qua xác nhận ${so} ô, ghi nhật ký.` };
  });
}

export async function xacNhanThayDoi(lanId: string, ids: number[] | 'tat_ca'): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    let q = sb.from('tt_thay_doi').update({ xac_nhan: true, xac_nhan_boi: n.id, xac_nhan_luc: new Date().toISOString() }).eq('org_id', await toChucHienTai()).eq('lan_chay_id', lanId);
    if (ids !== 'tat_ca') q = q.in('id', ids);
    const { error } = await q; if (error) throw new Error(error.message);
    revalidatePath(`/tuan-thu/chay/${lanId}`);
    return { ok: true };
  });
}

export async function luuGiaiTrinh(canhBaoId: number, text: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const { data: cb } = await sb.from('tt_canh_bao').select('lan_chay_id').eq('org_id', await toChucHienTai()).eq('id', canhBaoId).single();
    if (!cb) throw new Error('Không tìm thấy cảnh báo.');
    await sb.from('tt_canh_bao').update({ giai_trinh: text.trim() || null, giai_trinh_boi: n.id, giai_trinh_luc: new Date().toISOString() }).eq('org_id', await toChucHienTai()).eq('id', canhBaoId);
    revalidatePath(`/tuan-thu/chay/${cb.lan_chay_id}`);
    return { ok: true };
  });
}

/**
 * Quy trình: kế toán duyệt → CEO duyệt & gửi.
 * Demand và Supply không duyệt; họ chỉ TRẢ VỀ kế toán (khi chưa gửi) hoặc CHẶN (xem chanLanChay).
 */


export async function duyetBuoc(lanId: string, buoc: BuocDuyet, quyetDinh: 'duyet' | 'tra_ve', yKien: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc(buoc as PhongBan);
    const sb = supabaseAdmin();
    const { data: lc } = await sb.from('tt_lan_chay').select('*').eq('org_id', await toChucHienTai()).eq('id', lanId).single();
    if (!lc) throw new Error('Không tìm thấy lần chạy.');
    if (lc.loi) throw new Error('Lần chạy đang lỗi xử lý raw, hãy tải lại raw.');
    const cauHinh = await docCauHinhLanChay(lc);
    const ngCanh = await ngCanhLanChay(sb, lanId, lc);
    // Đưa về nhóm đang chạy (nhóm không còn bước nào chạy thì bỏ qua)
    const buocDung = chuanHoaBuoc(cauHinh, lc.buoc, ngCanh);
    if (buocDung !== lc.buoc) {
      nemLoiGhi((await sb.from('tt_lan_chay').update({ buoc: buocDung }).eq('org_id', await toChucHienTai()).eq('id', lanId)).error);
      const tuN = nhomHienTai(cauHinh, lc.buoc) ?? 0;
      const denN = nhomHienTai(cauHinh, buocDung);
      for (const t of buocBoQua(cauHinh, tuN, denN, ngCanh)) await ghiNhatKy(sb, lanId, lc.vong, 'bo_qua', `Bỏ qua bước ${t}`, n.email);
    }
    lc.buoc = buocDung;
    if (nhomHienTai(cauHinh, lc.buoc) === null) throw new Error('Lần chạy không ở bước chờ.');
    const duocLamBuoc = quyetDinh === 'duyet' ? coTheDuyet(cauHinh, lc.buoc, buoc, ngCanh) : coTheKiemSoat(cauHinh, lc.buoc, buoc, 'tra_ve', ngCanh);
    if (!duocLamBuoc) throw new Error('Lần chạy không ở bước này.');
    if (quyetDinh === 'duyet' && !coDuyet(cauHinh, buoc)) throw new Error('Demand và Supply không duyệt bảng kê — chỉ chặn hoặc trả về khi cần.');
    if (quyetDinh === 'tra_ve' && !yKien.trim()) throw new Error('Trả về phải ghi lý do.');

    const [{ data: cb }, { data: td }, { data: dy }] = await Promise.all([
      sb.from('tt_canh_bao').select('*').eq('org_id', await toChucHienTai()).eq('lan_chay_id', lanId),
      sb.from('tt_thay_doi').select('xac_nhan, ma_quy_tac, cot').eq('org_id', await toChucHienTai()).eq('lan_chay_id', lanId),
      sb.from('tt_duyet').select('buoc, quyet_dinh').eq('org_id', await toChucHienTai()).eq('lan_chay_id', lanId).eq('vong', lc.vong),
    ]);
    const chan = await dsDangChan(lanId);
    const dx = deXuatBuoc(buoc, ((cb ?? []) as any[]).filter((x) => !x.bo_qua) as any, (td ?? []) as any, (dy ?? []) as any, chan,
      { chuaChonBan: lc.che_do === 'da_format' && !lc.ban_gui, banGui: lc.ban_gui }, cauHinh);
    // Điều kiện cứng: không duyệt được khi còn việc bắt buộc (chỉ cho phép ghi đè ở bước demand/supply bằng ý kiến)
    if (quyetDinh === 'duyet' && dx.ket_luan === 'tra_ve' && coDuyet(cauHinh, buoc))
      throw new Error('Chưa đủ điều kiện duyệt: ' + dx.ly_do.join(' '));
    if (quyetDinh === 'duyet' && dx.ket_luan === 'tra_ve' && !yKien.trim())
      throw new Error('Duyệt khác đề xuất của agent phải ghi ý kiến.');
    // Kết luận agent AI rà soát (lần mới nhất của bước này, vòng này) đặt cạnh luật; duyệt khác AI phải ghi ý kiến
    const { data: aiMoi } = await sb.from('tt_ai_ket_qua').select('noi_dung, luc').eq('org_id', await toChucHienTai()).eq('lan_chay_id', lanId).eq('vong', lc.vong)
      .eq('loai', 'ra_soat').eq('phong_ban', buoc).order('luc', { ascending: false }).limit(1);
    const dxKH = ketHopDeXuat(dx, aiMoi?.[0] ?? null);
    if (quyetDinh === 'duyet' && dxKH.ai?.ket_luan && dxKH.ai.ket_luan !== 'duyet' && !yKien.trim())
      throw new Error('Agent AI rà soát đề xuất trả về hoặc chặn; duyệt khác đề xuất phải ghi ý kiến.');

    // Phiên bản skill đang dùng (SQL 39); chưa chạy SQL 39 thì bỏ qua cột này
    const { data: sk } = await sb.from('tt_skill').select('phien_ban').eq('org_id', await toChucHienTai()).eq('phong_ban', buoc).order('phien_ban', { ascending: false }).limit(1);
    const dongDuyet: any = { lan_chay_id: lanId, vong: lc.vong, buoc, quyet_dinh: quyetDinh, y_kien: yKien.trim() || null,
      de_xuat_agent: textDeXuat(dxKH), nguoi: n.id, nguoi_email: n.email };
    if (sk?.length) dongDuyet.skill_phien_ban = sk[0].phien_ban;
    let ins = await sb.from('tt_duyet').insert(themOrg(dongDuyet, await toChucHienTai())).select('id').single();
    if (ins.error && /skill_phien_ban/.test(ins.error.message)) { delete dongDuyet.skill_phien_ban; ins = await sb.from('tt_duyet').insert(themOrg(dongDuyet, await toChucHienTai())).select('id').single(); }
    if (ins.error) throw new Error(ins.error.message);
    // Học từ quyết định: head duyệt trong khi agent AI (lần rà soát mới nhất của bước này) đề xuất trả về
    const aiTraVe = dxKH.ai?.ket_luan === 'tra_ve' || dxKH.ai?.ket_luan === 'chan';
    if (quyetDinh === 'duyet' && aiTraVe && yKien.trim()) {
      await sb.from('tt_skill_goi_y').insert(themOrg({ phong_ban: buoc, lan_chay_id: lanId, nguon: `Duyệt khác agent AI · ${lc.thang}${lc.dot ? ` đợt ${lc.dot}` : ''}`,
        noi_dung: `Agent AI đề xuất trả về nhưng head đã duyệt với lý do: ${yKien.trim()}. Lần sau cân nhắc tình huống này là ngoại lệ hợp lệ nếu cùng điều kiện.` }, await toChucHienTai()));
    }
    if (quyetDinh === 'duyet' && dx.ket_luan === 'tra_ve' && yKien.trim()) {
      await sb.from('tt_skill_goi_y').insert(themOrg({ phong_ban: buoc, lan_chay_id: lanId, nguon: `Duyệt khác đề xuất · ${lc.thang}${lc.dot ? ` đợt ${lc.dot}` : ''}`,
        noi_dung: `Tình huống: ${dx.ly_do.join(' ')} — head đã duyệt với lý do: ${yKien.trim()}. Lần sau coi là ngoại lệ hợp lệ nếu cùng điều kiện.` }, await toChucHienTai()));
    }

    let daGui = false;
    if (quyetDinh === 'tra_ve') {
      nemLoiGhi((await sb.from('tt_lan_chay').update({ buoc: trangThaiBatDau(cauHinh, ngCanh), vong: lc.vong + 1 }).eq('org_id', await toChucHienTai()).eq('id', lanId)).error);
    } else {
      // Máy trạng thái theo nhóm: quyết định của vòng này + thành viên từng role → trạng thái kế tiếp
      const { data: dyVong } = await sb.from('tt_duyet').select('buoc, quyet_dinh, nguoi').eq('org_id', await toChucHienTai()).eq('lan_chay_id', lanId).eq('vong', lc.vong);
      const thanhVien = await thanhVienHoatDongTheoPhong(await toChucHienTai());
      const quyet = ((dyVong ?? []) as any[]).map((d) => ({ roleKey: d.buoc, quyet_dinh: d.quyet_dinh, nguoi: d.nguoi }));
      let tiep = buocTiep(cauHinh, lc.buoc, quyet, thanhVien, ngCanh);
      // Tự gửi theo khách: thay bước duyệt cuối (CEO) bằng gửi trực tiếp khi đủ điều kiện
      const hdTg = (await sb.from('tt_hop_dong').select('tu_gui, tu_gui_kiem_dinh_luc').eq('org_id', await toChucHienTai()).eq('id', lc.hop_dong_id).maybeSingle()).data;
      const cuoiNhom = nhomCho(cauHinh, ngCanh).slice(-1)[0];
      const tuGuiNow = tiep !== DA_GUI && nhomHienTai(cauHinh, tiep) === cuoiNhom && duocTuGui(!!hdTg?.tu_gui, !!hdTg?.tu_gui_kiem_dinh_luc, ngCanh);
      if (tuGuiNow) tiep = DA_GUI;
      const cur = nhomHienTai(cauHinh, lc.buoc) ?? 0;
      const den = tiep === DA_GUI ? null : nhomHienTai(cauHinh, tiep);
      for (const t of buocBoQua(cauHinh, cur, den, ngCanh)) await ghiNhatKy(sb, lanId, lc.vong, 'bo_qua', `Bỏ qua bước ${t}`, n.email);
      await ghiNhatKy(sb, lanId, lc.vong, 'chuyen', tuGuiNow ? 'Tự gửi theo điều kiện của khách (không qua bước CEO)' : tiep === DA_GUI ? 'Hết các bước duyệt, bảng kê được gửi' : `${quyetDinh === 'duyet' ? 'Duyệt' : 'Quyết định'} bởi ${buoc}, chuyển sang ${tiep}`, n.email);
      if (tuGuiNow) await baoChoPhongBan(lanId, ['ceo'] as PhongBan[], 'xu_ly', 'Bảng kê đã được tự gửi theo điều kiện tự gửi của khách.');
      if (tiep === DA_GUI) daGui = true;
      if (daGui) try { await guiBangKe(lanId); }
      catch (e) {
        // Gửi thất bại: bỏ dòng duyệt vừa ghi để CEO bấm lại sau khi sửa nguyên nhân
        if (ins.data?.id) await sb.from('tt_duyet').delete().eq('org_id', await toChucHienTai()).eq('id', ins.data.id);
        const m = e instanceof Error ? e.message : String(e);
        if (/invalid_grant/i.test(m)) throw new Error('Chưa gửi được: kết nối Gmail của hệ thống đã hết hiệu lực (invalid_grant). Admin vào Cài đặt → Kết nối lại Google bằng hộp thư gửi (cs@uts.network), rồi CEO bấm duyệt lại. Bảng kê vẫn đang chờ CEO.');
        throw new Error(`Chưa gửi được bảng kê: ${m}. Bảng kê vẫn đang chờ CEO.`);
      }
      else {
        nemLoiGhi((await sb.from('tt_lan_chay').update({ buoc: tiep }).eq('org_id', await toChucHienTai()).eq('id', lanId)).error);
        const nhomMoi = nhomHienTai(cauHinh, tiep);
        const vai = [...new Set(cauHinh.buoc.filter((b) => (b.nhom ?? b.thuTu) === nhomMoi || b.ketQua.some((k) => k !== 'duyet')).map((b) => b.roleKey))];
        const laCuoi = tiep === trangThaiNhom(cauHinh, nhomCho(cauHinh)[nhomCho(cauHinh).length - 1]);
        await baoChoPhongBan(lanId, vai as PhongBan[], laCuoi ? 'cho_ceo' : 'xu_ly');
      }
    }
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: `tuan_thu.${quyetDinh}`, entity: 'tt_lan_chay', entityId: lanId, after: { buoc, yKien } });
    revalidatePath(`/tuan-thu/chay/${lanId}`); revalidatePath('/tuan-thu');
    return { ok: true, thongBao: daGui ? 'Đã duyệt và gửi bảng kê cho khách.' : undefined };
  });
}

/**
 * Thư gửi bảng kê — dùng đúng mẫu của WF1 (refSubject + tplBangKe), đính kèm file bảng kê.
 * Phạm vi đợt lấy từ lịch gửi của nhóm Master Data (pham_vi_nhan) nếu có, không thì tính theo kỳ của lần chạy.
 * Không truyền linkBangKe (xem trước) thì nút "Xem bảng kê" trỏ tạm về '#'.
 */
export async function thongTinGui(lanId: string, linkBangKe?: string) {
  const sb = supabaseAdmin();
  const { data: lc } = await sb.from('tt_lan_chay').select('*, tt_hop_dong(*, billing_groups(*))').eq('org_id', await toChucHienTai()).eq('id', lanId).single();
  const hd: any = (lc as any)?.tt_hop_dong; const g: any = hd?.billing_groups;
  const to = g?.email_l1 ?? '';
  const cc = [g?.email_ke_toan, g?.email_cc, g?.email_pm, hd?.cc_them].filter((x) => x && String(x).includes('@')).join(',');
  const [y, m] = String(lc?.thang ?? '').split('-');
  const ky = `T${m}.${y}`;
  let phamVi: string | null = null;
  if (lc?.dot) {
    if (g?.id) {
      const { data: lich } = await sb.from('billing_schedules').select('pham_vi_nhan').eq('group_id', g.id).eq('dot', lc.dot).limit(1);
      phamVi = (lich ?? [])[0]?.pham_vi_nhan ?? null;
    }
    if (!phamVi) {
      const nk = String((lc?.tong_hop as any)?.nhan_ky ?? '').match(/(\d{2})\/(\d{2})\/\d{4}.*?(\d{2})\/(\d{2})\/\d{4}/);
      phamVi = nk ? `Đợt ${lc.dot}: ${nk[1]}/${nk[2]}–${nk[3]}/${nk[4]}` : `Đợt ${lc.dot}`;
    }
  }
  const tenNhom = g?.ten_nhom ?? hd?.ten_khach ?? '';
  const subject = refSubject(tenNhom, periodFull(ky, phamVi, lc?.dot ?? undefined));
  const html = tplBangKe(tenNhom, ky, linkBangKe ?? '#', phamVi, 1);
  return { lc, hd, g, to, cc, subject, html };
}

async function guiBangKe(lanId: string) {
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  // Chốt quyền gửi trước khi gửi: chỉ một lần gọi được nhận; lần sau (bấm lại, duyệt trùng) bị chặn.
  const { data: nhan } = await sb.from('tt_lan_chay').update({ gui_luc: new Date().toISOString() }).eq('org_id', org).eq('id', lanId).is('gui_luc', null).select('id');
  if (!nhan?.length) throw new Error('Bảng kê này đã được gửi hoặc đang gửi. Không gửi lại để tránh trùng.');
  try {
    await guiBangKeDaChot(sb, org, lanId);
  } catch (e) {
    // Gửi thất bại: nhả khoá để có thể gửi lại sau khi sửa nguyên nhân
    await sb.from('tt_lan_chay').update({ gui_luc: null }).eq('org_id', org).eq('id', lanId);
    throw e;
  }
}

async function guiBangKeDaChot(sb: ReturnType<typeof supabaseAdmin>, org: string, lanId: string) {
  const { data: lc0 } = await sb.from('tt_lan_chay').select('bang_ke_path').eq('org_id', org).eq('id', lanId).single();
  if (!lc0?.bang_ke_path) throw new Error('Chưa có file bảng kê.');
  // Tên file đính kèm thư: giữ tên gốc kế toán đặt (có dấu) nếu là bảng kê kế toán upload / bản đã sửa
  const { data: lcTen } = await sb.from('tt_lan_chay').select('che_do, bk_goc_ten').eq('org_id', await toChucHienTai()).eq('id', lanId).single();
  const tenTep = (lcTen?.che_do === 'da_format' && lcTen?.bk_goc_ten) ? lcTen.bk_goc_ten : lc0.bang_ke_path.split('/').pop()!;
  const link = await signedUrl(lc0.bang_ke_path, tenTep);
  const { to, cc, subject, html } = await thongTinGui(lanId, link);
  if (!to.includes('@')) throw new Error('Hợp đồng chưa gắn nhóm Master Data có email đầu mối khách (email_l1). Gắn ở trang Hợp đồng & quy tắc.');
  const { data } = await sb.storage.from(BUCKET_TT).download(lc0.bang_ke_path);
  if (!data) throw new Error('Không tải được file bảng kê.');
  const sent = await sendMail({ to, cc: cc || undefined, subject, html,
    attachments: [{ filename: tenTep, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', data: Buffer.from(await data.arrayBuffer()) }] });
  await sb.from('tt_lan_chay').update({ buoc: 'da_gui', gui_luc: new Date().toISOString(), gui_den: to, gui_cc: cc, thread_id: sent.threadId }).eq('org_id', org).eq('id', lanId);
}

// ---------------------------------------------------------------------
// Hợp đồng, quy tắc, sửa đổi
// ---------------------------------------------------------------------
/** Sửa nội dung quy tắc sau khi kích hoạt. Phòng sở hữu quy tắc hoặc admin; không qua duyệt. Ghi audit trước và sau. */
/** Sửa/xoá quy tắc đã kích hoạt: phòng sở hữu quy tắc hoặc admin được tự làm; người khác cần chính sách phê duyệt cho phép. Ném lỗi nếu không được phép. */
async function kiemQuyenQuyTac(qt: any, n: NguoiTT) {
  const laChuPhong = n.phong_ban === qt.phong_ban;
  if (!(laChuPhong || n.laAdmin)) throw new Error('Chỉ phòng sở hữu quy tắc hoặc admin được sửa/xoá quy tắc đã kích hoạt. Người khác cần chính sách phê duyệt cho phép.');
}

/** Chính sách sửa/xoá quy tắc (tab Quy tắc trong Chính sách phê duyệt). Có chính sách khớp thì theo chính sách; không thì theo quy định cũ. */
async function kiemChinhSach(sb: ReturnType<typeof supabaseAdmin>, org: string, n: NguoiTT, qt: any, hanhDong: 'sua' | 'xoa') {
  const { chonChinhSach } = await import('@/lib/tuan-thu/chinh-sach-quy-tac');
  const { data } = await sb.from('tt_chinh_sach_quy_tac').select('id, nguoi_loai, nguoi_gia_tri, phong_quy_tac, hanh_dong, hop_dong_id, so_cap, cap, created_at').eq('org_id', org);
  const pol = chonChinhSach(((data ?? []) as any[]), { id: n.id, phong: n.phong_ban ?? null }, { phongQuyTac: qt.phong_ban, hopDongId: qt.hop_dong_id, hanhDong: hanhDong });
  return pol ?? null;
}

/**
 * Chuỗi cấp của chính sách khớp (SQL 79/80): cấp cần duyệt đầu tiên + các cấp chỉ nhận thông tin đứng trước nó.
 * Không còn cấp cần duyệt (mọi cấp chỉ nhận thông tin) → làm ngay như "không cần duyệt", chỉ báo tin.
 */
async function batDauChinhSach(chinhSach: any): Promise<{ cap: any | null; chiBaoTin: any[] }> {
  if (!chinhSach || !(chinhSach.so_cap > 0)) return { cap: null, chiBaoTin: [] };
  const { chuoiChinhSach } = await import('@/lib/tuan-thu/chinh-sach-quy-tac');
  const { capCanDuyetTiep } = await import('@/lib/tuan-thu/chuoi-tham-so');
  return capCanDuyetTiep(chuoiChinhSach(chinhSach.cap, chinhSach.so_cap), 1);
}

/** Báo tin các cấp chỉ nhận thông tin của chính sách sửa / xoá quy tắc (không cần quyết định). */
async function baoTinCapChinhSach(org: string, caps: any[], tieuDe: string, lienKet: string) {
  if (!caps.length) return;
  const { thongBaoCap } = await import('@/lib/tuan-thu/thong-bao');
  for (const c of caps) await thongBaoCap(org, c, { tieuDe, noiDung: 'Bạn ở cấp chỉ nhận thông tin, không cần quyết định.', lienKet, entity: 'tt_quy_tac' });
}

export async function suaQuyTac(id: string, noiDung: string, giaTri: string, canCu: string): Promise<KQ> {
  return lam(async () => {
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: qt } = await sb.from('tt_quy_tac').select('*').eq('org_id', org).eq('id', id).single();
    if (!qt) throw new Error('Không tìm thấy quy tắc.');
    const { data: hd } = await sb.from('tt_hop_dong').select('trang_thai').eq('org_id', org).eq('id', qt.hop_dong_id).single();
    const n = await batBuoc(qt.phong_ban as PhongBan).catch(async (e) => { if (hd?.trang_thai === 'hieu_luc') return nguoiTT() as Promise<NguoiTT>; throw e; });
    if (!n) throw new Error('Tài khoản chưa được cấp quyền.');
    let chinhSach: any = null;
    if (hd?.trang_thai === 'hieu_luc' && !n.laAdmin) {
      chinhSach = await kiemChinhSach(sb, org, n, qt, 'sua');
      if (!chinhSach) await kiemQuyenQuyTac(qt, n);
    }
    const batDau = await batDauChinhSach(chinhSach);
    if (batDau.cap) {
      // Có cấp cần duyệt: ghi thành đề xuất, chưa đổi quy tắc (bắt đầu ở cấp cần duyệt đầu tiên; cấp chỉ nhận thông tin trước đó được báo tin)
      if (!noiDung.trim()) throw new Error('Nội dung quy tắc không được để trống.');
      const { data: dx, error: ex } = await sb.from('tt_de_xuat_quy_tac').insert({ org_id: org, quy_tac_id: qt.id, hop_dong_id: qt.hop_dong_id, nguoi_de_xuat: n.email, nguoi_de_xuat_id: n.id, noi_dung_moi: noiDung.trim(), gia_tri_moi: giaTri.trim() || null, can_cu_moi: canCu.trim() || null, chinh_sach_id: chinhSach.id, cap_cho: batDau.cap.so, tong_cap: chinhSach.so_cap }).select('id').single();
      if (ex) throw new Error(ex.message);
      await sb.from('tt_de_xuat_quy_tac').update({ ma_quy_tac: qt.ma }).eq('id', dx.id);  // SQL 96; chưa chạy thì lỗi, bỏ qua
      await baoTinCapChinhSach(org, batDau.chiBaoTin, `Thông tin: có đề xuất sửa quy tắc ${qt.ma}`, '/tuan-thu/viec?tab=de-xuat');
      await thongBaoCapHienTai(org, dx.id);
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_sua_quy_tac', entity: 'tt_quy_tac', entityId: qt.id, after: { de_xuat: dx.id } });
      revalidatePath('/tuan-thu/quy-tac', 'layout');
      return { ok: true, thongBao: 'Đã gửi đề xuất sửa quy tắc. Quy tắc sẽ đổi sau khi đủ người duyệt.' };
    }
    if (!noiDung.trim()) throw new Error('Nội dung quy tắc không được để trống.');
    await baoTinCapChinhSach(org, batDau.chiBaoTin, `Thông tin: quy tắc ${qt.ma} vừa được sửa`, `/tuan-thu/quy-tac/${qt.hop_dong_id}`);
    const day = { noi_dung: noiDung.trim(), gia_tri: giaTri.trim() || null, can_cu: canCu.trim() || null };
    const capNhat: Record<string, any> = {};
    for (const k of ['noi_dung', 'gia_tri', 'can_cu'] as const) {
      capNhat[k] = day[k];
    }
    const { error } = await sb.from('tt_quy_tac').update(capNhat).eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_quy_tac', entity: 'tt_quy_tac', entityId: id, before: { hop_dong_id: qt.hop_dong_id, ma: qt.ma, noi_dung: qt.noi_dung, gia_tri: qt.gia_tri, can_cu: qt.can_cu }, after: { hop_dong_id: qt.hop_dong_id, ma: qt.ma, ...capNhat } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: 'Đã lưu quy tắc.' };
  });
}

/**
 * Xoá quy tắc. Hợp đồng đã hiệu lực: cùng chính sách với sửa (hành động "xoá") — có chính sách khớp thì theo chính sách
 * (không cần duyệt → xoá ngay; có cấp → tạo đề xuất xoá chờ duyệt, SQL 96); không có thì phòng sở hữu hoặc admin xoá thẳng.
 * Không xoá khi còn lần chạy chưa gửi của hợp đồng.
 */
export async function xoaQuyTac(id: string): Promise<KQ> {
  return lam(async () => {
    const { chanXoaKhiConLanChay, xoaQuyTacThat, CAN_SQL_96 } = await import('@/lib/tuan-thu/xoa-quy-tac');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: qt } = await sb.from('tt_quy_tac').select('*').eq('org_id', org).eq('id', id).single();
    if (!qt) throw new Error('Không tìm thấy quy tắc.');
    const { data: hdXoa } = await sb.from('tt_hop_dong').select('trang_thai').eq('org_id', org).eq('id', qt.hop_dong_id).single();
    const n = await batBuoc(qt.phong_ban as PhongBan).catch(async (e) => { if (hdXoa?.trang_thai === 'hieu_luc') return nguoiTT() as Promise<NguoiTT>; throw e; });
    if (!n) throw new Error('Tài khoản chưa được cấp quyền.');
    let chinhSach: any = null;
    if (hdXoa?.trang_thai === 'hieu_luc' && !n.laAdmin) {
      chinhSach = await kiemChinhSach(sb, org, n, qt, 'xoa');
      if (!chinhSach) await kiemQuyenQuyTac(qt, n);
    }
    const batDau = await batDauChinhSach(chinhSach);
    if (batDau.cap) {
      await chanXoaKhiConLanChay(org, qt.hop_dong_id);
      const { data: dangCho } = await sb.from('tt_de_xuat_quy_tac').select('id').eq('org_id', org).eq('quy_tac_id', qt.id).eq('trang_thai', 'cho_duyet').eq('hanh_dong', 'xoa').limit(1);
      if ((dangCho ?? []).length) throw new Error('Đã có đề xuất xoá quy tắc này đang chờ duyệt.');
      const { data: dx, error: ex } = await sb.from('tt_de_xuat_quy_tac').insert({ org_id: org, quy_tac_id: qt.id, hop_dong_id: qt.hop_dong_id, hanh_dong: 'xoa', ma_quy_tac: qt.ma, nguoi_de_xuat: n.email, nguoi_de_xuat_id: n.id, noi_dung_moi: qt.noi_dung ?? qt.ma, gia_tri_moi: qt.gia_tri, can_cu_moi: qt.can_cu, chinh_sach_id: chinhSach.id, cap_cho: batDau.cap.so, tong_cap: chinhSach.so_cap }).select('id').single();
      if (ex) throw new Error(/hanh_dong|ma_quy_tac/.test(ex.message) ? CAN_SQL_96 : ex.message);
      await baoTinCapChinhSach(org, batDau.chiBaoTin, `Thông tin: có đề xuất xoá quy tắc ${qt.ma}`, '/tuan-thu/viec?tab=de-xuat');
      await thongBaoCapHienTai(org, dx.id);
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_xoa_quy_tac', entity: 'tt_quy_tac', entityId: qt.id, after: { de_xuat: dx.id, hop_dong_id: qt.hop_dong_id, ma: qt.ma } });
      revalidatePath('/tuan-thu/quy-tac', 'layout');
      return { ok: true, thongBao: `Đã gửi đề xuất xoá quy tắc ${qt.ma}. Quy tắc chỉ bị xoá sau khi đủ người duyệt.` };
    }
    await xoaQuyTacThat(org, qt, n, chinhSach ? { chinh_sach: chinhSach.id } : undefined);
    await baoTinCapChinhSach(org, batDau.chiBaoTin, `Thông tin: quy tắc ${qt.ma} vừa bị xoá`, `/tuan-thu/quy-tac/${qt.hop_dong_id}`);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã xoá quy tắc ${qt.ma}.` };
  });
}

export async function chotQuyTac(id: string, chot: 'dong_y' | 'can_sua' | 'cho', yKien: string): Promise<KQ> {
  return lam(async () => {
    const sb = supabaseAdmin();
    const { data: qt } = await sb.from('tt_quy_tac').select('phong_ban').eq('org_id', await toChucHienTai()).eq('id', id).single();
    if (!qt) throw new Error('Không tìm thấy quy tắc.');
    const n = await batBuoc(qt.phong_ban as PhongBan);
    await sb.from('tt_quy_tac').update({ chot, chot_y_kien: yKien.trim() || null, chot_boi: n.id, chot_luc: new Date().toISOString() }).eq('org_id', await toChucHienTai()).eq('id', id);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true };
  });
}

/** Ngưỡng tiền của khách (dùng cho điều kiện "chạy khi vượt ngưỡng"). Để trống = chưa đặt. Admin hoặc CEO. */
export async function capNhatNguongTien(id: string, nguong: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    if (!n.laAdmin && n.phong_ban !== 'ceo') throw new Error('Chỉ admin hoặc CEO đặt ngưỡng tiền.');
    const v = nguong.trim() === '' ? null : Number(nguong.replace(/[.\s]/g, '').replace(',', '.'));
    if (v !== null && (!Number.isFinite(v) || v < 0)) throw new Error('Ngưỡng tiền phải là số không âm.');
    const { error } = await supabaseAdmin().from('tt_hop_dong').update({ nguong_tien: v }).eq('org_id', await toChucHienTai()).eq('id', id);
    if (error) throw new Error(error.message);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: v === null ? 'Đã bỏ ngưỡng tiền.' : `Đã đặt ngưỡng ${v.toLocaleString('vi-VN')} đ.` };
  });
}

export async function capNhatHopDong(id: string, groupId: string | null, ccThem: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    if (!n.laAdmin) throw new Error('Chỉ admin sửa thông tin hợp đồng.');
    const { error } = await supabaseAdmin().from('tt_hop_dong').update({ group_id: groupId || null, cc_them: ccThem.trim() || null }).eq('org_id', await toChucHienTai()).eq('id', id);
    if (error) throw new Error(error.message);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true };
  });
}

/** Kiểm và chuẩn hoá các mốc chiết khấu nhập từ form: từ tăng dần, không chồng lấn, tỷ lệ 0–100%. */
function boBacChietKhau(raw: FormDataEntryValue | null, ten: string): { tu: number; den: number | null; ty: number }[] {
  const ds: any[] = raw ? JSON.parse(String(raw)) : [];
  const num = (x: string) => Number(String(x ?? '').replace(/[^\d.]/g, ''));
  const out = ds.filter((r) => String(r.tu ?? '').trim() !== '' || String(r.ty ?? '').trim() !== '').map((r) => {
    const tu = num(r.tu), den = String(r.den ?? '').trim() === '' ? null : num(r.den), ty = num(r.ty) / 100;
    if (!Number.isFinite(tu) || tu < 0) throw new Error(`Mốc ${ten}: từ phải là số không âm.`);
    if (den !== null && !(den > tu)) throw new Error(`Mốc ${ten}: đến phải lớn hơn từ.`);
    if (!Number.isFinite(ty) || ty < 0 || ty > 1) throw new Error(`Mốc ${ten}: tỷ lệ phải từ 0 đến 100%.`);
    return { tu, den, ty };
  }).sort((a, b) => a.tu - b.tu);
  for (let i = 1; i < out.length; i++) {
    const truoc = out[i - 1];
    if (truoc.den === null || truoc.den > out[i].tu) throw new Error(`Mốc ${ten}: các mốc chồng lấn nhau.`);
  }
  return out;
}

function vaThamSo(fd: FormData): any | null {
  const loai = String(fd.get('loai_tham_so') ?? '');
  const so = (k: string) => Number(String(fd.get(k) ?? '').replace(/[^\d.]/g, ''));
  switch (loai) {
    case 'ky_hai_dot': { const c = so('ngay_cat'); if (!(c >= 1 && c <= 27)) throw new Error('Ngày cắt đợt 1 phải từ 1 đến 27.'); return { ky: { kieu: 'hai_dot', ngay_cat: c } }; }
    case 'ky_thang': return { ky: { kieu: 'thang' } };
    case 'chiet_khau': {
      if (String(fd.get('kieu_ck') ?? '') === 'bac') {
        const bacKs = boBacChietKhau(fd.get('bac_ks'), 'khách sạn'), bacVmb = boBacChietKhau(fd.get('bac_vmb'), 'vé máy bay');
        const bac: any = {};
        if (bacKs.length) bac.khach_san = bacKs;
        if (bacVmb.length) bac.ve_may_bay = bacVmb;
        if (!Object.keys(bac).length) throw new Error('Chưa nhập mốc chiết khấu nào.');
        return { bac_chiet_khau: bac };
      }
      return { ty_le_chiet_khau: { khach_san: so('ck_ks') / 100, ve_may_bay: so('ck_vmb') / 100 } };
    }
    case 'phi': return { phi_dich_vu: { khach_san: so('phi_ks'), ve_may_bay: so('phi_vmb') } };
    case 'tai_khoan': return { tai_khoan: { so: String(fd.get('tk_so') ?? '').trim(), ngan_hang: String(fd.get('tk_ngan_hang') ?? '').trim() } };
    case 'han_muc': return { han_muc_thang: so('han_muc') };
    case 'json': { try { return JSON.parse(String(fd.get('json') ?? '{}')); } catch { throw new Error('JSON tham số không hợp lệ.'); } }
    default: return null;
  }
}

export async function deXuatSuaDoi(fd: FormData): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const pb = (n.phong_ban ?? String(fd.get('phong_ban') ?? '')) as PhongBan;
    if (!duocLam(n, pb)) throw new Error('Chọn phòng ban đề xuất.');
    const sb = supabaseAdmin();
    const hopDongId = String(fd.get('hop_dong_id')), ma = String(fd.get('ma_quy_tac'));
    const { data: qt } = await sb.from('tt_quy_tac').select('*').eq('org_id', await toChucHienTai()).eq('hop_dong_id', hopDongId).eq('ma', ma).single();
    if (!qt) throw new Error('Không tìm thấy quy tắc.');
    const moi = String(fd.get('noi_dung_moi') ?? '').trim(), lyDo = String(fd.get('ly_do') ?? '').trim();
    const hieuLuc = String(fd.get('hieu_luc_tu') ?? '');
    if (!moi || !lyDo) throw new Error('Nhập nội dung mới và lý do.');
    if (!/^\d{4}-\d{2}$/.test(hieuLuc)) throw new Error('Chọn tháng bắt đầu hiệu lực.');
    const { count } = await sb.from('tt_sua_doi').select('id', { count: 'exact', head: true }).eq('org_id', await toChucHienTai()).eq('hop_dong_id', hopDongId);
    // Loại thay đổi: chọn trên form (loai); mặc định: có thay đổi tham số tiền → điều khoản tiền, còn lại → mô tả
    const loaiChon = String(fd.get('loai') ?? '').trim() || (vaThamSo(fd) ? 'dieu_khoan_tien' : 'mo_ta');
    await (await import('@/lib/tuan-thu/loai-thay-doi')).damBaoLoaiThayDoi(await toChucHienTai());
    const { data: loaiTonTai } = await sb.from('tt_quorum_loai').select('loai').eq('org_id', await toChucHienTai()).eq('loai', loaiChon).maybeSingle();
    if (!loaiTonTai) throw new Error('Loại thay đổi không có trong cấu hình quorum.');
    const { data: sd, error } = await sb.from('tt_sua_doi').insert(themOrg({
      loai: loaiChon,
      hop_dong_id: hopDongId, so: (count ?? 0) + 1, ma_quy_tac: ma, phong_ban: pb,
      noi_dung_goc: `${qt.noi_dung}${qt.gia_tri ? ` — ${qt.gia_tri}` : ''}`, noi_dung_moi: moi,
      gia_tri_moi: String(fd.get('gia_tri_moi') ?? '').trim() || null, thay_doi_tham_so: vaThamSo(fd),
      ly_do: lyDo, can_cu: String(fd.get('can_cu') ?? '').trim() || null, hieu_luc_tu: hieuLuc, de_xuat_boi: n.id,
    }, await toChucHienTai())).select('id').single();
    if (error || !sd) throw new Error(error?.message ?? 'Không lưu được đề xuất.');
    await sb.from('tt_sua_doi_duyet').insert(themOrg({ sua_doi_id: sd.id, phong_ban: pb, quyet_dinh: 'dong_y', y_kien: 'Phòng đề xuất', nguoi: n.id, cap: 0 }, await toChucHienTai()));
    // Chuỗi duyệt: riêng của khách (SQL 86) thắng mặc định của loại; ghim vào đề xuất
    const chuoi = await chuoiThamSoCho(sb, await toChucHienTai(), hopDongId, loaiChon);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.de_xuat_sua_doi', entity: 'tt_sua_doi', entityId: sd.id, after: { loai: loaiChon, chuoi: chuoi.nguon, so_cap: chuoi.cap.length } });
    const { capCanDuyetTiep } = await import('@/lib/tuan-thu/chuoi-tham-so');
    const dau = chuoi.canDuyet && chuoi.cap.length ? capCanDuyetTiep(chuoi.cap, 1) : null;
    if (chuoi.cap.length && chuoi.canDuyet) {
      await sb.from('tt_sua_doi').update({ cap_cho: dau?.cap?.so ?? chuoi.cap.length, tong_cap: chuoi.cap.length }).eq('org_id', await toChucHienTai()).eq('id', sd.id);
      // Chưa chạy SQL 86 thì không có cột chuoi: bỏ qua, đề xuất đọc chuỗi mặc định của loại
      await sb.from('tt_sua_doi').update({ chuoi: chuoi.cap }).eq('org_id', await toChucHienTai()).eq('id', sd.id);
      for (const c of dau?.chiBaoTin ?? []) await baoCapSuaDoi(await toChucHienTai(), sd.id, c, true);
    }
    // Không cần duyệt, hoặc mọi cấp chỉ nhận thông tin: áp dụng ngay
    if (!chuoi.canDuyet || (dau && !dau.cap)) {
      const { data: sdFull } = await sb.from('tt_sua_doi').select('*').eq('org_id', await toChucHienTai()).eq('id', sd.id).single();
      if (sdFull) await apDungSuaDoi(sb, sd.id, sdFull);
      await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_truc_tiep', entity: 'tt_sua_doi', entityId: sd.id, after: { loai: loaiChon, ma_quy_tac: ma, chuoi: chuoi.nguon } });
      revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout');
      return { ok: true, id: sd.id, thongBao: !chuoi.canDuyet ? 'Loại thay đổi này không cần duyệt: đã áp dụng ngay.' : 'Các cấp chỉ nhận thông tin: đã áp dụng ngay và báo người nhận.' };
    }
    revalidatePath('/tuan-thu/sua-doi');
    if (dau?.cap) {
      await baoCapSuaDoi(await toChucHienTai(), sd.id, dau.cap, false);
      return { ok: true, id: sd.id, thongBao: `Đã gửi đề xuất, chờ cấp ${dau.cap.so} duyệt${chuoi.nguon === 'khach' ? ' (chuỗi riêng của khách)' : ''}.` };
    }
    {
      const cau = await docCauHinhQuyTrinh();
      await thongBaoPhong(await toChucHienTai(), cau.roles.map((r) => r.key), { tieuDe: `Đề xuất sửa đổi chờ phòng bạn đồng ý`, noiDung: `Mở trang Việc của tôi để xem và đồng ý.`, lienKet: `/tuan-thu/viec`, entity: 'tt_sua_doi', entityId: String(sd.id) });
    }
    return { ok: true, id: sd.id };
  });
}

/** Bật/tắt tự gửi cho khách và xác nhận đã kiểm định. CEO hoặc người được cấp quyền quản trị. */
export async function capNhatTuGui(id: string, bat: boolean, daKiemDinh: boolean): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    if (n.phong_ban !== 'ceo' && !coQuyen(n, 'quan_tri')) throw new Error('Chỉ CEO bật tự gửi cho khách.');
    const sb = supabaseAdmin();
    const { data: hd } = await sb.from('tt_hop_dong').select('nguong_tien').eq('org_id', await toChucHienTai()).eq('id', id).maybeSingle();
    if (bat && hd?.nguong_tien == null) throw new Error('Đặt ngưỡng tiền của khách trước khi bật tự gửi.');
    if (bat && !daKiemDinh) throw new Error('Phải xác nhận đã kiểm định bảng kê tự động trước khi bật.');
    const capNhat = bat
      ? { tu_gui: true, tu_gui_kiem_dinh_luc: new Date().toISOString(), tu_gui_kiem_dinh_boi: n.id }
      : { tu_gui: false, tu_gui_kiem_dinh_luc: null, tu_gui_kiem_dinh_boi: null };
    const { error } = await sb.from('tt_hop_dong').update(capNhat).eq('org_id', await toChucHienTai()).eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: bat ? 'tuan_thu.bat_tu_gui' : 'tuan_thu.tat_tu_gui', entity: 'tt_hop_dong', entityId: id });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: bat ? 'Đã bật tự gửi cho khách.' : 'Đã tắt tự gửi.' };
  });
}

/** Kế toán bỏ qua một cảnh báo mức giải trình, có lý do. Cảnh báo chặn gửi không bỏ qua được. */
export async function boQuaCanhBao(canhBaoId: number, lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    if (!lyDo.trim()) throw new Error('Bỏ qua phải ghi lý do.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: cb } = await sb.from('tt_canh_bao').select('lan_chay_id, muc_do, ma_quy_tac, noi_dung').eq('org_id', org).eq('id', canhBaoId).single();
    if (!cb) throw new Error('Không tìm thấy cảnh báo.');
    if (cb.muc_do === 'chan_gui') throw new Error('Cảnh báo chặn gửi không bỏ qua được: sửa dữ liệu, giải trình, hoặc nhờ người chặn gỡ.');
    if (cb.muc_do !== 'giai_trinh') throw new Error('Cảnh báo này không cần bỏ qua.');
    await sb.from('tt_canh_bao').update({ bo_qua: true, bo_qua_ly_do: lyDo.trim(), bo_qua_boi: n.id, bo_qua_luc: new Date().toISOString() }).eq('org_id', org).eq('id', canhBaoId);
    await ghiNhatKy(sb, cb.lan_chay_id, null, 'bo_qua_canh_bao', `Bỏ qua cảnh báo ${cb.ma_quy_tac}: ${lyDo.trim()}`, n.email);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.bo_qua_canh_bao', entity: 'tt_canh_bao', entityId: String(canhBaoId), after: { ly_do: lyDo.trim() } });
    revalidatePath(`/tuan-thu/chay/${cb.lan_chay_id}`);
    return { ok: true, thongBao: 'Đã bỏ qua cảnh báo, ghi nhật ký.' };
  });
}

/** Ghi một dòng nhật ký của lần chạy (không làm hỏng thao tác nếu lỗi). */
async function ghiNhatKy(sb: ReturnType<typeof supabaseAdmin>, lanId: string, vong: number | null, loai: string, noi: string, email: string | null) {
  try {
    await sb.from('tt_nhat_ky_lan_chay').insert(themOrg({ lan_chay_id: lanId, vong, loai, noi_dung: noi, nguoi_email: email }, await toChucHienTai()));
  } catch (e) { console.error('[nhat ky]', e); }
}

/** Điều kiện của lần chạy để quyết định bước nào chạy: cảnh báo chặn, ngoại lệ, tổng tiền so với ngưỡng khách. */
async function ngCanhLanChay(sb: ReturnType<typeof supabaseAdmin>, lanId: string, lc: any): Promise<NgCanh> {
  const org = await toChucHienTai();
  const [{ data: cb }, { data: hd }] = await Promise.all([
    sb.from('tt_canh_bao').select('muc_do').eq('org_id', org).eq('lan_chay_id', lanId),
    sb.from('tt_hop_dong').select('nguong_tien').eq('org_id', org).eq('id', lc.hop_dong_id).maybeSingle(),
  ]);
  const muc = new Set(((cb ?? []) as any[]).map((x) => x.muc_do));
  const nguong = hd?.nguong_tien != null ? Number(hd.nguong_tien) : null;
  return {
    coCanhBaoChan: muc.has('chan_gui'),
    coNgoaiLe: muc.has('giai_trinh'),
    tongTien: Number(lc.tong_hop?.tong_cong ?? 0),
    nguongTien: nguong,
  };
}

/** Áp dụng một sửa đổi đã được duyệt (hoặc sửa trực tiếp không cần duyệt): ghi phiên bản tham số và cập nhật quy tắc. */
async function apDungSuaDoi(sb: ReturnType<typeof supabaseAdmin>, id: string, sd: any) {
  const org = await toChucHienTai();
  const { data: cuoi } = await sb.from('tt_bo_quy_tac').select('*').eq('org_id', org).eq('hop_dong_id', sd.hop_dong_id).order('phien_ban', { ascending: false }).limit(1).single();
  if (sd.thay_doi_tham_so) {
    await sb.from('tt_bo_quy_tac').insert(themOrg({ hop_dong_id: sd.hop_dong_id, phien_ban: (cuoi?.phien_ban ?? 0) + 1,
      tham_so: gopSau(cuoi?.tham_so ?? {}, sd.thay_doi_tham_so), hieu_luc_tu: sd.hieu_luc_tu,
      ghi_chu: `SĐ-${String(sd.so).padStart(2, '0')} (${sd.ma_quy_tac}): ${sd.noi_dung_moi}` }, org));
  }
  await sb.from('tt_quy_tac').update({ noi_dung: sd.noi_dung_moi, ...(sd.gia_tri_moi ? { gia_tri: sd.gia_tri_moi } : {}),
    can_cu: `SĐ-${String(sd.so).padStart(2, '0')} hiệu lực từ ${sd.hieu_luc_tu}${sd.can_cu ? ` — ${sd.can_cu}` : ''}`, chot: 'dong_y' }).eq('org_id', org)
    .eq('hop_dong_id', sd.hop_dong_id).eq('ma', sd.ma_quy_tac);
  await sb.from('tt_sua_doi').update({ trang_thai: 'hieu_luc' }).eq('org_id', org).eq('id', id);
}

/** Thành viên đang hoạt động của mỗi role trong tổ chức hiện tại (cho quorum theo chế độ "tất cả" và "đa số"). */
const thanhVienTheoRole = async () => thanhVienHoatDongTheoPhong(await toChucHienTai());

type QuyetSuaDoi = 'dong_y' | 'khong_dong_y' | 'tra_ve';
type TraVeDen = 'cap_truoc' | 'nguoi_de_xuat';

/**
 * Đường duyệt theo cấp cho đổi tham số: đúng cách đề xuất sửa quy tắc (đồng ý theo người / đa số / tất cả, không tính người đề xuất),
 * không duyệt hai cấp liên tiếp, Trả về (cấp trước / người đề xuất, SQL 95), quyết định tính theo vòng.
 */
async function duyetSuaDoiTheoCap(sb: ReturnType<typeof supabaseAdmin>, n: any, id: string, sd: any, pb: string, quyetDinh: QuyetSuaDoi, yKien: string, traVeDen: TraVeDen): Promise<KQ> {
  const { capDaQua } = await import('@/lib/tuan-thu/duyet-cap');
  const { capCho, capCanDuyetTiep } = await import('@/lib/tuan-thu/chuoi-tham-so');
  const { nguoiDuocDuyetCap } = await import('./de-xuat-quy-tac-actions');
  const { capCanDuyetTruoc, quyetCuaVong, xetCapLienTiep } = await import('@/lib/tuan-thu/quy-tac-chung');
  const { chenCoDuPhong, CAN_SQL_95 } = await import('@/lib/tuan-thu/duyet-luong');
  const org = await toChucHienTai();
  const chuoi = await chuoiCuaSuaDoi(sb, org, sd);
  const cap = chuoi.find((c) => c.so === sd.cap_cho);
  if (!cap) throw new Error('Chuỗi duyệt không còn cấp này; admin xử lý.');
  if (sd.de_xuat_boi === n.id) throw new Error('Không tự duyệt đề xuất của chính mình.');
  const vong = sd.vong ?? 1;
  const laAdmin = n.laAdmin || coQuyen(n, 'quan_tri');
  const { data: tatCaDy } = await sb.from('tt_sua_doi_duyet').select('*').eq('org_id', org).eq('sua_doi_id', id);
  const dyAll = (tatCaDy ?? []) as any[];
  const truoc = capCanDuyetTruoc(chuoi, sd.cap_cho);
  // Người đã đồng ý cấp trước trong vòng hiện tại không duyệt tiếp cấp này
  const daTruoc = truoc ? quyetCuaVong(dyAll, vong).filter((r) => r.cap === truoc.so && r.quyet_dinh === 'dong_y').map((r) => r.nguoi).filter(Boolean) : [];
  const xet = xetCapLienTiep(await nguoiDuocDuyetCap(org, cap), sd.de_xuat_boi, daTruoc, n.id, laAdmin);
  if (!xet.choPhep) throw new Error(xet.lyDo ?? 'Bạn không thuộc người duyệt ở cấp này.');
  if (quyetCuaVong(dyAll, vong).some((r) => r.cap === sd.cap_cho && r.nguoi === n.id)) throw new Error('Bạn đã quyết định ở cấp này rồi.');
  const veCapTruoc = quyetDinh === 'tra_ve' && traVeDen === 'cap_truoc';
  if (veCapTruoc && !truoc) throw new Error('Đang ở cấp đầu; chỉ trả về được người đề xuất.');
  const ghiChu = (yKien.trim() + (xet.ngoaiLe ? ' [admin duyệt thay: cấp không còn người khác]' : '')) || null;
  const { error: exErr } = await chenCoDuPhong('tt_sua_doi_duyet', themOrg({ sua_doi_id: id, phong_ban: pb, quyet_dinh: quyetDinh, y_kien: ghiChu, nguoi: n.id, luc: new Date().toISOString(), cap: sd.cap_cho, vong, tra_ve_den: quyetDinh === 'tra_ve' ? traVeDen : null }, org), ['vong', 'tra_ve_den']);
  if (exErr) throw new Error(exErr.message.includes('duplicate') ? 'Bạn đã quyết định ở cấp này rồi.' : /check/i.test(exErr.message) ? CAN_SQL_95 : exErr.message);
  if (quyetDinh === 'tra_ve') return traVeSuaDoi(sb, org, n, id, sd, veCapTruoc ? truoc : null, yKien);
  if (quyetDinh !== 'dong_y') {
    await sb.from('tt_sua_doi').update({ trang_thai: 'tu_choi' }).eq('org_id', org).eq('id', id);
    await baoNguoiDeXuatSuaDoi(sd, 'Đề xuất đổi tham số bị từ chối', yKien.trim());
    revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: 'Đề xuất bị từ chối.' };
  }
  const { data: dyMoi } = await sb.from('tt_sua_doi_duyet').select('*').eq('org_id', org).eq('sua_doi_id', id).eq('cap', sd.cap_cho).eq('quyet_dinh', 'dong_y');
  const kq = capDaQua(capCho(cap), xet.duoc, sd.de_xuat_boi ?? '', quyetCuaVong((dyMoi ?? []) as any[], vong).map((r: any) => r.nguoi).filter(Boolean));
  // Admin quyết định thay khi cấp không có người duyệt nào khác người đề xuất (hoặc người đã duyệt cấp trước)
  const quaNho = !kq.qua && (xet.ngoaiLe || (laAdmin && !xet.duoc.length));
  if (!kq.qua && !quaNho) { revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout'); return { ok: true, thongBao: 'Đã đồng ý. Còn người khác cần đồng ý ở cấp này.' }; }
  const tiep = capCanDuyetTiep(chuoi, sd.cap_cho + 1);
  for (const c of tiep.chiBaoTin) await baoCapSuaDoi(org, id, c, true);
  if (tiep.cap) {
    await sb.from('tt_sua_doi').update({ cap_cho: tiep.cap.so }).eq('org_id', org).eq('id', id);
    await baoCapSuaDoi(org, id, tiep.cap, false);
    revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã qua cấp ${sd.cap_cho}, chuyển cấp ${tiep.cap.so}.` };
  }
  const { data: sdMoi } = await sb.from('tt_sua_doi').select('*').eq('org_id', org).eq('id', id).single();
  await apDungSuaDoi(sb, id, sdMoi);
  revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout');
  return { ok: true, thongBao: 'Đủ người duyệt ở các cấp — sửa đổi đã có hiệu lực.' };
}

/** Trả về: có cấp trước → cấp đó duyệt lại (vòng mới); không → về người đề xuất (trạng thái tra_ve, sửa rồi gửi lại). */
async function traVeSuaDoi(sb: ReturnType<typeof supabaseAdmin>, org: string, n: any, id: string, sd: any, capTruoc: { so: number; loai: 'phong' | 'nguoi'; gia_tri: string } | null, yKien: string): Promise<KQ> {
  const { CAN_SQL_95 } = await import('@/lib/tuan-thu/duyet-luong');
  if (capTruoc) {
    const { error } = await sb.from('tt_sua_doi').update({ cap_cho: capTruoc.so, vong: (sd.vong ?? 1) + 1 }).eq('org_id', org).eq('id', id);
    if (error) throw new Error(/vong/.test(error.message) ? CAN_SQL_95 : error.message);
    const { thongBaoCap } = await import('@/lib/tuan-thu/thong-bao');
    await thongBaoCap(org, capTruoc, { tieuDe: `Đề xuất đổi tham số SĐ-${String(sd.so).padStart(2, '0')} được trả về cấp bạn`, noiDung: `Cấp ${sd.cap_cho} trả về: ${yKien.trim()}. Xem và duyệt lại.`, lienKet: `/tuan-thu/quy-tac/${sd.hop_dong_id}#sua-doi`, entity: 'tt_sua_doi', entityId: id });
  } else {
    const { error } = await sb.from('tt_sua_doi').update({ trang_thai: 'tra_ve' }).eq('org_id', org).eq('id', id);
    if (error) throw new Error(/check/i.test(error.message) ? CAN_SQL_95 : error.message);
    await baoNguoiDeXuatSuaDoi(sd, `Đề xuất đổi tham số SĐ-${String(sd.so).padStart(2, '0')} được trả về bạn`, `Lý do: ${yKien.trim()}. Sửa rồi gửi lại ở trang quy tắc của khách.`);
  }
  await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_doi_tra_ve', entity: 'tt_sua_doi', entityId: id, after: { ly_do: yKien.trim(), ve: capTruoc ? `cap_${capTruoc.so}` : 'nguoi_de_xuat' } });
  revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout');
  return { ok: true, thongBao: capTruoc ? `Đã trả về cấp ${capTruoc.so}.` : 'Đã trả về người đề xuất.' };
}

async function baoNguoiDeXuatSuaDoi(sd: any, tieuDe: string, noiDung: string) {
  if (!sd.de_xuat_boi) return;
  const { thongBaoNguoi } = await import('@/lib/tuan-thu/thong-bao');
  const { data: pf } = await supabaseAdmin().from('profiles').select('email').eq('id', sd.de_xuat_boi).maybeSingle();
  await thongBaoNguoi([{ id: sd.de_xuat_boi, email: (pf as any)?.email ?? null }], { tieuDe, noiDung, lienKet: `/tuan-thu/quy-tac/${sd.hop_dong_id}#sua-doi`, entity: 'tt_sua_doi', entityId: sd.id });
}

/** Người đề xuất sửa đề xuất đổi tham số bị trả về rồi gửi lại: duyệt lại từ đầu (vòng mới). */
export async function guiLaiSuaDoi(id: string, noiDungMoi: string, giaTriMoi: string, ghiChu: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: sd } = await sb.from('tt_sua_doi').select('*').eq('org_id', org).eq('id', id).single();
    if (!sd) throw new Error('Không tìm thấy đề xuất.');
    if ((sd as any).trang_thai !== 'tra_ve') throw new Error('Chỉ gửi lại đề xuất đang bị trả về.');
    if ((sd as any).de_xuat_boi !== n.id) throw new Error('Chỉ người đề xuất gửi lại.');
    if (!noiDungMoi.trim()) throw new Error('Nội dung mới không được để trống.');
    const vongMoi = ((sd as any).vong ?? 1) + 1;
    const capNhat: Record<string, unknown> = { noi_dung_moi: noiDungMoi.trim(), gia_tri_moi: giaTriMoi.trim() || null, trang_thai: 'cho_duyet', vong: vongMoi };
    let dau: { so: number; loai: 'phong' | 'nguoi'; gia_tri: string } | null = null;
    if (((sd as any).tong_cap ?? 0) > 0) {
      const { capCanDuyetTiep } = await import('@/lib/tuan-thu/chuoi-tham-so');
      const chuoi = await chuoiCuaSuaDoi(sb, org, sd);
      const t = capCanDuyetTiep(chuoi, 1);
      dau = (t.cap as any) ?? null;
      capNhat.cap_cho = t.cap?.so ?? chuoi.length;
      for (const c of t.chiBaoTin) await baoCapSuaDoi(org, id, c, true);
    }
    const { error } = await sb.from('tt_sua_doi').update(capNhat).eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    const { chenCoDuPhong } = await import('@/lib/tuan-thu/duyet-luong');
    await chenCoDuPhong('tt_sua_doi_duyet', themOrg({ sua_doi_id: id, phong_ban: (sd as any).phong_ban, quyet_dinh: 'dong_y', y_kien: `Gửi lại${ghiChu.trim() ? `: ${ghiChu.trim()}` : ''}`, nguoi: n.id, cap: 0, vong: vongMoi }, org), ['vong']);
    if (dau) await baoCapSuaDoi(org, id, dau, false);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_doi_gui_lai', entity: 'tt_sua_doi', entityId: id, before: { noi_dung_moi: (sd as any).noi_dung_moi, gia_tri_moi: (sd as any).gia_tri_moi }, after: { noi_dung_moi: noiDungMoi.trim(), gia_tri_moi: giaTriMoi.trim() || null, ghi_chu: ghiChu.trim() } });
    revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: 'Đã gửi lại đề xuất.' };
  });
}

/** Chuỗi duyệt cho đề xuất đổi tham số mới: riêng của khách (SQL 86) thắng mặc định của loại. Bảng riêng chưa có thì dùng mặc định. */
async function chuoiThamSoCho(sb: ReturnType<typeof supabaseAdmin>, org: string, hopDongId: string, loai: string) {
  const { chonChuoiThamSo } = await import('@/lib/tuan-thu/chuoi-tham-so');
  const { data: md } = await sb.from('tt_quorum_loai').select('loai, can_duyet, cap').eq('org_id', org).eq('loai', loai).maybeSingle();
  const { data: rieng, error } = await sb.from('tt_quorum_loai_khach').select('hop_dong_id, loai, can_duyet, cap').eq('org_id', org).eq('hop_dong_id', hopDongId).eq('loai', loai);
  return chonChuoiThamSo(md as any, error ? [] : ((rieng ?? []) as any[]), hopDongId, loai);
}

/** Chuỗi của một đề xuất đang chờ: bản đã ghim (SQL 86), không có thì chuỗi mặc định hiện tại của loại. */
async function chuoiCuaSuaDoi(sb: ReturnType<typeof supabaseAdmin>, org: string, sd: any) {
  const { chuoiCuaDeXuat } = await import('@/lib/tuan-thu/chuoi-tham-so');
  if (Array.isArray(sd.chuoi) && sd.chuoi.length) return chuoiCuaDeXuat(sd, null);
  const { data: lq } = await sb.from('tt_quorum_loai').select('cap').eq('org_id', org).eq('loai', sd.loai).maybeSingle();
  return chuoiCuaDeXuat(sd, (lq?.cap ?? []) as any[]);
}

/** Báo người ở một cấp đổi tham số (chuông và email): cấp cần duyệt thì mời quyết định, cấp chỉ nhận thông tin thì báo tin. */
async function baoCapSuaDoi(org: string, id: string, c: { loai: 'phong' | 'nguoi'; gia_tri: string }, chiBaoTin: boolean) {
  const { thongBaoCap } = await import('@/lib/tuan-thu/thong-bao');
  if (!c?.gia_tri) return;
  const viec = chiBaoTin
    ? { tieuDe: 'Thông tin: có đề xuất đổi tham số', noiDung: 'Bạn ở cấp chỉ nhận thông tin, không cần quyết định. Mở Sửa đổi để xem.', lienKet: '/tuan-thu/quy-tac', entity: 'tt_sua_doi', entityId: id }
    : { tieuDe: 'Đề xuất đổi tham số chờ bạn duyệt', noiDung: 'Mở Việc của tôi để xem và quyết định.', lienKet: '/tuan-thu/viec', entity: 'tt_sua_doi', entityId: id };
  await thongBaoCap(org, c, viec);
}

export async function duyetSuaDoi(id: string, pb: PhongBan, quyetDinh: QuyetSuaDoi, yKien: string, traVeDen: TraVeDen = 'nguoi_de_xuat'): Promise<KQ> {
  return lam(async () => {
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: sd } = await sb.from('tt_sua_doi').select('*').eq('org_id', org).eq('id', id).single();
    if (!sd) throw new Error('Không tìm thấy đề xuất.');
    if (sd.trang_thai !== 'cho_duyet') throw new Error('Đề xuất đã chốt.');
    if (quyetDinh === 'khong_dong_y' && !yKien.trim()) throw new Error('Không đồng ý phải ghi lý do.');
    if (quyetDinh === 'tra_ve' && !yKien.trim()) throw new Error('Trả về phải ghi lý do.');
    // Đường theo cấp: quyền xét theo người duyệt của cấp (có thể là người cụ thể ở phòng khác), không theo phòng
    if ((sd as any).tong_cap > 0) {
      const nc = await batBuoc();
      return duyetSuaDoiTheoCap(sb, nc, id, sd as any, nc.phong_ban ?? pb, quyetDinh, yKien, traVeDen);
    }
    const n = await batBuoc(pb);
    const { quyetCuaVong } = await import('@/lib/tuan-thu/quy-tac-chung');
    const { chenCoDuPhong } = await import('@/lib/tuan-thu/duyet-luong');
    const vong = (sd as any).vong ?? 1;
    if (quyetDinh === 'tra_ve') {
      if (traVeDen === 'cap_truoc') throw new Error('Đề xuất duyệt theo phòng không có cấp trước; chỉ trả về được người đề xuất.');
      if ((sd as any).de_xuat_boi === n.id) throw new Error('Không tự trả về đề xuất của chính mình.');
      await chenCoDuPhong('tt_sua_doi_duyet', themOrg({ sua_doi_id: id, phong_ban: pb, quyet_dinh: 'tra_ve', y_kien: yKien.trim(), nguoi: n.id, luc: new Date().toISOString(), cap: -1, vong, tra_ve_den: 'nguoi_de_xuat' }, org), ['vong', 'tra_ve_den']);
      return traVeSuaDoi(sb, org, n, id, sd, null, yKien);
    }
    // Quyết định của phòng trong vòng hiện tại: thay quyết định cũ cùng vòng (vòng trước giữ làm lịch sử)
    const { data: cu } = await sb.from('tt_sua_doi_duyet').select('*').eq('org_id', org).eq('sua_doi_id', id).eq('phong_ban', pb).eq('cap', 0);
    const xoa = quyetCuaVong((cu ?? []) as any[], vong).map((r) => r.duyet_id).filter(Boolean);
    if (xoa.length) await sb.from('tt_sua_doi_duyet').delete().eq('org_id', org).in('duyet_id', xoa);
    await chenCoDuPhong('tt_sua_doi_duyet', themOrg({ sua_doi_id: id, phong_ban: pb, quyet_dinh: quyetDinh, y_kien: yKien.trim() || null, nguoi: n.id, luc: new Date().toISOString(), cap: 0, vong }, org), ['vong']);
    const { data: dsAll } = await sb.from('tt_sua_doi_duyet').select('*').eq('org_id', org).eq('sua_doi_id', id).eq('cap', 0);
    const ds = quyetCuaVong((dsAll ?? []) as any[], vong);
    const { data: loaiRow } = await sb.from('tt_quorum_loai').select('buoc_keys').eq('org_id', org).eq('loai', (sd as any).loai ?? 'dieu_khoan_tien').maybeSingle();
    const buocKeys: string[] | null = loaiRow?.buoc_keys ?? null;
    let thongBao: string | undefined;
    if (ds.some((d: any) => d.quyet_dinh === 'khong_dong_y')) {
      await sb.from('tt_sua_doi').update({ trang_thai: 'tu_choi' }).eq('org_id', org).eq('id', id);
      thongBao = 'Đề xuất bị từ chối.';
    } else if (quorumSuaDoiDat(await docCauHinhQuyTrinh(), ds.filter((d) => d.quyet_dinh === 'dong_y').map((d) => ({ roleKey: d.phong_ban, nguoi: d.nguoi })), await thanhVienTheoRole(), buocKeys)) {
      await apDungSuaDoi(sb, id, sd);
      thongBao = 'Đủ quorum head đồng ý — sửa đổi đã có hiệu lực.';
    }
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: `tuan_thu.sua_doi_${quyetDinh}`, entity: 'tt_sua_doi', entityId: id, after: { pb, yKien } });
    revalidatePath('/tuan-thu/sua-doi'); revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao };
  });
}

/** Cấp hoặc thu hồi quyền bổ sung (quan_tri, kich_hoat, xem_bao_cao) cho người trong tổ chức. Chỉ admin hoặc người có quyền quản trị. */
export async function datQuyen(userId: string, quyen: QuyenTT, bat: boolean): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n || !n.laAdmin) throw new Error('Chỉ admin cấp quyền.');
    if (!['quan_tri', 'kich_hoat', 'xem_bao_cao'].includes(quyen)) throw new Error('Quyền không hợp lệ.');
    const toChuc = await toChucHienTai();
    const sb = supabaseAdmin();
    const { data: tv } = await sb.from('tt_nguoi_to_chuc').select('org_id').eq('user_id', userId).eq('org_id', toChuc).maybeSingle();
    if (!tv) throw new Error('Người này chưa thuộc tổ chức của bạn.');
    const { error } = bat
      ? await sb.from('tt_quyen').upsert(themOrg({ user_id: userId, quyen, cap_boi: n.id }, toChuc))
      : await sb.from('tt_quyen').delete().eq('org_id', toChuc).eq('user_id', userId).eq('quyen', quyen);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: bat ? 'tuan_thu.cap_quyen' : 'tuan_thu.thu_quyen', entity: 'tt_quyen', entityId: userId, after: { quyen } });
    revalidatePath('/tuan-thu');
    return { ok: true, thongBao: `${bat ? 'Đã cấp' : 'Đã thu hồi'} quyền ${quyen}.` };
  });
}

export async function ganThanhVien(userId: string, phongBan: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n?.laAdmin) throw new Error('Chỉ admin phân quyền.');
    const sb = supabaseAdmin();
    const ma = phongBan ? chuanHoaMa(phongBan) : '';
    if (ma && !(await docCauHinhQuyTrinh()).roles.some((r) => r.key === ma)) throw new Error(`Role "${phongBan}" chưa có trong cấu hình.`);
    const toChuc = await toChucHienTai();
    if (ma) {
      const { data: tc } = await sb.from('tt_nguoi_to_chuc').select('org_id').eq('user_id', userId);
      if ((tc ?? []).some((x: any) => x.org_id !== toChuc)) throw new Error('Người này thuộc tổ chức khác.');
      await sb.from('tt_nguoi_to_chuc').upsert({ user_id: userId, org_id: toChuc }, { ignoreDuplicates: true });
    }
    const { error } = ma
      ? await sb.from('tt_thanh_vien').upsert(themOrg({ user_id: userId, phong_ban: ma }, toChuc))
      : await sb.from('tt_thanh_vien').delete().eq('org_id', toChuc).eq('user_id', userId);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.gan_thanh_vien', entity: 'tt_thanh_vien', entityId: userId, after: { phongBan } });
    revalidatePath('/tuan-thu/thanh-vien');
    return { ok: true, thongBao: ma ? `Đã gán ${TEN_PHONG_BAN[ma] ?? ma}.` : 'Đã bỏ quyền.' };
  });
}

// ---------------------------------------------------------------------
// Demand / Supply kiểm soát: chặn và gỡ chặn
// ---------------------------------------------------------------------
export async function chanLanChay(lanId: string, pb: PhongBan, lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc(pb);
    if (!lyDo.trim()) throw new Error('Chặn phải ghi lý do.');
    const sb = supabaseAdmin();
    const { data: lc } = await sb.from('tt_lan_chay').select('*').eq('org_id', await toChucHienTai()).eq('id', lanId).single();
    if (!lc) throw new Error('Không tìm thấy lần chạy.');
    const cauHinh = await docCauHinhLanChay(lc);
    if (!coChan(cauHinh, pb)) throw new Error('Phòng này không có quyền chặn bảng kê.');
    if (lc.buoc === 'da_gui') throw new Error('Bảng kê đã gửi, không chặn được nữa.');
    // Chỉ chặn được khi bước của role đang chạy trong lần chạy này (theo điều kiện "chạy khi")
    const ngCanhChan = await ngCanhLanChay(sb, lanId, lc);
    if (!coTheKiemSoat(cauHinh, chuanHoaBuoc(cauHinh, lc.buoc, ngCanhChan), pb, 'chan', ngCanhChan)) throw new Error('Bước kiểm soát của bạn không chạy trong lần chạy này.');
    const { error } = await sb.from('tt_chan').insert(themOrg({ lan_chay_id: lanId, phong_ban: pb, ly_do: lyDo.trim(), nguoi: n.id, nguoi_email: n.email }, await toChucHienTai()));
    if (error) throw new Error(/tt_chan/.test(error.message) ? 'Cần chạy supabase/migrations/40_tuan_thu_chan.sql.' : error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.chan', entity: 'tt_lan_chay', entityId: lanId, after: { pb, lyDo } });
    await baoChoPhongBan(lanId, vaiTroCoDuyet(cauHinh) as PhongBan[], 'chan', `${TEN_PHONG_BAN[pb]} chặn: ${lyDo.trim()}`);
    revalidatePath(`/tuan-thu/chay/${lanId}`); revalidatePath('/tuan-thu');
    return { ok: true, thongBao: 'Đã chặn. CEO không duyệt được cho tới khi gỡ chặn.' };
  });
}

export async function goChan(chanId: number, ghiChu: string): Promise<KQ> {
  return lam(async () => {
    const sb = supabaseAdmin();
    const { data: c } = await sb.from('tt_chan').select('*').eq('org_id', await toChucHienTai()).eq('id', chanId).single();
    if (!c) throw new Error('Không tìm thấy lần chặn.');
    const n = await batBuoc(c.phong_ban as PhongBan);
    if (c.go_luc) throw new Error('Đã gỡ trước đó.');
    await sb.from('tt_chan').update({ go_luc: new Date().toISOString(), go_boi: n.id, go_email: n.email, go_ghi_chu: ghiChu.trim() || null }).eq('org_id', await toChucHienTai()).eq('id', chanId);
    // Học từ quyết định: chặn rồi gỡ kèm cách xử lý → gợi ý bổ sung skill cho phòng đó
    if (ghiChu.trim()) await sb.from('tt_skill_goi_y').insert(themOrg({ phong_ban: c.phong_ban, lan_chay_id: c.lan_chay_id, nguon: 'Chặn rồi gỡ chặn',
      noi_dung: `Từng chặn vì: ${c.ly_do} — gỡ sau khi: ${ghiChu.trim()}. Lần sau gặp tình huống tương tự, kiểm tra điều kiện gỡ này trước khi đề xuất chặn.` }, await toChucHienTai()));
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.go_chan', entity: 'tt_lan_chay', entityId: c.lan_chay_id, after: { ghiChu } });
    const { data: lcGo } = await sb.from('tt_lan_chay').select('*').eq('org_id', await toChucHienTai()).eq('id', c.lan_chay_id).maybeSingle();
    await baoChoPhongBan(c.lan_chay_id, vaiTroCoDuyet(await docCauHinhLanChay(lcGo as any)) as PhongBan[], 'go_chan', `${TEN_PHONG_BAN[c.phong_ban as PhongBan]} đã gỡ chặn${ghiChu.trim() ? `: ${ghiChu.trim()}` : ''}`);
    revalidatePath(`/tuan-thu/chay/${c.lan_chay_id}`); revalidatePath('/tuan-thu');
    return { ok: true, thongBao: 'Đã gỡ chặn.' };
  });
}

// ---------------------------------------------------------------------
// Kế toán sửa tay ô bảng kê (thường làm qua agent)
// ---------------------------------------------------------------------
export async function suaBangKe(lanId: string, thayDoi: { loai: 'khach_san' | 've_may_bay'; dong: number; cot: string; gia_tri_moi: string }[], lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    if (!lyDo.trim()) throw new Error('Sửa bảng kê phải ghi lý do.');
    if (!thayDoi.length) throw new Error('Không có ô nào cần sửa.');
    const sb = supabaseAdmin();
    const { data: lc } = await sb.from('tt_lan_chay').select('*').eq('org_id', await toChucHienTai()).eq('id', lanId).single();
    if (!lc) throw new Error('Không tìm thấy lần chạy.');
    if (lc.buoc === 'da_gui') throw new Error('Bảng kê đã gửi, không sửa được. Tạo lần chạy mới.');
    const dong = await docDongLanChay(lanId);
    const rows = thayDoi.map((t) => {
      const d = dong.find((x) => x.loai === t.loai && x.dong === Number(t.dong));
      if (!d) throw new Error(`Không có dòng ${t.dong} (${t.loai}) trong raw.`);
      if (!(t.cot in d.v)) throw new Error(`Raw không có cột "${t.cot}".`);
      const cu = d.v[t.cot];
      return { lan_chay_id: lanId, loai: t.loai, dong: Number(t.dong), cot: t.cot, gia_tri_cu: cu === null || cu === undefined ? null : String(cu instanceof Date ? cu.toISOString().slice(0, 10) : cu),
        gia_tri_moi: String(t.gia_tri_moi ?? ''), ly_do: lyDo.trim(), nguoi: n.id, nguoi_email: n.email };
    });
    const { error } = await sb.from('tt_sua_tay').insert(themOrg(rows, await toChucHienTai()));
    if (error) throw new Error(/tt_sua_tay/.test(error.message) ? 'Cần chạy supabase/migrations/42_tuan_thu_agent_hanh_dong.sql.' : error.message);
    await sb.from('tt_lan_chay').update({ vong: lc.vong + 1, buoc: 'cho_ke_toan' }).eq('org_id', await toChucHienTai()).eq('id', lanId);
    await xuLyLanChay(lanId);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_tay', entity: 'tt_lan_chay', entityId: lanId, after: { thayDoi, lyDo } });
    revalidatePath(`/tuan-thu/chay/${lanId}`); revalidatePath('/tuan-thu');
    return { ok: true, thongBao: `Đã sửa ${rows.length} ô và xử lý lại bảng kê (vòng ${lc.vong + 1}).` };
  });
}

// ---------------------------------------------------------------------
// Thêm hợp đồng / khách mới
// ---------------------------------------------------------------------
export async function taoHopDong(fd: FormData): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    const ma = String(fd.get('ma_khach') ?? '').trim();
    const ten = String(fd.get('ten_khach') ?? '').trim();
    const so = String(fd.get('so_hop_dong') ?? '').trim();
    const hieuLuc = String(fd.get('hieu_luc_tu') ?? '');
    if (!ma || !ten || !so) throw new Error('Nhập mã khách, tên khách và số hợp đồng.');
    if (!/^\d{4}-\d{2}$/.test(hieuLuc)) throw new Error('Chọn tháng bắt đầu áp dụng.');
    const daTai = tepDaTai(fd, 'tep_json', await toChucHienTai());
    const files = (fd.getAll('tep') as File[]).filter((f) => f && f.size);
    if (!files.length && !daTai.length) throw new Error('Chọn file PDF hợp đồng (và phụ lục).');
    if (files.some((f) => !/\.pdf$/i.test(f.name))) throw new Error('Chỉ nhận file PDF.');
    const { data: hd, error } = await sb.from('tt_hop_dong').insert(themOrg({
      ma_khach: ma, ten_khach: ten, so_hop_dong: so, ngay_ky: String(fd.get('ngay_ky') ?? '') || null,
      ten_cong_ty_raw: String(fd.get('ten_cong_ty_raw') ?? '').trim() || ten, group_id: String(fd.get('group_id') ?? '') || null,
      cc_them: String(fd.get('cc_them') ?? '').trim() || null, hieu_luc_tu: hieuLuc, trang_thai: 'dang_doc', tao_boi: n.id,
    }, await toChucHienTai())).select('id').single();
    if (error || !hd) throw new Error(/duplicate|unique/i.test(error?.message ?? '') ? 'Khách này đã có hợp đồng cùng số.' : /column/.test(error?.message ?? '') ? 'Cần chạy supabase/migrations/43_tuan_thu_them_hop_dong.sql.' : error?.message ?? 'Không tạo được hợp đồng.');
    const teps: { path: string; ten: string }[] = [...daTai];
    for (const f of files) {
      const p = `tuan-thu/${ma.replace(/[^A-Za-z0-9_-]/g, '_')}/hop-dong/${hd.id}/${Date.now().toString(36)}_${tenAnToan(f.name)}`;
      await luuTep(p, Buffer.from(await f.arrayBuffer()), 'application/pdf');
      teps.push({ path: p, ten: f.name });
    }
    await sb.from('tt_hop_dong').update({ tep_hop_dong: teps }).eq('org_id', await toChucHienTai()).eq('id', hd.id);
    // Danh mục phòng ban (tùy chọn): mỗi dòng "Tên phòng ban;mã cost center"
    const pb = String(fd.get('phong_ban') ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
      .map((x, i) => { const [t, m] = x.split(/[;\t]/); return { hop_dong_id: hd.id, ten: t.trim(), ma_cost_center: m?.trim() || null, thu_tu: i + 1 }; });
    if (pb.length) await sb.from('tt_phong_ban_khach').upsert(themOrg(pb, await toChucHienTai()));
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tao_hop_dong', entity: 'tt_hop_dong', entityId: hd.id, after: { ma, so } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, id: hd.id };
  });
}

export async function kichHoatHopDong(id: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    // Chính sách kích hoạt: khách riêng thắng mặc định; không có thì theo quyền cũ
    const { data: cskh } = await sb.from('tt_chinh_sach_kich_hoat').select('hop_dong_id, nguoi_loai, nguoi_gia_tri').eq('org_id', await toChucHienTai()).or(`hop_dong_id.eq.${id},hop_dong_id.is.null`);
    const rieng = ((cskh ?? []) as any[]).filter((c) => c.hop_dong_id === id);
    const mac = ((cskh ?? []) as any[]).filter((c) => c.hop_dong_id === null);
    const dsCs = rieng.length ? rieng : mac;
    if (dsCs.length && !n.laAdmin) {
      const duoc = dsCs.some((c) => (c.nguoi_loai === 'nguoi' && c.nguoi_gia_tri === n.id) || (c.nguoi_loai === 'phong' && c.nguoi_gia_tri === n.phong_ban));
      if (!duoc) throw new Error('Theo chính sách kích hoạt, bạn không được kích hoạt hợp đồng này.');
    } else if (!dsCs.length && !coQuyen(n, 'kich_hoat') && !coQuyenKichHoat(await docCauHinhQuyTrinh(), n.phong_ban ?? '')) throw new Error('Chỉ CEO hoặc người được cấp quyền kích hoạt hợp đồng.');
    const { data: hd } = await sb.from('tt_hop_dong').select('trang_thai').eq('org_id', await toChucHienTai()).eq('id', id).single();
    if (hd?.trang_thai !== 'cho_chot') throw new Error('Hợp đồng không ở trạng thái chờ chốt.');
    const { data: qt } = await sb.from('tt_quy_tac').select('phong_ban, chot').eq('org_id', await toChucHienTai()).eq('hop_dong_id', id);
    const chua = (qt ?? []).filter((q: any) => q.chot !== 'dong_y');
    if (!(qt ?? []).length) throw new Error('Chưa có quy tắc nào.');
    if (chua.length) throw new Error(`Còn ${chua.length} quy tắc chưa được head đồng ý (${[...new Set(chua.map((q: any) => TEN_PHONG_BAN[q.phong_ban as PhongBan]))].join(', ')}).`);
    await sb.from('tt_hop_dong').update({ trang_thai: 'hieu_luc' }).eq('org_id', await toChucHienTai()).eq('id', id);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.kich_hoat_hop_dong', entity: 'tt_hop_dong', entityId: id });
    revalidatePath('/tuan-thu/quy-tac', 'layout'); revalidatePath('/tuan-thu');
    return { ok: true, thongBao: 'Đã kích hoạt — chạy bảng kê được theo hợp đồng này.' };
  });
}

/** Sửa tham số máy khi hợp đồng còn là bản nháp (sau khi kích hoạt phải đi luồng sửa đổi 4/4). */
export async function suaThamSoNhap(id: string, json: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    const { data: hd } = await sb.from('tt_hop_dong').select('trang_thai').eq('org_id', await toChucHienTai()).eq('id', id).single();
    if (hd?.trang_thai === 'hieu_luc') throw new Error('Hợp đồng đã kích hoạt — đổi tham số qua luồng sửa đổi.');
    let ts: any; try { ts = JSON.parse(json); } catch { throw new Error('JSON không hợp lệ.'); }
    const { error } = await sb.from('tt_bo_quy_tac').update({ tham_so: ts }).eq('org_id', await toChucHienTai()).eq('hop_dong_id', id).eq('phien_ban', 1);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_tham_so_nhap', entity: 'tt_hop_dong', entityId: id });
    const soQt = await dongBoGiaTriQuyTac(id, await toChucHienTai(), 'tat_ca', ts);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã lưu tham số bản nháp.${soQt ? ` Cập nhật giá trị ${soQt} quy tắc theo tham số mới.` : ''}` };
  });
}

// ---------------------------------------------------------------------
// Tải file lớn thẳng từ trình duyệt lên Supabase Storage (qua link ký sẵn),
// tránh giới hạn 4,5MB mỗi request của Vercel (PDF hợp đồng scan thường 5–20MB).
// ---------------------------------------------------------------------
export async function xinLinkTaiLen(loai: 'hop_dong' | 'raw' | 'chat', maKhach: string, tenTep: string[]): Promise<{ ok: true; ds: { path: string; token: string; ten: string }[] } | { ok: false; loi: string }> {
  try {
    await batBuoc(loai === 'raw' ? 'ke_toan' : undefined);
    const ma = maKhach.trim() || 'KHAC';
    const lo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const ds = [];
    const toChuc = await toChucHienTai();
    for (const ten of tenTep.slice(0, 10)) {
      if (loai === 'hop_dong' && !/\.pdf$/i.test(ten)) throw new Error('Hợp đồng chỉ nhận file PDF.');
      if (loai === 'raw' && !/\.xlsx$/i.test(ten)) throw new Error('Raw chỉ nhận file .xlsx.');
      if (loai === 'chat' && !/\.(pdf|xlsx|xlsm|xls|csv|txt|md|docx|png|jpe?g|webp|gif)$/i.test(ten)) throw new Error(`Chưa hỗ trợ loại file ${ten}.`);
      const path = duongDanTepTo(toChuc, ma, loai === 'hop_dong' ? 'hop-dong' : loai === 'chat' ? 'chat' : 'raw-tam', lo, tenAnToan(ten));
      const { data, error } = await supabaseAdmin().storage.from(BUCKET_TT).createSignedUploadUrl(path);
      if (error || !data) throw new Error(`Không tạo được link tải lên: ${error?.message ?? ''}`);
      ds.push({ path: data.path, token: data.token, ten });
    }
    return { ok: true, ds };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Đọc danh sách file đã tải thẳng lên (JSON [{path, ten}]) từ FormData, chỉ nhận đường dẫn trong tuan-thu/. */
function tepDaTai(fd: FormData, khoa: string, toChuc: string): { path: string; ten: string }[] {
  try {
    const ds = JSON.parse(String(fd.get(khoa) ?? '[]')) as { path: string; ten: string }[];
    return ds.filter((t) => typeof t.path === 'string' && coQuyenTepCuaToChuc(t.path, toChuc));
  } catch { return []; }
}

/** Kế toán chọn bản gửi khách (lần chạy từ bảng kê đã format): file kế toán upload hay bản đã sửa theo quy tắc. */
export async function chonBanGui(lanId: string, ban: 'goc' | 'da_sua'): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const { data: lc } = await sb.from('tt_lan_chay').select('*').eq('org_id', await toChucHienTai()).eq('id', lanId).single();
    if (!lc || lc.che_do !== 'da_format') throw new Error('Lần chạy không phải loại bảng kê đã format.');
    if (lc.buoc !== 'cho_ke_toan') throw new Error('Chỉ chọn được khi lần chạy đang chờ kế toán.');
    if (ban === 'da_sua' && !lc.bk_sua_path) throw new Error('Không có bản đã sửa (file đã đúng quy tắc).');
    await sb.from('tt_lan_chay').update({ ban_gui: ban, bang_ke_path: ban === 'da_sua' ? lc.bk_sua_path : lc.bk_goc_path }).eq('org_id', await toChucHienTai()).eq('id', lanId);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.chon_ban_gui', entity: 'tt_lan_chay', entityId: lanId, after: { ban } });
    revalidatePath(`/tuan-thu/chay/${lanId}`);
    return { ok: true, thongBao: ban === 'da_sua' ? 'Sẽ gửi bản đã sửa theo quy tắc.' : 'Sẽ gửi bảng kê kế toán upload (giữ nguyên).' };
  });
}

async function ghiLichSuTep(lanId: string, vong: number, loai: 'raw' | 'bk_upload' | 'bk_app' | 'bk_sua', teps: { path: string; ten: string }[], email: string) {
  if (!teps.length) return;
  await supabaseAdmin().from('tt_tep_lan_chay').insert(themOrg(teps.map((t) => ({ lan_chay_id: lanId, vong, loai, path: t.path, ten: t.ten, nguoi_email: email })), await toChucHienTai()));
}

// ---------------------------------------------------------------------
// Mẫu bảng kê riêng của khách
// ---------------------------------------------------------------------
export async function hocMauBangKe(fd: FormData): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const ma = String(fd.get('ma_khach') ?? '').trim();
    const t = tepDaTai(fd, 'mau_json', await toChucHienTai())[0];
    if (!ma || !t) throw new Error('Chọn khách và file bảng kê mẫu (.xlsx).');
    const { data: f } = await sb.storage.from(BUCKET_TT).download(t.path);
    if (!f) throw new Error('Không tải được file mẫu.');
    let ct = await hocMau(Buffer.from(await f.arrayBuffer()));
    if (!ct.sheets.length) throw new Error(`Không nhận ra sheet nào trong file mẫu. ${ct.ghiChu.join(' ')}`);
    const g = await goiYGhepCot(ct, await toChucHienTai()); ct = g.ct;
    const { data: cu } = await sb.from('tt_mau_bang_ke').select('phien_ban').eq('org_id', await toChucHienTai()).eq('ma_khach', ma).order('phien_ban', { ascending: false }).limit(1);
    const svGhep = await (await import('@/lib/tuan-thu/agent-chung')).skillChungVersion('ghep_cot', await toChucHienTai());
    const { data: m, error } = await sb.from('tt_mau_bang_ke').insert(themOrg({ agent_chung_phien_ban: { ghep_cot: svGhep.phien_ban }, ma_khach: ma, phien_ban: ((cu ?? [])[0]?.phien_ban ?? 0) + 1, ten_tep: t.ten, path: t.path, cau_truc: ct, tao_boi: n.id }, await toChucHienTai())).select('id').single();
    if (error || !m) throw new Error(/tt_mau_bang_ke/.test(error?.message ?? '') ? 'Cần chạy supabase/migrations/46_tuan_thu_mau_bang_ke.sql.' : error?.message ?? 'Không lưu được mẫu.');
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.hoc_mau', entity: 'tt_mau_bang_ke', entityId: m.id, after: { ma, sheets: ct.sheets.map((x) => x.ten) } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    const chuaGhep = ct.sheets.reduce((a, x) => a + (x.loai === 'tong_hop' ? 0 : x.cot.filter((c) => !c.nguon).length), 0);
    return { ok: true, id: m.id, thongBao: `Đã học mẫu: ${ct.sheets.length} sheet${g.daGoiY ? `, agent ghép thêm ${g.daGoiY} cột` : ''}${chuaGhep ? `, còn ${chuaGhep} cột để trống — xem và sửa ghép cột trước khi duyệt` : ''}.` };
  });
}

export async function suaGhepCotMau(id: string, sheet: string, so: number, nguon: string): Promise<KQ> {
  return lam(async () => {
    await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const { data: m } = await sb.from('tt_mau_bang_ke').select('cau_truc, trang_thai').eq('org_id', await toChucHienTai()).eq('id', id).single();
    if (!m) throw new Error('Không tìm thấy mẫu.');
    if (m.trang_thai !== 'cho_duyet') throw new Error('Mẫu đã duyệt — muốn đổi thì học lại mẫu mới.');
    const ct = m.cau_truc as CauTrucMau; const c = ct.sheets.find((x) => x.ten === sheet)?.cot.find((x) => x.so === so);
    if (!c) throw new Error('Không tìm thấy cột.');
    c.nguon = nguon;
    await sb.from('tt_mau_bang_ke').update({ cau_truc: ct }).eq('org_id', await toChucHienTai()).eq('id', id);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true };
  });
}

export async function duyetMauBangKe(id: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const { data: m } = await sb.from('tt_mau_bang_ke').select('ma_khach, phien_ban, trang_thai').eq('org_id', await toChucHienTai()).eq('id', id).single();
    if (!m) throw new Error('Không tìm thấy mẫu.');
    if (m.trang_thai !== 'cho_duyet') throw new Error('Mẫu không ở trạng thái chờ duyệt.');
    await sb.from('tt_mau_bang_ke').update({ trang_thai: 'thay_the' }).eq('org_id', await toChucHienTai()).eq('ma_khach', m.ma_khach).eq('trang_thai', 'hieu_luc');
    await sb.from('tt_mau_bang_ke').update({ trang_thai: 'hieu_luc', duyet_boi: n.id, duyet_luc: new Date().toISOString() }).eq('org_id', await toChucHienTai()).eq('id', id);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.duyet_mau', entity: 'tt_mau_bang_ke', entityId: id });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Mẫu v${m.phien_ban} của ${m.ma_khach} có hiệu lực — lần chạy từ raw tiếp theo dựng đúng mẫu này.` };
  });
}

/** Head đồng ý một lần toàn bộ quy tắc còn chờ chốt của phòng mình trong một hợp đồng. */
export async function chotTatCaQuyTac(hopDongId: string, pb: PhongBan, yKien: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc(pb);
    const sb = supabaseAdmin();
    const { data, error } = await sb.from('tt_quy_tac').update({ chot: 'dong_y', chot_y_kien: yKien.trim() || null, chot_boi: n.id, chot_luc: new Date().toISOString() }).eq('org_id', await toChucHienTai())
      .eq('hop_dong_id', hopDongId).eq('phong_ban', pb).neq('chot', 'dong_y').select('ma');
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.chot_tat_ca', entity: 'tt_hop_dong', entityId: hopDongId, after: { pb, so: data?.length ?? 0 } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã đồng ý ${data?.length ?? 0} quy tắc của ${TEN_PHONG_BAN[pb]}.` };
  });
}

/** Xoá lần chạy bảng kê (kế toán hoặc Admin). Không xoá bảng kê đã gửi khách, để giữ đối chiếu. File trên storage giữ lại. */
export async function xoaLanChay(lanId: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc('ke_toan');
    const sb = supabaseAdmin();
    const { data: lc } = await sb.from('tt_lan_chay').select('id, buoc, thang').eq('org_id', await toChucHienTai()).eq('id', lanId).single();
    if (!lc) throw new Error('Không tìm thấy lần chạy.');
    if (lc.buoc === 'da_gui') throw new Error('Bảng kê đã gửi khách, không xoá được để giữ đối chiếu.');
    const { error } = await sb.from('tt_lan_chay').delete().eq('org_id', await toChucHienTai()).eq('id', lanId);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_lan_chay', entity: 'tt_lan_chay', entityId: lanId, after: { thang: lc.thang } });
    revalidatePath('/tuan-thu');
    return { ok: true, thongBao: 'Đã xoá lần chạy.' };
  });
}

/** Xoá hợp đồng cùng bộ quy tắc, sửa đổi và lần chạy (chỉ Admin). Từ chối nếu đã có bảng kê gửi khách. */
export async function xoaHopDong(hopDongId: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n?.laAdmin) throw new Error('Chỉ Admin được xoá hợp đồng.');
    const sb = supabaseAdmin();
    const { data: hd } = await sb.from('tt_hop_dong').select('id, ma_khach, so_hop_dong').eq('org_id', await toChucHienTai()).eq('id', hopDongId).single();
    if (!hd) throw new Error('Không tìm thấy hợp đồng.');
    const { count } = await sb.from('tt_lan_chay').select('id', { count: 'exact', head: true }).eq('org_id', await toChucHienTai()).eq('hop_dong_id', hopDongId).eq('buoc', 'da_gui');
    if (count) throw new Error(`Hợp đồng đã có ${count} bảng kê gửi khách, không xoá được để giữ đối chiếu.`);
    const { error } = await sb.from('tt_hop_dong').delete().eq('org_id', await toChucHienTai()).eq('id', hopDongId);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_hop_dong', entity: 'tt_hop_dong', entityId: hopDongId, after: { ma_khach: hd.ma_khach, so_hop_dong: hd.so_hop_dong } });
    revalidatePath('/tuan-thu');
    revalidatePath('/tuan-thu/quy-tac');
    return { ok: true, thongBao: `Đã xoá hợp đồng ${hd.so_hop_dong}.` };
  });
}

/** Liên kết hợp đồng với corporate_id trên admin (dùng để lọc statement của đúng khách). Admin hoặc quản trị. */
export async function capNhatCorporateId(hopDongId: string, corporateId: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    if (!n.laAdmin && !coQuyen(n, 'quan_tri')) throw new Error('Chỉ admin liên kết corporate_id.');
    const v = corporateId.trim();
    if (v && !/^[A-Za-z0-9_-]{8,64}$/.test(v)) throw new Error('corporate_id không đúng định dạng (chữ, số, gạch ngang hoặc gạch dưới).');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { error } = await sb.from('tt_hop_dong').update({ corporate_id: v || null }).eq('org_id', org).eq('id', hopDongId);
    if (error) throw new Error(error.message.includes('unique') ? 'corporate_id này đã liên kết với hợp đồng khác.' : error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.lien_ket_corporate_id', entity: 'tt_hop_dong', entityId: hopDongId, after: { corporate_id: v || null } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: v ? 'Đã liên kết corporate_id.' : 'Đã bỏ liên kết.' };
  });
}

/**
 * Tạo hợp đồng từ admin: lấy công ty và hợp đồng theo corporate_id, lưu PDF hợp đồng, rồi cho agent đọc.
 * Hợp đồng vào trạng thái chờ chốt quy tắc như khi tải file thủ công.
 */
export async function taoHopDongTuAdmin(corporateId: string, maKhach: string): Promise<KQ & { id?: string }> {
  return lam(async () => {
    const n = await batBuoc();
    if (!n.laAdmin && !coQuyen(n, 'quan_tri')) throw new Error('Chỉ admin hoặc người được cấp quyền quản trị mới lấy hợp đồng từ admin.');
    const ma = maKhach.trim();
    if (!ma) throw new Error('Nhập mã khách.');
    if (ma.length > 60) throw new Error('Mã khách tối đa 60 ký tự.');
    const { layHopDongAdmin } = await import('@/lib/tuan-thu/corporate-api');
    const { taoHopDongTuAdminCore } = await import('@/lib/tuan-thu/khach-tu-admin');
    const c = await layHopDongAdmin(corporateId.trim());
    if (!c.so_hop_dong) throw new Error('Công ty chưa có hợp đồng trên admin.');
    if (!c.tep.length) throw new Error('Hợp đồng trên admin chưa có file PDF. Tải file thủ công trên trang này.');
    const org = await toChucHienTai();
    // Tải PDF trước rồi mới tạo hợp đồng; lưu file lỗi thì tự xoá hợp đồng vừa tạo; sau đó agent đọc
    const id = await taoHopDongTuAdminCore(org, c.corporate_id, ma, n.id, c, true);
    const hd = { id };
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tao_hop_dong_tu_admin', entity: 'tt_hop_dong', entityId: hd.id, after: { ma, corporate_id: c.corporate_id } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, id: hd.id, thongBao: 'Đã lấy hợp đồng từ admin và agent đã đọc xong.' };
  });
}


/** Ngưng ký hợp đồng (khách không còn ký): chuyển sang "het_hieu_luc", không xoá dữ liệu. Chỉ admin. Ghi lý do vào audit. */
export async function ngungKyHopDong(hopDongId: string, lyDo: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n?.laAdmin) throw new Error('Chỉ admin được ngưng ký hợp đồng.');
    if (!lyDo.trim()) throw new Error('Ghi lý do ngưng ký.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: hd } = await sb.from('tt_hop_dong').select('trang_thai, ma_khach').eq('org_id', org).eq('id', hopDongId).single();
    if (!hd) throw new Error('Không tìm thấy hợp đồng.');
    if (hd.trang_thai === 'het_hieu_luc') throw new Error('Hợp đồng đã ngưng ký.');
    const { error } = await sb.from('tt_hop_dong').update({ trang_thai: 'het_hieu_luc' }).eq('org_id', org).eq('id', hopDongId);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.ngung_ky_hop_dong', entity: 'tt_hop_dong', entityId: hopDongId, before: { trang_thai: hd.trang_thai }, after: { trang_thai: 'het_hieu_luc', ly_do: lyDo.trim() } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã ngưng ký hợp đồng ${hd.ma_khach}. Đồng bộ sẽ không lấy dữ liệu mới cho khách này.` };
  });
}

/** Thêm / xoá pháp nhân của khách (thông tin quản lý). Không ảnh hưởng quy tắc hay bảng kê. */
export async function themPhapNhan(hopDongId: string, ten: string, mst: string, diaChi: string, ghiChu: string): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    if (!ten.trim()) throw new Error('Nhập tên pháp nhân.');
    if (mst.trim() && !/^\d{10}(-\d{3})?$/.test(mst.trim())) throw new Error('MST không đúng định dạng (10 số, có thể kèm -xxx).');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { error } = await sb.from('tt_phap_nhan').insert({ org_id: org, hop_dong_id: hopDongId, ten: ten.trim(), mst: mst.trim() || null, dia_chi: diaChi.trim() || null, ghi_chu: ghiChu.trim() || null });
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.them_phap_nhan', entity: 'tt_hop_dong', entityId: hopDongId, after: { ten: ten.trim(), mst: mst.trim() || null } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: 'Đã thêm pháp nhân.' };
  });
}

export async function xoaPhapNhan(id: number): Promise<KQ> {
  return lam(async () => {
    const n = await batBuoc();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { error } = await sb.from('tt_phap_nhan').delete().eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_phap_nhan', entity: 'tt_phap_nhan', entityId: String(id) });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: 'Đã xoá pháp nhân.' };
  });
}

/** Đổi mã khách (chỉ admin). Mã cũ được giữ trong lịch sử. Mã mới không được trùng mã khách khác trong tổ chức. */
export async function doiMaKhach(hopDongId: string, maMoi: string): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n || (!n.laAdmin && !coQuyen(n, 'quan_tri'))) throw new Error('Chỉ admin đổi mã khách.');
    const ma = maMoi.trim();
    if (!ma) throw new Error('Nhập mã khách.');
    if (ma.length > 60) throw new Error('Mã khách tối đa 60 ký tự.');
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: hd } = await sb.from('tt_hop_dong').select('ma_khach, ma_khach_cu').eq('org_id', org).eq('id', hopDongId).single();
    if (!hd) throw new Error('Không tìm thấy hợp đồng.');
    if (hd.ma_khach === ma) return { ok: true, thongBao: 'Mã khách không đổi.' };
    const { data: trung } = await sb.from('tt_hop_dong').select('id').eq('org_id', org).eq('ma_khach', ma).limit(1);
    if (trung?.length) throw new Error(`Mã ${ma} đã được khách khác dùng.`);
    const lichSu = Array.from(new Set([...(hd.ma_khach_cu ?? []), hd.ma_khach]));
    const { error } = await sb.from('tt_hop_dong').update({ ma_khach: ma, ma_khach_cu: lichSu }).eq('org_id', org).eq('id', hopDongId);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.doi_ma_khach', entity: 'tt_hop_dong', entityId: hopDongId, before: { ma_khach: hd.ma_khach }, after: { ma_khach: ma } });
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: `Đã đổi mã khách từ ${hd.ma_khach} sang ${ma}.` };
  });
}

/** Các trường thông tin liên hệ và SLA của nhóm khách được sửa hàng loạt. Chỉ các trường này. */
const TRUONG_HANG_LOAT = ['pm', 'email_l1', 'email_l2', 'email_l3', 'email_ke_toan', 'email_pm', 'email_high_level', 'email_cc', 'ngay_gui_bang_ke_thuc_te', 'sla_chap_nhan_thuc_te', 'sla_phan_hoi_dieu_chinh', 'sla_ky_bien_ban', 'sla_hstt', 'payment_term', 'ho_so_thanh_toan'] as const;

/** Lưu hàng loạt thông tin liên hệ và SLA của nhóm khách. Chỉ admin hoặc kế toán. */
export async function luuThongTinHangLoat(thayDoi: { group_id: string; truong: Record<string, string> }[]): Promise<KQ> {
  return lam(async () => {
    const n = await nguoiTT();
    if (!n || !(n.laAdmin || n.phong_ban === 'ke_toan' || coQuyen(n, 'quan_tri'))) throw new Error('Chỉ admin hoặc phòng Kế toán sửa thông tin hàng loạt.');
    if (!Array.isArray(thayDoi) || thayDoi.length === 0) throw new Error('Không có thay đổi nào.');
    if (thayDoi.length > 200) throw new Error('Mỗi lần lưu tối đa 200 khách.');
    const sb = supabaseAdmin();
    let dem = 0;
    for (const t of thayDoi) {
      const cap: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(t.truong ?? {})) {
        if (!(TRUONG_HANG_LOAT as readonly string[]).includes(k)) continue;
        cap[k] = String(v ?? '').trim() || null;
      }
      if (!Object.keys(cap).length) continue;
      const { error } = await sb.from('billing_groups').update({ ...cap, updated_at: new Date().toISOString() }).eq('id', t.group_id);
      if (error) throw new Error(error.message);
      dem++;
    }
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_thong_tin_hang_loat', entity: 'billing_groups', entityId: 'hang-loat', after: { so_khach: dem } });
    revalidatePath('/tuan-thu/thong-tin-hang-loat');
    return { ok: true, thongBao: `Đã lưu ${dem} khách.` };
  });
}

/** Bản nháp: viết lại Giá trị của quy tắc (một quy tắc hoặc mọi quy tắc của phòng) theo tham số máy hiện tại. */
export async function capNhatGiaTriTheoThamSo(hopDongId: string, quyTacId: string | null): Promise<KQ> {
  return lam(async () => {
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    if (quyTacId) {
      const { data: qt } = await sb.from('tt_quy_tac').select('phong_ban').eq('org_id', org).eq('id', quyTacId).eq('hop_dong_id', hopDongId).single();
      if (!qt) throw new Error('Không tìm thấy quy tắc.');
      await batBuoc(qt.phong_ban as PhongBan);
    } else {
      const n = await batBuoc();
      if (!n.laAdmin) throw new Error('Chỉ admin cập nhật cả hợp đồng một lần.');
    }
    const bn = await banNhapThamSo(sb, hopDongId);
    const soQt = await dongBoGiaTriQuyTac(hopDongId, org, 'tat_ca', bn.tham_so ?? {}, quyTacId ?? undefined);
    revalidatePath('/tuan-thu/quy-tac', 'layout');
    return { ok: true, thongBao: soQt ? `Đã cập nhật giá trị ${soQt} quy tắc theo tham số máy.` : 'Giá trị đã khớp tham số máy.' };
  });
}
