import { supabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/PageHeader';
import { coQuyen, fmtVnd, nguoiTT, NguoiTT } from '@/lib/tuan-thu/db';
import Link from 'next/link';
import { CorporateId, DocLai, KichHoat, NguongTien, SuaHopDong, TuGuiKhach } from '../client';
import { TheThamSo } from '../thamso-card';
import { PhapNhanPanel } from '../phap-nhan';
import { TabKhach } from './tab-khach';
import { DoiMaKhach } from '../doi-ma-khach';
import { VanBan } from '../../agent-ui';
import { KhoiMau, KhoiSuaDoi } from './khoi-them';
import { KhoiLichSu } from './lich-su';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { cauHinhAdmin, type CauHinhAdmin } from '@/lib/tuan-thu/corporate-api';
import { cauHinhSheet, type CauHinhSheet } from '@/lib/tuan-thu/sheet-cau-hinh';
import { lapKeHoach } from '@/lib/tuan-thu/ke-hoach-cau-hinh';
import { KeHoachCauHinh } from '../ke-hoach-card';
import { KhoiDoiChieuChung } from '../../quy-tac-chung/thong-tin-server';

export const dynamic = 'force-dynamic';
const TT_HD: Record<string, [string, string]> = { dang_doc: ['Agent đang đọc', 'pill-watch'], cho_chot: ['Chờ kích hoạt', 'pill-high'], hieu_luc: ['Đang hiệu lực', 'pill-stable'], het_hieu_luc: ['Hết hiệu lực', 'pill-neutral'], loi: ['Lỗi đọc', 'pill-critical'] };

function tomTatThamSo(t: any) {
  const pct = (x: number) => `${(x * 100).toLocaleString('vi-VN')}%`;
  return [
    ['Kỳ bảng kê', t.ky?.kieu === 'hai_dot' ? `2 đợt (1–${t.ky.ngay_cat}, ${t.ky.ngay_cat + 1}–cuối tháng)` : '1 kỳ/tháng'],
    ['Chiết khấu khách sạn', t.bac_chiet_khau?.khach_san?.length ? t.bac_chiet_khau.khach_san.map((b: any) => `${fmtVnd(b.tu)}–${b.den == null ? 'trở lên' : fmtVnd(b.den)} đ: ${pct(b.ty)}`).join(' · ') : pct(t.ty_le_chiet_khau?.khach_san ?? 0)],
    ['Chiết khấu vé', t.bac_chiet_khau?.ve_may_bay?.length ? t.bac_chiet_khau.ve_may_bay.map((b: any) => `${fmtVnd(b.tu)}–${b.den == null ? 'trở lên' : fmtVnd(b.den)} đ: ${pct(b.ty)}`).join(' · ') : pct(t.ty_le_chiet_khau?.ve_may_bay ?? 0)],
    ['Phí vé theo hành trình', t.phi_ve_theo_nhom?.length ? t.phi_ve_theo_nhom.map((x: any) => `${x.ten}: ${fmtVnd(x.phi)}đ`).join(' · ') : `${fmtVnd(t.phi_dich_vu?.ve_may_bay)}đ/vé`],
    ['Phí dịch vụ', `Khách sạn ${fmtVnd(t.phi_dich_vu?.khach_san)}đ · Vé ${fmtVnd(t.phi_dich_vu?.ve_may_bay)}đ`],
    ['Tài khoản nhận tiền', t.tai_khoan?.so ? `${t.tai_khoan.so} — ${t.tai_khoan.ngan_hang ?? ''}` : 'Hợp đồng không ghi'],
    ['Hạn mức tháng', t.han_muc_thang ? `${fmtVnd(t.han_muc_thang)}đ` : 'Không quy định'],
    ['Định mức tiền phòng', (t.dinh_muc_phong ?? []).length ? `${t.dinh_muc_phong.length} nhóm đối tượng` : 'Không có — không kiểm'],
  ];
}

export default async function Page({ params, searchParams }: { params: { id: string }; searchParams: { ma?: string } }) {
  const sb = supabaseAdmin();
  const n = (await nguoiTT())!;
  const [{ data: hds }, { data: nhom }] = await Promise.all([
    sb.from('tt_hop_dong').select('*, billing_groups(ten_nhom, email_l1)').eq('org_id', await toChucHienTai()).eq('id', params.id),
    sb.from('billing_groups').select('id, ten_nhom, ma_he_thong').order('ten_nhom'),
  ]);
  const nhomDs = (nhom ?? []).map((g: any) => ({ id: g.id, ten: `${g.ten_nhom} (${g.ma_he_thong})` }));
  return (
    <>
      <p className="mb-3"><Link href="/tuan-thu/quy-tac" className="text-[12px] underline">← Danh sách khách hàng</Link></p>
      {(hds ?? []).length === 0 && <div className="callout callout-high">Không tìm thấy hợp đồng.</div>}
      {(hds ?? []).map((hd: any) => <div key={hd.id}>
        <nav className="flex gap-3 text-[12px] mb-3"><a href="#quy-tac" className="underline">Hợp đồng</a><a href="#sua-doi" className="underline">Sửa đổi</a><a href="#mau" className="underline">Mẫu bảng kê</a></nav>
        <div id="quy-tac"><KhoiHopDong hd={hd} n={n} nhomDs={nhomDs} maChon={searchParams.ma} /></div>
      </div>)}
    </>
  );
}

async function KhoiHopDong({ hd, n, nhomDs, maChon }: { hd: any; n: NguoiTT; nhomDs: { id: string; ten: string }[]; maChon?: string }) {
  const sb = supabaseAdmin();
        // Quy tắc 4 phòng theo từng khách đã bỏ (07/12/2026): trang chỉ còn tham số máy, mẫu, sửa đổi, lịch sử
        const { data: bo } = await sb.from('tt_bo_quy_tac').select('*').eq('org_id', await toChucHienTai()).eq('hop_dong_id', hd.id).order('phien_ban', { ascending: false });
        const hienHanh = (bo ?? [])[0];
        const { data: dsPhapNhan } = await sb.from('tt_phap_nhan').select('id, ten, mst, dia_chi, ghi_chu').eq('org_id', await toChucHienTai()).eq('hop_dong_id', hd.id).order('id');
        const { data: nhatThamSo } = await sb.from('tt_tham_so_nhat_ky').select('luc, duong_dan, gia_tri_cu, gia_tri_moi, nguon, ly_do, nguoi_email').eq('org_id', await toChucHienTai()).eq('hop_dong_id', hd.id).order('luc', { ascending: false }).limit(60);
        // Cấu hình hiện tại trên admin để so với tham số hợp đồng. Lỗi admin không làm hỏng trang: chỉ hiện lý do ở cột Admin.
        // Cùng lúc: cấu hình admin và Google Sheet cấu hình (phí, chiết khấu, VAT, lịch bảng kê). Lỗi nguồn nào chỉ hiện ở cột đó.
        let admin: { ok: true; du_lieu: CauHinhAdmin } | { ok: false; loi: string } | null = null;
        let sheet: { ok: true; du_lieu: CauHinhSheet } | { ok: false; loi: string } | null = null;
        if (hd.corporate_id) {
          const loi = (e: unknown) => ({ ok: false as const, loi: e instanceof Error ? e.message : String(e) });
          [admin, sheet] = await Promise.all([
            cauHinhAdmin(hd.corporate_id).then((du_lieu) => ({ ok: true as const, du_lieu }), loi),
            cauHinhSheet(hd.corporate_id).then((du_lieu) => ({ ok: true as const, du_lieu }), loi),
          ]);
        }
        return (
          <section key={hd.id} id={`hd-${hd.id}`} className="mb-8">
          <TabKhach macDinh={maChon ? 'sua_doi' : 'tong'} tabs={[
            { id: 'tong', nhan: 'Tổng quan', noi: (<div className="flex flex-col gap-4">
              <h2 className="card-title mb-1">{hd.ten_khach} — HĐ {hd.so_hop_dong}{hd.ngay_ky ? ` ký ${new Date(hd.ngay_ky).toLocaleDateString('vi-VN')}` : ''}{' '}
                <span className={`pill ${TT_HD[hd.trang_thai ?? 'hieu_luc']?.[1]}`}>{TT_HD[hd.trang_thai ?? 'hieu_luc']?.[0]}</span></h2>
              {hd.trang_thai === 'loi' && <div className="callout callout-critical text-[12px] mb-2">Agent đọc hợp đồng lỗi: {hd.loi_doc}</div>}
              {hd.trang_thai === 'dang_doc' && <div className="callout callout-high text-[12px] mb-2">Agent đang đọc hợp đồng… tải lại trang sau 1–3 phút.</div>}
              {(hd.tep_hop_dong ?? []).length > 0 && <p className="text-[12px] mb-2">File: {(hd.tep_hop_dong as any[]).map((t, i) => <a key={i} className="underline mr-3" href={`/api/tuan-thu/tep?path=${encodeURIComponent(t.path)}`}>{t.ten}</a>)}</p>}
              {hd.trang_thai !== 'hieu_luc' && hd.trang_thai !== 'het_hieu_luc' && (
                <div className="callout callout-accent text-[12.5px] mb-3">
                  {hd.trang_thai === 'loi' ? <b>Agent chưa đọc được hợp đồng — bấm đọc lại.</b> : hd.trang_thai === 'dang_doc' ? <b>Agent đang đọc. Quá 5 phút vẫn ở trạng thái này thì bấm đọc lại.</b> : <b>Bản nháp chờ kích hoạt.</b>} Kiểm tham số máy (tab Tham số & phiên bản), rồi người có quyền kích hoạt (Cấu hình → Chính sách phê duyệt → Ai được kích hoạt hợp đồng) bấm Kích hoạt. Chưa kích hoạt thì chưa chạy bảng kê được.
                  <div className="flex gap-2 mt-2 flex-wrap items-start"><DocLai id={hd.id} />{hd.trang_thai === 'cho_chot' && <KichHoat id={hd.id} />}</div>
                </div>
              )}
              {(hd.cau_hoi_mo ?? []).length > 0 && hd.trang_thai !== 'hieu_luc' && (
                <div className="callout callout-high text-[12.5px] mb-3"><b>Điểm hợp đồng còn mở (agent nêu khi đọc):</b><ul className="m-0 pl-4">{(hd.cau_hoi_mo as string[]).map((c, i) => <li key={i}>{c}</li>)}</ul></div>
              )}
              {hienHanh && <KhoiDoiChieuChung org={hd.org_id} hd={hd} thamSo={hienHanh.tham_so ?? {}} />}
              {hd.tom_tat_dieu_khoan && <details className="mb-3"><summary className="text-[12px] cursor-pointer">Tóm tắt điều khoản hợp đồng (agent dùng để trả lời)</summary><div className="text-[12.5px] mt-2"><VanBan text={hd.tom_tat_dieu_khoan} /></div></details>}
              <p className="text-[12px] mb-3">Nhóm Master Data: <b>{hd.billing_groups?.ten_nhom ?? 'chưa gắn'}</b> · Email đầu mối: {hd.billing_groups?.email_l1 ?? '—'}</p>
            </div>) },
            { id: 'khach', nhan: 'Khách & pháp nhân', noi: (<div className="flex flex-col gap-4">
              {n.laAdmin && <SuaHopDong id={hd.id} groupId={hd.group_id} ccThem={hd.cc_them ?? ''} nhom={nhomDs} />}
              {(n.laAdmin || coQuyen(n, 'quan_tri')) && <div className="mt-3"><CorporateId id={hd.id} dau={hd.corporate_id ?? null} /></div>}
              {(n.laAdmin || coQuyen(n, 'quan_tri')) && <div className="mt-3"><DoiMaKhach hopDongId={hd.id} maHienTai={hd.ma_khach} maCu={(hd.ma_khach_cu ?? []) as string[]} /></div>}
              <div className="mt-4"><div className="label mb-1">Pháp nhân của khách</div>
                <PhapNhanPanel hopDongId={hd.id} dsPhapNhan={(dsPhapNhan ?? []) as any[]} duocSua={!!(n.laAdmin || n.phong_ban === 'ke_toan' || coQuyen(n, 'quan_tri'))} /></div>
            </div>) },
            { id: 'gui', nhan: 'Gửi & ngưỡng', noi: (<div className="flex flex-col gap-4">
              {(n.laAdmin || n.phong_ban === 'ceo') && <div className="mt-3"><NguongTien id={hd.id} nguong={hd.nguong_tien != null ? Number(hd.nguong_tien) : null} /></div>}
              {(n.phong_ban === 'ceo' || n.laAdmin) && <div className="mt-3"><TuGuiKhach id={hd.id} tuGui={!!hd.tu_gui} daKiemDinh={!!hd.tu_gui_kiem_dinh_luc} /></div>}
            </div>) },
            { id: 'tham_so', nhan: 'Tham số & phiên bản', noi: (<div className="flex flex-col gap-4">
              {/* Bảng tham số rộng (bản nháp, agent đề xuất, admin, sheet, nút): chiếm cả chiều ngang; phiên bản xếp bên dưới */}
              <div className="flex flex-col gap-6 mt-4">
                <div className="min-w-0">
                  <p className="label mb-1">Tham số máy đang áp dụng — v{hienHanh?.phien_ban} (từ {hienHanh?.hieu_luc_tu})</p>
                  {hienHanh && <TheThamSo hdId={hd.id} dang={hienHanh.tham_so ?? {}} deXuat={hienHanh.de_xuat_agent ?? null} trangThai={hd.trang_thai} nhat={(nhatThamSo ?? []) as any[]} admin={admin} sheet={sheet} />}
                  {hienHanh && <KeHoachCauHinh hdId={hd.id} kh={lapKeHoach(hienHanh.tham_so ?? {}, hd, admin?.ok ? admin.du_lieu : null, sheet?.ok ? sheet.du_lieu : null)}
                    lienKet={!!hd.corporate_id} loiAdmin={admin && !admin.ok ? admin.loi : null} loiSheet={sheet && !sheet.ok ? sheet.loi : null} />}
                </div>
                <div className="max-w-[720px]">
                  <p className="label mb-1">Các phiên bản</p>
                  <table className="tbl"><tbody>{(bo ?? []).map((b: any) => (
                    <tr key={b.id}><td>v{b.phien_ban}</td><td>từ {b.hieu_luc_tu}</td><td className="text-[12px]">{b.ghi_chu}</td></tr>))}</tbody></table>
                </div>
              </div>
            </div>) },
            { id: 'mau', nhan: 'Mẫu bảng kê', noi: (<KhoiMau hd={hd} n={n} />) },
            { id: 'sua_doi', nhan: 'Sửa đổi', noi: (<KhoiSuaDoi hd={hd} n={n} maChon={maChon} />) },
            { id: 'lich_su', nhan: 'Lịch sử thay đổi', noi: (<KhoiLichSu hd={hd} />) },
          ]} />
          </section>
        );
}

