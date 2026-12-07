import { supabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/PageHeader';
import { coQuyen, duocLam, fmtVnd, nguoiTT, NguoiTT } from '@/lib/tuan-thu/db';
import { PhongBan, TEN_MUC_DO, TEN_PHONG_BAN } from '@/lib/tuan-thu/types';
import Link from 'next/link';
import { ChotQuyTac, ChotTatCa, CorporateId, DocLai, KichHoat, NguongTien, SuaHopDong, SuaThamSo, SuaXoaQuyTac, TuGuiKhach } from '../client';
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
import { canhBaoCho, duocDeXuatChung, goiYNangChung, type CanhBaoChung } from '@/lib/tuan-thu/quy-tac-chung';
import { DeXuatChung, XuLyCanhBao } from '../../quy-tac-chung/client';
import { chonChinhSach, type ChinhSachQT } from '@/lib/tuan-thu/chinh-sach-quy-tac';
import { KhoiDoiChieuChung } from '../../quy-tac-chung/thong-tin-server';
import { nhacKhachKhac, type KhachTen } from '@/lib/tuan-thu/ten-khach-khac';
import { khoaKhacDeXuat, khoaNguoiDoi, lechThamSo } from '@/lib/tuan-thu/quy-tac-tham-so';
import { CapNhatGiaTri } from '../cap-nhat-gia-tri';

export const dynamic = 'force-dynamic';
const CACH: Record<string, string> = { tu_dong: 'Tự động', head_xem: 'Head xem', gd2: 'Giai đoạn 2' };
const TT_HD: Record<string, [string, string]> = { dang_doc: ['Agent đang đọc', 'pill-watch'], cho_chot: ['Chờ chốt', 'pill-high'], hieu_luc: ['Đang hiệu lực', 'pill-stable'], het_hieu_luc: ['Hết hiệu lực', 'pill-neutral'], loi: ['Lỗi đọc', 'pill-critical'] };
const CHOT: Record<string, [string, string]> = { cho: ['Chờ chốt', 'pill-watch'], dong_y: ['Đã đồng ý', 'pill-stable'], can_sua: ['Cần sửa', 'pill-high'] };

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
        <nav className="flex gap-3 text-[12px] mb-3"><a href="#quy-tac" className="underline">Quy tắc</a><a href="#sua-doi" className="underline">Sửa đổi quy tắc</a><a href="#mau" className="underline">Mẫu bảng kê</a></nav>
        <div id="quy-tac"><KhoiHopDong hd={hd} n={n} nhomDs={nhomDs} maChon={searchParams.ma} /></div>
      </div>)}
    </>
  );
}

async function KhoiHopDong({ hd, n, nhomDs, maChon }: { hd: any; n: NguoiTT; nhomDs: { id: string; ten: string }[]; maChon?: string }) {
  const sb = supabaseAdmin();
        const [{ data: qt }, { data: bo }] = await Promise.all([
          sb.from('tt_quy_tac').select('*').eq('org_id', await toChucHienTai()).eq('hop_dong_id', hd.id).order('ma'),
          sb.from('tt_bo_quy_tac').select('*').eq('org_id', await toChucHienTai()).eq('hop_dong_id', hd.id).order('phien_ban', { ascending: false }),
        ]);
        const hienHanh = (bo ?? [])[0];
        // Chính sách sửa / xoá quy tắc: người không thuộc phòng sở hữu vẫn thấy nút khi có chính sách khớp
        const { data: dsCS } = await sb.from('tt_chinh_sach_quy_tac').select('id, ten, nguoi_loai, nguoi_gia_tri, phong_quy_tac, hanh_dong, hop_dong_id, so_cap, created_at').eq('org_id', await toChucHienTai());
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
        const theoPb = (['ke_toan', 'demand', 'supply', 'ceo'] as PhongBan[]).map((pb) => ({ pb, ds: (qt ?? []).filter((q: any) => q.phong_ban === pb) }));
        // Quy tắc chung (SQL 88): bản chung hiện hành và quy tắc cùng mã ở khách khác để gợi ý nâng lên chung. Chưa chạy SQL thì bỏ qua.
        const { data: chungDs, error: eChung } = await sb.from('tt_quy_tac_chung').select('id, ma, phien_ban, noi_dung, gia_tri').eq('org_id', await toChucHienTai());
        const coChung = !eChung;
        const chungTheoId = new Map(((chungDs ?? []) as any[]).map((c) => [c.id, c]));
        const maChung = new Set(((chungDs ?? []) as any[]).map((c) => String(c.ma).toUpperCase()));
        const maRieng = Array.from(new Set(((qt ?? []) as any[]).filter((q) => !q.chung_id).map((q) => q.ma)));
        const { data: cungMa } = coChung && maRieng.length ? await sb.from('tt_quy_tac').select('hop_dong_id, ma, phong_ban, noi_dung, gia_tri, chung_id').eq('org_id', await toChucHienTai()).in('ma', maRieng) : { data: [] as any[] };
        // Quy tắc nhắc tên khách khác (agent chép từ bộ mẫu VCB trước khi sửa prompt) → gắn cảnh báo
        const { data: dsKhachTen } = await sb.from('tt_hop_dong').select('ma_khach, ten_khach').eq('org_id', await toChucHienTai());
        const khachKhac = ((dsKhachTen ?? []) as any[]).map((k): KhachTen => ({ ma: k.ma_khach, ten: k.ten_khach }));
        const nhac = (q: any) => nhacKhachKhac([q.nhom, q.noi_dung, q.gia_tri, q.du_lieu].filter(Boolean).join(' · '), khachKhac, { ma: hd.ma_khach, ten: hd.ten_khach, maCu: (hd.ma_khach_cu ?? []) as string[] });
        // Giá trị quy tắc lệch tham số máy (người đã sửa chiết khấu / phí / hạn mức / tài khoản sau khi agent viết quy tắc)
        const banDau = (bo ?? [])[(bo ?? []).length - 1];
        const khoaDoi = new Set([...khoaNguoiDoi((nhatThamSo ?? []) as any[]), ...khoaKhacDeXuat(hienHanh?.tham_so, banDau?.de_xuat_agent)]);
        const lech = (q: any) => (q.chung_id ? null : lechThamSo(q, hienHanh?.tham_so ?? {}, khoaDoi));
        const goiY = (q: any) => (coChung && !q.chung_id ? goiYNangChung(q, (cungMa ?? []) as any[], maChung) : { goiY: false, khach: [] as string[] });
        return (
          <section key={hd.id} id={`hd-${hd.id}`} className="mb-8">
          <TabKhach macDinh={maChon ? 'quy_tac' : 'tong'} tabs={[
            { id: 'tong', nhan: 'Tổng quan', noi: (<div className="flex flex-col gap-4">
              <h2 className="card-title mb-1">{hd.ten_khach} — HĐ {hd.so_hop_dong}{hd.ngay_ky ? ` ký ${new Date(hd.ngay_ky).toLocaleDateString('vi-VN')}` : ''}{' '}
                <span className={`pill ${TT_HD[hd.trang_thai ?? 'hieu_luc']?.[1]}`}>{TT_HD[hd.trang_thai ?? 'hieu_luc']?.[0]}</span></h2>
              {hd.trang_thai === 'loi' && <div className="callout callout-critical text-[12px] mb-2">Agent đọc hợp đồng lỗi: {hd.loi_doc}</div>}
              {hd.trang_thai === 'dang_doc' && <div className="callout callout-high text-[12px] mb-2">Agent đang đọc hợp đồng… tải lại trang sau 1–3 phút.</div>}
              {(hd.tep_hop_dong ?? []).length > 0 && <p className="text-[12px] mb-2">File: {(hd.tep_hop_dong as any[]).map((t, i) => <a key={i} className="underline mr-3" href={`/api/tuan-thu/tep?path=${encodeURIComponent(t.path)}`}>{t.ten}</a>)}</p>}
              {hd.trang_thai !== 'hieu_luc' && hd.trang_thai !== 'het_hieu_luc' && (
                <div className="callout callout-accent text-[12.5px] mb-3">
                  {hd.trang_thai === 'loi' ? <b>Agent chưa đọc được hợp đồng — bấm đọc lại.</b> : hd.trang_thai === 'dang_doc' ? <b>Agent đang đọc. Quá 5 phút vẫn ở trạng thái này thì bấm đọc lại.</b> : <b>Bản nháp chờ chốt.</b>} 4 head chốt hết quy tắc của phòng mình (có thể nhờ agent: "chốt các quy tắc {hd.ma_khach} của tôi"), rồi CEO kích hoạt. Chưa kích hoạt thì chưa chạy bảng kê được.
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
            { id: 'quy_tac', nhan: 'Quy tắc 4 phòng', noi: (<div className="flex flex-col gap-4">
            {theoPb.map(({ pb, ds }) => (
              <div key={pb} className="card overflow-hidden mb-4">
                <div className="card-hd px-4 py-2 font-semibold flex items-center gap-3 flex-wrap">{TEN_PHONG_BAN[pb]} · {ds.filter((q: any) => q.chot === 'dong_y').length}/{ds.length} đã chốt
                  {duocLam(n, pb) && ds.some((q: any) => q.chot !== 'dong_y') && <span className="ml-auto font-normal"><ChotTatCa hopDongId={hd.id} pb={pb} con={ds.filter((q: any) => q.chot !== 'dong_y').length} /></span>}</div>
                <BangQuyTac ds={ds.filter((q: any) => !q.chung_id)} pb={pb} hd={hd} n={n} chungTheoId={chungTheoId} goiY={goiY} nhac={nhac} lech={lech} dsCS={(dsCS ?? []) as any[]} />
                {ds.some((q: any) => q.chung_id) && (
                  <details className="px-4 py-2 border-t border-[var(--line)]"><summary className="text-[12px] cursor-pointer">{ds.filter((q: any) => q.chung_id).length} quy tắc kế thừa từ bộ chung (không cần chốt lại) — bấm để xem</summary>
                    <BangQuyTac ds={ds.filter((q: any) => q.chung_id)} pb={pb} hd={hd} n={n} chungTheoId={chungTheoId} goiY={goiY} nhac={nhac} lech={lech} dsCS={(dsCS ?? []) as any[]} />
                  </details>
                )}
              </div>
            ))}
            </div>) },
            { id: 'mau', nhan: 'Mẫu bảng kê', noi: (<KhoiMau hd={hd} n={n} />) },
            { id: 'sua_doi', nhan: 'Sửa đổi quy tắc', noi: (<KhoiSuaDoi hd={hd} n={n} maChon={maChon} />) },
            { id: 'lich_su', nhan: 'Lịch sử thay đổi', noi: (<KhoiLichSu hd={hd} />) },
          ]} />
          </section>
        );
}

/** Bảng quy tắc của một phòng: nhãn Chung vX / Riêng, cảnh báo bản chung trùng / khác, gợi ý nâng lên chung. */
function BangQuyTac({ ds, pb, hd, n, chungTheoId, goiY, nhac, lech, dsCS }: { ds: any[]; pb: PhongBan; hd: any; n: NguoiTT; chungTheoId: Map<string, any>; goiY: (q: any) => { goiY: boolean; khach: string[] }; nhac: (q: any) => string[]; lech: (q: any) => { giaTri: string } | null; dsCS: ChinhSachQT[] }) {
  const TEN_CB: Record<string, string> = { trung: 'trùng', gan: 'gần giống', khac: 'khác', bo: 'đã bỏ' };
  // Cùng luật với suaQuyTac / xoaQuyTac: admin làm thẳng; có chính sách khớp thì theo chính sách; không có thì phòng sở hữu làm thẳng
  const quyen = (hanh: 'sua' | 'xoa') => {
    if (n.laAdmin) return 'thang' as const;
    const cs = chonChinhSach(dsCS, { id: n.id, phong: n.phong_ban ?? null }, { phongQuyTac: pb, hopDongId: hd.id, hanhDong: hanh });
    if (cs) return cs.so_cap > 0 ? ('duyet' as const) : ('thang' as const);
    return n.phong_ban === pb ? ('thang' as const) : null;
  };
  const qSua = quyen('sua'), qXoa = quyen('xoa');
  return (
    <table className="tbl"><thead><tr><th>Mã</th><th>Quy tắc</th><th>Giá trị</th><th>Căn cứ</th><th>Cách kiểm</th><th>Mức độ</th><th>Head chốt</th><th style={{ minWidth: 240 }}></th></tr></thead>
      <tbody>{ds.map((q: any) => {
        const cb = q.canh_bao_chung as CanhBaoChung | null;
        const c = cb ? chungTheoId.get(cb.chung_id) : null;
        const khac = nhac(q);
        const lt = lech(q);
        // Nội dung nhắc khách khác thì không gợi ý nâng lên chung (tránh đưa tên khách vào bộ chung)
        const g = khac.length ? { goiY: false, khach: [] as string[] } : goiY(q);
        return (
          <tr key={q.id}>
            <td className="mono">{q.ma}<div>{q.chung_id ? <span className="pill pill-stable">Chung v{q.chung_phien_ban}</span> : <span className="pill pill-neutral">Riêng</span>}</div></td>
            <td className="text-[12px]">{q.noi_dung}
              {canhBaoCho(cb) && <div className="callout callout-high text-[11.5px] mt-1 !p-2">
                {cb!.loai === 'bo' ? <>Quy tắc chung {q.ma} đã bỏ (v{cb!.phien_ban}); quy tắc này giữ lại dạng riêng.</> : <>Bản chung v{cb!.phien_ban} {TEN_CB[cb!.loai]} với bản riêng này{c ? `: "${c.noi_dung}${c.gia_tri ? ` · ${c.gia_tri}` : ''}"` : ''}. Đang dùng bản riêng.</>}
                {duocLam(n, pb) && <div className="mt-1"><XuLyCanhBao quyTacId={q.id} boChung={cb!.loai === 'bo' || !c} /></div>}
              </div>}
              {khac.length > 0 && <div className="callout callout-high text-[11.5px] mt-1 !p-2">Nội dung nhắc tên khách khác ({khac.join(', ')}) — có thể agent chép từ quy tắc mẫu. Kiểm lại theo hợp đồng {hd.ma_khach}: {hd.trang_thai === 'hieu_luc' ? 'sửa hoặc xoá quy tắc' : 'chọn Cần sửa / Đề xuất sửa, hoặc bấm Đọc lại hợp đồng'}.</div>}
              {g.goiY && <div className="text-[11.5px] mt-1"><span className="pill pill-watch">Gợi ý nâng lên chung · có ở {g.khach.length} khách</span></div>}
            </td>
            <td className="text-[12px]">{q.gia_tri}
              {lt && <div className="callout callout-high text-[11.5px] mt-1 !p-2">Tham số máy đã đổi: <b>{lt.giaTri}</b>. Máy kiểm bảng kê theo tham số này; giá trị ghi ở đây đang cũ.
                {hd.trang_thai !== 'hieu_luc' && duocLam(n, pb) ? <div className="mt-1"><CapNhatGiaTri hopDongId={hd.id} quyTacId={q.id} /></div> : hd.trang_thai === 'hieu_luc' ? <div>Sửa quy tắc để ghi lại giá trị.</div> : null}</div>}
            </td>
            <td className="text-[11.5px]">{q.can_cu}</td><td className="text-[12px]">{CACH[q.cach_kiem] ?? q.cach_kiem}</td>
            <td className="text-[12px]">{TEN_MUC_DO[q.muc_do as keyof typeof TEN_MUC_DO]}</td>
            <td><span className={`pill ${CHOT[q.chot][1]}`}>{CHOT[q.chot][0]}</span>{q.chot_y_kien && <div className="text-[11px]">{q.chot_y_kien}</div>}</td>
            <td>{duocLam(n, pb) ? <ChotQuyTac id={q.id} chot={q.chot} yKien={q.chot_y_kien ?? ''} hopDongId={hd.id} ma={q.ma} /> : null}
              {hd.trang_thai === 'hieu_luc' && (qSua || qXoa) && <div className="mt-2"><SuaXoaQuyTac id={q.id} ma={q.ma} noiDung={q.noi_dung} giaTri={q.gia_tri} canCu={q.can_cu} sua={qSua} xoa={qXoa} /></div>}
              {g.goiY && duocDeXuatChung(n, pb) && <div className="mt-2"><DeXuatChung loai="them" mau={q} phongs={[{ key: pb, ten: TEN_PHONG_BAN[pb] ?? pb }]} phongDuoc={[pb]} nhanNut="Đề xuất nâng lên chung" tuQuyTacId={q.id} khachCo={g.khach.length} /></div>}</td>
          </tr>);
      })}</tbody></table>
  );
}
