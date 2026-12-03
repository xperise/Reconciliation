'use server';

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
  const hd = (nhap.hanh_dong ?? []).filter((h) => ['them', 'sua', 'xoa'].includes(h));
  if (!hd.length) throw new Error('Chọn ít nhất một hành động (thêm, sửa, xoá).');
  if (!(nhap.so_cap >= 0 && nhap.so_cap <= 3)) throw new Error('Số cấp duyệt từ 0 đến 3.');
  const cap = (nhap.cap ?? []).slice(0, nhap.so_cap);
  if (nhap.so_cap > 0 && cap.length !== nhap.so_cap) throw new Error('Mỗi cấp cần chọn người duyệt.');
  for (const c of cap) if (!c.gia_tri) throw new Error(`Cấp ${c.so}: chọn người duyệt.`);
  return { ...nhap, hanh_dong: hd, cap };
}

/** Tạo chính sách sửa quy tắc. */
export async function taoChinhSachQuyTac(nhap: ChinhSachNhap): Promise<KQ> {
  try {
    const n = await admin();
    const k = kiem(nhap);
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_chinh_sach_quy_tac').insert({ org_id: org, ten: k.ten.trim(), hop_dong_id: k.hop_dong_id || null, nguoi_loai: k.nguoi_loai, nguoi_gia_tri: k.nguoi_gia_tri, phong_quy_tac: k.phong_quy_tac, hanh_dong: k.hanh_dong, so_cap: k.so_cap, cap: k.cap, nguoi_tao: n.email });
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.tao_chinh_sach_quy_tac', entity: 'tt_chinh_sach_quy_tac', entityId: k.ten, after: { hanh_dong: k.hanh_dong, so_cap: k.so_cap } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã tạo chính sách.' };
  } catch (e) { return { ok: false, loi: e instanceof Error ? e.message : String(e) }; }
}

/** Sửa chính sách. Việc đang chờ duyệt giữ chính sách cũ (chính sách không đổi việc đang chờ). */
export async function suaChinhSachQuyTac(id: string, nhap: ChinhSachNhap): Promise<KQ> {
  try {
    const n = await admin();
    const k = kiem(nhap);
    const org = await toChucHienTai();
    const { error } = await supabaseAdmin().from('tt_chinh_sach_quy_tac').update({ ten: k.ten.trim(), hop_dong_id: k.hop_dong_id || null, nguoi_loai: k.nguoi_loai, nguoi_gia_tri: k.nguoi_gia_tri, phong_quy_tac: k.phong_quy_tac, hanh_dong: k.hanh_dong, so_cap: k.so_cap, cap: k.cap, updated_at: new Date().toISOString() }).eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.sua_chinh_sach_quy_tac', entity: 'tt_chinh_sach_quy_tac', entityId: id, after: { hanh_dong: k.hanh_dong, so_cap: k.so_cap } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: 'Đã lưu chính sách.' };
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
    if (cap.length > 3) throw new Error('Tối đa 3 cấp.');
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
    if (cap.length > 3) throw new Error('Tối đa 3 cấp.');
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
