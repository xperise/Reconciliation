'use server';

import { SO_CAP_TOI_DA, nemLoiGhi } from '@/lib/tuan-thu/so-cap';
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nguoiTT, coQuyen } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { writeAudit } from '@/lib/audit';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };
export type CapDuyet = { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; che_do: 'can_duyet' | 'nhan_thong_tin' };
export type ChinhSachNhap = { ten: string; hop_dong_id: string | null; nguoi_loai: 'phong' | 'nguoi'; nguoi_gia_tri: string; phong_quy_tac: string; hanh_dong: string[]; so_cap: number; cap: CapDuyet[] };

async function admin() {
  const n = await nguoiTT();
  if (!n || !(n.laAdmin || coQuyen(n, 'quan_tri'))) throw new Error('Chỉ admin cấu hình chính sách.');
  return n;
}

function kiem(nhap: ChinhSachNhap) {
  if (!nhap.ten.trim()) throw new Error('Đặt tên cho chính sách.');
  if (!nhap.nguoi_gia_tri) throw new Error('Chọn người được sửa.');
  if (!nhap.phong_quy_tac) throw new Error('Chọn quy tắc của phòng nào.');
  // "them" chưa có luồng áp dụng → không lưu nữa (chính sách cũ có "them" được bỏ khi sửa)
  const hd = (nhap.hanh_dong ?? []).filter((h) => ['sua', 'xoa'].includes(h));
  if (!hd.length) throw new Error('Chọn ít nhất một hành động (sửa, xoá).');
  if (!(nhap.so_cap >= 0 && nhap.so_cap <= SO_CAP_TOI_DA)) throw new Error(`Số cấp duyệt từ 0 đến ${SO_CAP_TOI_DA}.`);
  const cap = (nhap.cap ?? []).slice(0, nhap.so_cap);
  if (nhap.so_cap > 0 && cap.length !== nhap.so_cap) throw new Error('Mỗi cấp cần chọn người duyệt.');
  for (const c of cap) if (!c.gia_tri) throw new Error(`Cấp ${c.so}: chọn người duyệt.`);
  return { ...nhap, hanh_dong: hd, cap };
}

/** Cảnh báo cho một chính sách sắp lưu (tự duyệt, cấp không còn ai, trùng phạm vi với kết quả khác). Không chặn lưu. */
async function canhBao(org: string, id: string | null, k: ChinhSachNhap): Promise<string[]> {
  const { canhBaoChinhSach } = await import('@/lib/tuan-thu/chinh-sach-quy-tac');
  const { thanhVienHoatDongTheoPhong } = await import('@/lib/tuan-thu/nguoi-ngung');
  const sb = supabaseAdmin();
  const [{ data: ds }, { data: roles }, { data: pf }, tv] = await Promise.all([
    sb.from('tt_chinh_sach_quy_tac').select('*').eq('org_id', org),
    sb.from('tt_role').select('key, ten').eq('org_id', org),
    sb.from('tt_thanh_vien').select('user_id, profiles(email, full_name)').eq('org_id', org),
    thanhVienHoatDongTheoPhong(org),
  ]);
  const cu = ((ds ?? []) as any[]).find((x) => x.id === id);
  const tenPhong = (key: string) => ((roles ?? []) as any[]).find((r) => r.key === key)?.ten ?? key;
  const tenNguoi = (u: string) => { const t = ((pf ?? []) as any[]).find((x) => x.user_id === u); return t?.profiles?.full_name || t?.profiles?.email || 'người dùng'; };
  return canhBaoChinhSach({ id: id ?? '__moi__', ...k, hanh_dong: k.hanh_dong as any, created_at: cu?.created_at ?? new Date().toISOString() } as any, (ds ?? []) as any[], tv, { phong: tenPhong, nguoi: tenNguoi });
}

/** Kiểm tra trước khi lưu: trả các cảnh báo để người dùng xem (không chặn). */
export async function kiemTraChinhSachQuyTac(id: string | null, nhap: ChinhSachNhap): Promise<{ ok: true; canhBao: string[] } | { ok: false; loi: string }> {
  try {
    await admin();
    return { ok: true, canhBao: await canhBao(await toChucHienTai(), id, kiem(nhap)) };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Tạo chính sách sửa quy tắc. */
export async function taoChinhSachQuyTac(nhap: ChinhSachNhap): Promise<KQ> {
  try {
    const n = await admin();
    const k = kiem(nhap);
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_chinh_sach_quy_tac').insert({ org_id: org, ten: k.ten.trim(), hop_dong_id: k.hop_dong_id || null, nguoi_loai: k.nguoi_loai, nguoi_gia_tri: k.nguoi_gia_tri, phong_quy_tac: k.phong_quy_tac, hanh_dong: k.hanh_dong, so_cap: k.so_cap, cap: k.cap, nguoi_tao: n.email });
    nemLoiGhi(error);
    const cb = await canhBao(org, null, k).catch(() => []);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tao_chinh_sach_quy_tac', entity: 'tt_chinh_sach_quy_tac', entityId: k.ten, after: { hanh_dong: k.hanh_dong, so_cap: k.so_cap, canh_bao: cb } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: cb.length ? `Đã tạo chính sách. Lưu ý: ${cb.join(' ')}` : 'Đã tạo chính sách.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Sửa chính sách. Việc đang chờ duyệt giữ chính sách cũ (chính sách không đổi việc đang chờ). */
export async function suaChinhSachQuyTac(id: string, nhap: ChinhSachNhap): Promise<KQ> {
  try {
    const n = await admin();
    const k = kiem(nhap);
    const org = await toChucHienTai();
    const cb = await canhBao(org, id, k).catch(() => []);
    const { error } = await supabaseAdmin().from('tt_chinh_sach_quy_tac').update({ ten: k.ten.trim(), hop_dong_id: k.hop_dong_id || null, nguoi_loai: k.nguoi_loai, nguoi_gia_tri: k.nguoi_gia_tri, phong_quy_tac: k.phong_quy_tac, hanh_dong: k.hanh_dong, so_cap: k.so_cap, cap: k.cap, updated_at: new Date().toISOString() }).eq('org_id', org).eq('id', id);
    nemLoiGhi(error);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_chinh_sach_quy_tac', entity: 'tt_chinh_sach_quy_tac', entityId: id, after: { hanh_dong: k.hanh_dong, so_cap: k.so_cap, canh_bao: cb } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: cb.length ? `Đã lưu chính sách. Lưu ý: ${cb.join(' ')}` : 'Đã lưu chính sách.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

export async function xoaChinhSachQuyTac(id: string): Promise<KQ> {
  try {
    const n = await admin();
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_chinh_sach_quy_tac').delete().eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_chinh_sach_quy_tac', entity: 'tt_chinh_sach_quy_tac', entityId: id });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã xoá chính sách.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Thêm người hoặc phòng được kích hoạt hợp đồng (mặc định, hoặc riêng một khách). */
export async function themChinhSachKichHoat(hopDongId: string | null, nguoiLoai: 'phong' | 'nguoi', giaTri: string): Promise<KQ> {
  try {
    const n = await admin();
    if (!giaTri) throw new Error('Chọn phòng hoặc người.');
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_chinh_sach_kich_hoat').insert({ org_id: org, hop_dong_id: hopDongId || null, nguoi_loai: nguoiLoai, nguoi_gia_tri: giaTri });
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.them_chinh_sach_kich_hoat', entity: 'tt_chinh_sach_kich_hoat', entityId: hopDongId ?? 'mac-dinh', after: { nguoiLoai, giaTri } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã thêm.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

export async function xoaChinhSachKichHoat(id: string): Promise<KQ> {
  try {
    const n = await admin();
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_chinh_sach_kich_hoat').delete().eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_chinh_sach_kich_hoat', entity: 'tt_chinh_sach_kich_hoat', entityId: id });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã xoá.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Lưu chuỗi cấp duyệt của một loại thay đổi tham số. Mảng rỗng = đường cũ theo phòng. */
export async function luuChuoiLoaiThamSo(loai: string, cap: { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean }[]): Promise<KQ> {
  try {
    const n = await admin();
    if (cap.length > SO_CAP_TOI_DA) throw new Error(`Tối đa ${SO_CAP_TOI_DA} cấp.`);
    if (cap.some((c) => !c.gia_tri)) throw new Error('Mỗi cấp cần chọn phòng hoặc người.');
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_quorum_loai').update({ cap }).eq('org_id', org).eq('loai', loai);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_chuoi_doi_tham_so', entity: 'tt_quorum_loai', entityId: loai, after: { so_cap: cap.length } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã lưu.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/**
 * Chuỗi duyệt đổi tham số riêng cho một khách và một loại thay đổi (SQL 86). Thắng cấu hình mặc định của loại.
 * Đề xuất đang chờ giữ chuỗi đã ghim lúc tạo, chỉ đề xuất mới dùng cấu hình này.
 */
export async function luuChuoiThamSoKhach(hopDongId: string, loai: string, canDuyet: boolean, cap: { so: number; loai: 'phong' | 'nguoi'; gia_tri: string; cach: 'any' | 'majority' | 'all'; can: boolean }[]): Promise<KQ> {
  try {
    const n = await admin();
    if (!hopDongId) throw new Error('Chọn khách.');
    if (!loai) throw new Error('Chọn loại thay đổi.');
    if (cap.length > SO_CAP_TOI_DA) throw new Error(`Tối đa ${SO_CAP_TOI_DA} cấp.`);
    if (cap.some((c) => !c.gia_tri)) throw new Error('Mỗi cấp cần chọn phòng hoặc người.');
    const org = await toChucHienTai();
    const sb = supabaseAdmin();
    const { data: hd } = await sb.from('tt_hop_dong').select('id').eq('org_id', org).eq('id', hopDongId).maybeSingle();
    if (!hd) throw new Error('Không tìm thấy khách trong tổ chức.');
    const sap = (canDuyet ? cap : []).sort((a, b) => a.so - b.so).map((c, i) => ({ ...c, so: i + 1 }));
    const { error } = await sb.from('tt_quorum_loai_khach').upsert({ org_id: org, hop_dong_id: hopDongId, loai, can_duyet: canDuyet, cap: sap, nguoi_luu: n.email, updated_at: new Date().toISOString() }, { onConflict: 'org_id,hop_dong_id,loai' });
    if (error) throw new Error(/tt_quorum_loai_khach/.test(error.message) ? 'Cần chạy SQL 86 (86_tuan_thu_doi_tham_so_theo_khach.sql) trước.' : error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.luu_chuoi_doi_tham_so_khach', entity: 'tt_quorum_loai_khach', entityId: `${hopDongId}:${loai}`, after: { can_duyet: canDuyet, cap: sap } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã lưu chuỗi riêng của khách.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

export async function xoaChuoiThamSoKhach(hopDongId: string, loai: string): Promise<KQ> {
  try {
    const n = await admin();
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_quorum_loai_khach').delete().eq('org_id', org).eq('hop_dong_id', hopDongId).eq('loai', loai);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_chuoi_doi_tham_so_khach', entity: 'tt_quorum_loai_khach', entityId: `${hopDongId}:${loai}` });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã bỏ chuỗi riêng; khách quay về mặc định.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

export type KetQuaThu = {
  quyTac: { ma: string; phong: string; khach: string; hdHieuLuc: boolean };
  nguoi: { ten: string; phong: string | null; laAdmin: boolean };
  hanhDong: { hanh: 'them' | 'sua' | 'xoa'; ketLuan: string; apDung: string | null; khac: string[]; cap: { so: number; ten: string; nguoi: string[]; ghiChu: string }[] }[];
};

/** Quy tắc của một khách (để chọn quy tắc mẫu khi thử nghiệm chính sách). */
export async function dsQuyTacThu(hopDongId: string): Promise<{ id: string; ma: string; phong_ban: string; noi_dung: string }[]> {
  await admin();
  const { data } = await supabaseAdmin().from('tt_quy_tac').select('id, ma, phong_ban, noi_dung').eq('org_id', await toChucHienTai()).eq('hop_dong_id', hopDongId).order('ma');
  return ((data ?? []) as any[]).map((q) => ({ ...q, noi_dung: String(q.noi_dung ?? '').slice(0, 80) }));
}

/**
 * Thử nghiệm chính sách sửa quy tắc (không ghi gì): với quy tắc mẫu và người mẫu, cho biết từng hành động
 * có được làm không, chính sách nào thắng (và các chính sách khớp bị lấn), đi qua những cấp nào, ai duyệt mỗi cấp.
 * Đúng luật ở `suaQuyTac` / `xoaQuyTac`: admin làm thẳng; hợp đồng chưa hiệu lực thì phòng sở hữu sửa nháp;
 * có chính sách khớp thì theo chính sách; không có thì phòng sở hữu tự làm, người khác không được.
 */
export async function thuChinhSachQuyTac(quyTacId: string, nguoiId: string): Promise<{ ok: true; kq: KetQuaThu } | { ok: false; loi: string }> {
  try {
    await admin();
    const org = await toChucHienTai();
    const sb = supabaseAdmin();
    const { chinhSachKhop } = await import('@/lib/tuan-thu/chinh-sach-quy-tac');
    const { nguoiCuaCap, nguoiNgung } = await import('@/lib/tuan-thu/nguoi-ngung');
    const { data: qt } = await sb.from('tt_quy_tac').select('id, ma, phong_ban, hop_dong_id, tt_hop_dong(ma_khach, trang_thai)').eq('org_id', org).eq('id', quyTacId).maybeSingle();
    if (!qt) throw new Error('Không tìm thấy quy tắc.');
    const [{ data: tv }, { data: pf }, { data: q }, { data: ds }, { data: roles }] = await Promise.all([
      sb.from('tt_thanh_vien').select('*').eq('org_id', org).eq('user_id', nguoiId).maybeSingle(),
      sb.from('profiles').select('id, role').eq('id', nguoiId).maybeSingle(),
      sb.from('tt_quyen').select('quyen').eq('org_id', org).eq('user_id', nguoiId),
      sb.from('tt_chinh_sach_quy_tac').select('*').eq('org_id', org),
      sb.from('tt_role').select('key, ten').eq('org_id', org),
    ]);
    const tenPhong = (k: string | null) => (k ? ((roles ?? []) as any[]).find((r) => r.key === k)?.ten ?? k : 'chưa có phòng');
    const { data: tvAll } = await sb.from('tt_thanh_vien').select('user_id, profiles(email, full_name)').eq('org_id', org);
    const tenNguoi = (u: string) => { const t = ((tvAll ?? []) as any[]).find((x) => x.user_id === u); return t?.profiles?.full_name || t?.profiles?.email || 'người dùng'; };
    const phong: string | null = (tv as any)?.phong_ban ?? null;
    const laAdmin = (pf as any)?.role === 'admin' || ((q ?? []) as any[]).some((x) => x.quyen === 'quan_tri');  // giống nguoiTT().laAdmin
    const ngung = (await nguoiNgung(org)).has(nguoiId);
    const hd: any = (qt as any).tt_hop_dong;
    const hieuLuc = hd?.trang_thai === 'hieu_luc';
    const laChuPhong = phong === (qt as any).phong_ban;
    const out: KetQuaThu['hanhDong'] = [];
    for (const hanh of ['sua', 'xoa'] as const) {
      const khop = chinhSachKhop((ds ?? []) as any[], { id: nguoiId, phong }, { phongQuyTac: (qt as any).phong_ban, hopDongId: (qt as any).hop_dong_id, hanhDong: hanh }) as any[];
      const r: KetQuaThu['hanhDong'][number] = { hanh, ketLuan: '', apDung: null, khac: khop.slice(1).map((c) => `${c.ten} (bị lấn)`), cap: [] };
      if (ngung) r.ketLuan = 'Người này đã ngưng hoạt động: không vào được Tuân thủ.';
      else if (laAdmin) r.ketLuan = 'Admin (hoặc có quyền quản trị): làm trực tiếp, không qua chính sách.';
      else if (!hieuLuc) r.ketLuan = laChuPhong || laAdmin ? 'Hợp đồng chưa hiệu lực: phòng sở hữu sửa bản nháp trực tiếp, không qua chính sách.' : 'Hợp đồng chưa hiệu lực: chỉ phòng sở hữu quy tắc sửa bản nháp.';
      else if (khop[0]) {
        const c = khop[0];
        r.apDung = c.ten;
        if (!c.so_cap) r.ketLuan = `Được ${hanh === 'xoa' ? 'xoá' : 'sửa'} ngay, không cần duyệt (theo "${c.ten}").`;
        else {
          r.ketLuan = `Được đề xuất ${hanh === 'xoa' ? 'xoá' : 'sửa'}; đi qua ${c.so_cap} cấp rồi mới ${hanh === 'xoa' ? 'xoá' : 'áp dụng'} (theo "${c.ten}").${hanh === 'xoa' ? ' Hợp đồng còn lần chạy chưa gửi thì không xoá được.' : ''}`;
          for (const cap of ((c.cap ?? []) as any[]).slice(0, c.so_cap)) {
            const { ds: nd, veAdmin } = await nguoiCuaCap(org, cap);
            const con = nd.filter((u) => u !== nguoiId);
            const ghi = cap.che_do === 'nhan_thong_tin' ? 'Chỉ nhận thông tin, tự qua'
              : veAdmin ? 'Người duyệt đã ngưng / phòng không còn ai: về admin'
              : !con.length ? 'Chỉ có chính người sửa: không tự duyệt → admin duyệt thay'
              : `Đồng ý khi: ${cap.loai === 'nguoi' ? 'người này' : cap.cach === 'all' ? 'tất cả' : cap.cach === 'majority' ? 'đa số' : 'một người'}${con.length < nd.length ? ' (không tính người sửa)' : ''}`;
            r.cap.push({ so: cap.so, ten: cap.loai === 'nguoi' ? tenNguoi(cap.gia_tri) : `Phòng ${tenPhong(cap.gia_tri)}`, nguoi: con.map(tenNguoi), ghiChu: ghi });
          }
          if (r.cap.length > 1) r.cap.push({ so: 0, ten: 'Lưu ý', nguoi: [], ghiChu: 'Không ai duyệt hai cấp liên tiếp: người đã đồng ý cấp trước bị loại ở cấp sau.' });
        }
      } else r.ketLuan = laChuPhong ? 'Không có chính sách khớp: phòng sở hữu tự làm trực tiếp (quy định cũ).' : 'Không có chính sách khớp: không được làm (chỉ phòng sở hữu hoặc admin).';
      out.push(r);
    }
    return { ok: true, kq: { quyTac: { ma: (qt as any).ma, phong: tenPhong((qt as any).phong_ban), khach: hd?.ma_khach ?? '', hdHieuLuc: hieuLuc }, nguoi: { ten: tenNguoi(nguoiId), phong: tenPhong(phong), laAdmin }, hanhDong: out } };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

const CAN_SQL_101 = 'Cần chạy SQL 101 (101_tuan_thu_ai_dat_cau_hinh.sql) trên Supabase.';

/** Thêm phòng hoặc người được bấm "Đặt lên Beautiful" / "Đặt lên Admin" (mặc định, hoặc riêng một khách). */
export async function themChinhSachDatCauHinh(noi: 'beautiful' | 'admin' | 'ca_hai', hopDongId: string | null, nguoiLoai: 'phong' | 'nguoi', giaTri: string): Promise<KQ> {
  try {
    const n = await admin();
    if (!giaTri) throw new Error('Chọn phòng hoặc người.');
    const org = await toChucHienTai();
    const sb = supabaseAdmin();
    const cacNoi = noi === 'ca_hai' ? ['beautiful', 'admin'] : [noi];
    const { data: co, error: e1 } = await sb.from('tt_chinh_sach_dat_cau_hinh').select('noi, hop_dong_id').eq('org_id', org).eq('nguoi_loai', nguoiLoai).eq('nguoi_gia_tri', giaTri);
    if (e1) throw new Error(/does not exist|schema cache/i.test(e1.message) ? CAN_SQL_101 : e1.message);
    const moi = cacNoi.filter((x) => !((co ?? []) as any[]).some((c) => c.noi === x && (c.hop_dong_id ?? null) === (hopDongId || null)));
    if (!moi.length) return { ok: true, thongBao: 'Đã có sẵn.' };
    const { error } = await sb.from('tt_chinh_sach_dat_cau_hinh').insert(moi.map((x) => ({ org_id: org, noi: x, hop_dong_id: hopDongId || null, nguoi_loai: nguoiLoai, nguoi_gia_tri: giaTri })));
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.them_chinh_sach_dat_cau_hinh', entity: 'tt_chinh_sach_dat_cau_hinh', entityId: hopDongId ?? 'mac-dinh', after: { noi: moi, nguoiLoai, giaTri } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã thêm.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

export async function xoaChinhSachDatCauHinh(id: string): Promise<KQ> {
  try {
    const n = await admin();
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_chinh_sach_dat_cau_hinh').delete().eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_chinh_sach_dat_cau_hinh', entity: 'tt_chinh_sach_dat_cau_hinh', entityId: id });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã gỡ.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}
