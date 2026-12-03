import { supabaseAdmin } from '@/lib/supabase/admin';
import { apDanhSachBuoc, CAU_HINH_MAC_DINH, chuanHoaMa, kiemTraCauHinh, type QuyTrinhCauHinh } from './cau-hinh';
import { toChucHienTai } from './to-chuc-server';
import { nguoiNgung } from './nguoi-ngung';
import { boNguoiNgungKhoiBuoc } from './chuyen-viec';

/**
 * Đọc cấu hình quy trình từ bảng tt_role và tt_buoc_quy_trinh (SQL 47).
 * Dự phòng: bảng chưa có, rỗng, lỗi đọc, hoặc cấu hình không hợp lệ → dùng CAU_HINH_MAC_DINH
 * (đúng hành vi VCB hiện tại), không làm hỏng luồng bảng kê.
 */
export async function docCauHinhQuyTrinh(org?: string, hopDongId?: string | null): Promise<QuyTrinhCauHinh> {
  const c = await docCauHinhMacDinh(org);
  return boNguoiNgung(hopDongId ? await apChuoiKhach(c, org, hopDongId) : c, org);
}

/** Bước chỉ định đích danh người đã ngưng (SQL 92) → về cả phòng của bước; admin vẫn làm thay. */
async function boNguoiNgung(c: QuyTrinhCauHinh, org?: string): Promise<QuyTrinhCauHinh> {
  if (!c.buoc.some((b) => b.nguoi)) return c;
  const ngung = await nguoiNgung(org ?? (await toChucHienTai()));
  return ngung.size ? { ...c, buoc: boNguoiNgungKhoiBuoc(c.buoc, ngung) } : c;
}

/**
 * Cấu hình dùng cho một lần chạy: chuỗi đã ghim lúc tạo (SQL 90) nếu có và còn hợp lệ với các role hiện tại;
 * không thì chuỗi hiện hành của khách (riêng hoặc mặc định). Mọi chỗ thao tác trên lần chạy dùng hàm này.
 */
export async function docCauHinhLanChay(lc: { org_id?: string | null; hop_dong_id: string; chuoi_duyet?: unknown } | null | undefined): Promise<QuyTrinhCauHinh> {
  const org = lc?.org_id ?? undefined;
  if (lc && Array.isArray(lc.chuoi_duyet) && lc.chuoi_duyet.length) {
    const ghim = apDanhSachBuoc(await docCauHinhMacDinh(org), lc.chuoi_duyet);
    if (ghim) return boNguoiNgung(ghim, org);
    console.warn('[tuan-thu] chuỗi duyệt đã ghim không còn hợp lệ, dùng chuỗi hiện hành:', lc.hop_dong_id);
  }
  return docCauHinhQuyTrinh(org, lc?.hop_dong_id ?? null);
}

/**
 * Chuỗi duyệt bảng kê riêng của một khách (SQL 87, tt_buoc_quy_trinh_khach): thay danh sách bước, giữ các role của tổ chức.
 * Không có dòng, chưa chạy SQL 87, hoặc chuỗi riêng không hợp lệ → dùng chuỗi mặc định.
 */
async function apChuoiKhach(c: QuyTrinhCauHinh, org: string | undefined, hopDongId: string): Promise<QuyTrinhCauHinh> {
  try {
    const o = org ?? (await toChucHienTai());
    const { data, error } = await supabaseAdmin().from('tt_buoc_quy_trinh_khach').select('buoc').eq('org_id', o).eq('hop_dong_id', hopDongId).maybeSingle();
    if (error || !data || !Array.isArray(data.buoc) || !data.buoc.length) return c;
    const rieng = apDanhSachBuoc(c, data.buoc);
    if (!rieng) { console.warn('[tuan-thu] chuỗi duyệt riêng của khách không hợp lệ, dùng mặc định:', hopDongId); return c; }
    return rieng;
  } catch {
    return c;
  }
}

async function docCauHinhMacDinh(org?: string): Promise<QuyTrinhCauHinh> {
  try {
    const sb = supabaseAdmin();
    const o = org ?? (await toChucHienTai());
    const [r1, r2] = await Promise.all([
      sb.from('tt_role').select('key, ten, thu_tu, kich_hoat').eq('org_id', o).order('thu_tu').order('key'),
      sb.from('tt_buoc_quy_trinh').select('key, thu_tu, role_key, mode, ket_qua').eq('org_id', o).order('thu_tu'),
    ]);
    if (r1.error || r2.error || !r1.data?.length || !r2.data?.length) return CAU_HINH_MAC_DINH;
    // Nhóm và người duyệt (SQL 58). Chưa chạy SQL 58 thì bỏ qua: nhóm = thu_tu, không người cụ thể.
    const nhomCua: Record<string, number> = {}, nguoiCua: Record<string, string | null> = {}, suaDoiCua: Record<string, boolean> = {};
    const ycCua: Record<string, boolean> = {}, ckCua: Record<string, string> = {};
    const { data: ext, error: eExt } = await sb.from('tt_buoc_quy_trinh').select('key, nhom, nguoi, sua_doi, yeu_cau_duyet, chay_khi').eq('org_id', o);
    if (!eExt) for (const x of (ext ?? []) as any[]) { nhomCua[chuanHoaMa(x.key)] = x.nhom; nguoiCua[chuanHoaMa(x.key)] = x.nguoi ?? null; suaDoiCua[chuanHoaMa(x.key)] = x.sua_doi !== false; ycCua[chuanHoaMa(x.key)] = x.yeu_cau_duyet !== false; ckCua[chuanHoaMa(x.key)] = x.chay_khi ?? 'luon'; }
    else { // chưa chạy SQL 61: không có hai cột mới, giữ nguyên hành vi
      const { data: ext2 } = await sb.from('tt_buoc_quy_trinh').select('key, nhom, nguoi, sua_doi').eq('org_id', o);
      for (const x of (ext2 ?? []) as any[]) { nhomCua[chuanHoaMa(x.key)] = x.nhom; nguoiCua[chuanHoaMa(x.key)] = x.nguoi ?? null; suaDoiCua[chuanHoaMa(x.key)] = x.sua_doi !== false; }
    }
    const c: QuyTrinhCauHinh = {
      roles: r1.data.map((r: any) => ({ key: chuanHoaMa(r.key), ten: r.ten, thuTu: r.thu_tu, kichHoat: !!r.kich_hoat })),
      buoc: r2.data.map((b: any) => ({ key: chuanHoaMa(b.key), thuTu: b.thu_tu, roleKey: chuanHoaMa(b.role_key), mode: b.mode, ketQua: b.ket_qua, nhom: nhomCua[b.key] ?? b.thu_tu, nguoi: nguoiCua[b.key] ?? null, suaDoi: suaDoiCua[b.key] ?? true, yeuCauDuyet: ycCua[b.key] ?? true, chayKhi: (ckCua[b.key] ?? 'luon') as any })),
      quorumSuaDoi: 'all',
    };
    const loi = kiemTraCauHinh(c);
    if (loi.length) { console.warn('[tuan-thu] cấu hình quy trình không hợp lệ, dùng mặc định:', loi); return CAU_HINH_MAC_DINH; }
    return c;
  } catch {
    return CAU_HINH_MAC_DINH;
  }
}
