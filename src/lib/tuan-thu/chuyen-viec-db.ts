import { supabaseAdmin } from '@/lib/supabase/admin';
import { thayTrongDong, type KieuCot } from './chuyen-viec';

type Bang = { bang: string; nhan: string; khoa: string[]; cot: { ten: string; kieu: KieuCot }[]; loc?: (q: any) => any };

/** Mọi chỗ có thể chỉ định đích danh một người (chuỗi duyệt, chính sách, người duyệt bảng kê). */
const BANG: Bang[] = [
  { bang: 'tt_sua_doi', nhan: 'Đề xuất đổi tham số đang chờ', khoa: ['id'], cot: [{ ten: 'chuoi', kieu: 'cap' }], loc: (q) => q.eq('trang_thai', 'cho_duyet') },
  { bang: 'tt_de_xuat_quy_tac_chung', nhan: 'Đề xuất quy tắc chung đang chờ', khoa: ['id'], cot: [{ ten: 'chuoi', kieu: 'cap' }], loc: (q) => q.eq('trang_thai', 'cho') },
  { bang: 'tt_lan_chay', nhan: 'Bảng kê đang chạy (chuỗi đã ghim)', khoa: ['id'], cot: [{ ten: 'chuoi_duyet', kieu: 'buoc' }], loc: (q) => q.neq('buoc', 'da_gui') },
  { bang: 'tt_buoc_quy_trinh', nhan: 'Bước duyệt bảng kê mặc định', khoa: ['org_id', 'key'], cot: [{ ten: 'nguoi', kieu: 'uuid' }] },
  { bang: 'tt_buoc_quy_trinh_khach', nhan: 'Chuỗi duyệt bảng kê riêng của khách', khoa: ['org_id', 'hop_dong_id'], cot: [{ ten: 'buoc', kieu: 'buoc' }] },
  { bang: 'tt_quorum_loai', nhan: 'Chuỗi duyệt đổi tham số', khoa: ['org_id', 'loai'], cot: [{ ten: 'cap', kieu: 'cap' }] },
  { bang: 'tt_quorum_loai_khach', nhan: 'Chuỗi duyệt đổi tham số riêng của khách', khoa: ['org_id', 'hop_dong_id', 'loai'], cot: [{ ten: 'cap', kieu: 'cap' }] },
  { bang: 'tt_chinh_sach_quy_tac', nhan: 'Chính sách sửa quy tắc', khoa: ['id'], cot: [{ ten: 'cap', kieu: 'cap' }, { ten: 'nguoi_gia_tri', kieu: 'nguoi_gia_tri' }] },
  { bang: 'tt_chinh_sach_kich_hoat', nhan: 'Chính sách kích hoạt', khoa: ['id'], cot: [{ ten: 'nguoi_gia_tri', kieu: 'nguoi_gia_tri' }] },
  { bang: 'tt_chinh_sach_dat_cau_hinh', nhan: 'Chính sách đặt cấu hình Beautiful / Admin', khoa: ['id'], cot: [{ ten: 'nguoi_gia_tri', kieu: 'nguoi_gia_tri' }] },
  { bang: 'tt_chinh_sach_quy_tac_chung', nhan: 'Chính sách quy tắc chung', khoa: ['org_id', 'loai'], cot: [{ ten: 'cap', kieu: 'cap' }, { ten: 'sua_truc_tiep', kieu: 'cap' }] },
  { bang: 'tt_agent_chung_chuoi', nhan: 'Chuỗi duyệt agent dùng chung', khoa: ['org_id', 'ma'], cot: [{ ten: 'cap', kieu: 'cap' }] },
];

export type ThamChieu = { tong: number; chiTiet: { nhan: string; so: number }[] };

/**
 * Quét các chỗ chỉ định đích danh người `tu` trong tổ chức. `den` có giá trị thì thay bằng người đó (chuyển việc).
 * Bảng chưa có (chưa chạy migration) hoặc lỗi đọc thì bỏ qua bảng đó.
 */
export async function quetThamChieu(org: string, tu: string, den: string | null): Promise<ThamChieu> {
  const sb = supabaseAdmin();
  const chiTiet: { nhan: string; so: number }[] = [];
  for (const b of BANG) {
    try {
      let q = sb.from(b.bang).select('*').eq('org_id', org);
      if (b.loc) q = b.loc(q);
      const { data, error } = await q;
      if (error) continue;
      let so = 0;
      for (const row of (data ?? []) as any[]) {
        const r = thayTrongDong(row, b.cot, tu, den);
        if (!r.so) continue;
        if (den && Object.keys(r.capNhat).length) {
          const khop: Record<string, any> = {};
          for (const k of b.khoa) khop[k] = row[k];
          const { error: eu } = await sb.from(b.bang).update(r.capNhat).match(khop);
          if (eu) { console.error('[chuyen viec]', b.bang, eu.message); continue; }
        }
        so += r.so;
      }
      if (so) chiTiet.push({ nhan: b.nhan, so });
    } catch { /* bảng chưa có */ }
  }
  return { tong: chiTiet.reduce((a, x) => a + x.so, 0), chiTiet };
}
