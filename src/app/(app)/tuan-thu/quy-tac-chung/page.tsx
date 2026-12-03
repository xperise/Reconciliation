import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/PageHeader';
import { coQuyen, duocLam, nguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { TEN_MUC_DO, TEN_PHONG_BAN } from '@/lib/tuan-thu/types';
import { capCanDuyetTruoc, quyetCuaVong, xetCapLienTiep, canhBaoCho, duocDeXuatChung, duocSuaTrucTiep, goiYNangChung, NGUONG_GOI_Y, TEN_LOAI_CHUNG, type CanhBaoChung, type LoaiThayDoiChung } from '@/lib/tuan-thu/quy-tac-chung';
import { nguoiDuocDuyetCap } from '../de-xuat-quy-tac-actions';
import { KhoiThongTinChung } from './thong-tin-server';
import { ChinhSachChung, DeXuatChung, DuyetChung, GuiLaiChung, XuLyCanhBao } from './client';

export const dynamic = 'force-dynamic';

const TEN_CB: Record<CanhBaoChung['loai'], [string, string]> = {
  trung: ['Trùng bản chung', 'pill-stable'], gan: ['Gần giống bản chung', 'pill-watch'], khac: ['Khác bản chung', 'pill-high'], bo: ['Bản chung đã bỏ', 'pill-neutral'],
};
const TT_DX: Record<string, [string, string]> = { cho: ['Chờ duyệt', 'pill-watch'], da_duyet: ['Đã có hiệu lực', 'pill-stable'], tu_choi: ['Không đồng ý', 'pill-critical'], tra_ve: ['Trả về người đề xuất', 'pill-high'] };
const LOAI: LoaiThayDoiChung[] = ['them', 'sua', 'sua_nho', 'bo'];

/** Quy tắc chung cho mọi khách: bộ hiện hành, đề xuất chờ duyệt, cảnh báo trùng với bản riêng, gợi ý nâng lên chung, chính sách. */
export default async function Page() {
  const n = await nguoiTT();
  if (!n) return <p className="p-6 text-[var(--ink-2)]">Hãy đăng nhập để xem.</p>;
  const sb = supabaseAdmin();
  const org = await toChucHienTai();
  const admin = n.laAdmin || coQuyen(n, 'quan_tri');
  const [{ data: chung, error: eChung }, { data: lichSu }, { data: dxs }, { data: cs }, { data: roles }, { data: tv }] = await Promise.all([
    sb.from('tt_quy_tac_chung').select('*').eq('org_id', org).order('ma'),
    sb.from('tt_quy_tac_chung_lich_su').select('*').eq('org_id', org).order('luc', { ascending: false }).limit(200),
    sb.from('tt_de_xuat_quy_tac_chung').select('*, tt_de_xuat_quy_tac_chung_duyet(*)').eq('org_id', org).order('created_at', { ascending: false }).limit(100),
    sb.from('tt_chinh_sach_quy_tac_chung').select('*').eq('org_id', org),
    sb.from('tt_role').select('key, ten').eq('org_id', org).order('thu_tu').order('key'),
    sb.from('tt_thanh_vien').select('user_id, profiles(email, full_name)').eq('org_id', org),
  ]);
  const header = <PageHeader eyebrow="Khách hàng & Hợp đồng" title="Quy tắc chung cho mọi khách" description="Bộ quy tắc áp dụng cho mọi khách, có phiên bản. Khách kế thừa bản chung; điều khoản đặc thù của hợp đồng là quy tắc riêng." />;
  if (eChung) return (<>{header}<div className="callout callout-high text-[12.5px]">Cần chạy SQL 88 (<span className="mono">88_tuan_thu_quy_tac_chung.sql</span>) trên Supabase để dùng quy tắc chung.</div></>);

  const phongs = ((roles ?? []) as any[]).map((r) => ({ key: r.key as string, ten: (r.ten || TEN_PHONG_BAN[r.key] || r.key) as string }));
  const tenPhong = (k: string) => phongs.find((p) => p.key === k)?.ten ?? TEN_PHONG_BAN[k] ?? k;
  const phongDuoc = phongs.map((p) => p.key).filter((k) => duocDeXuatChung(n, k));
  // Cột sua_truc_tiep có sau SQL 89: dò bằng một lần đọc riêng
  const { error: e89 } = await sb.from('tt_chinh_sach_quy_tac_chung').select('sua_truc_tiep').limit(1);
  const thieuSql89 = !!e89;
  const nguoi = ((tv ?? []) as any[]).map((t) => ({ id: t.user_id as string, ten: (t.profiles?.full_name || t.profiles?.email || t.user_id) as string }));

  // Quy tắc của khách (hợp đồng chờ chốt / đang hiệu lực): đếm kế thừa, cảnh báo, gợi ý nâng lên chung
  const { data: qtRaw } = await sb.from('tt_quy_tac').select('id, hop_dong_id, ma, phong_ban, nhom, noi_dung, gia_tri, can_cu, cach_kiem, muc_do, chung_id, chung_phien_ban, canh_bao_chung, tt_hop_dong!inner(ma_khach, trang_thai)')
    .eq('org_id', org).in('tt_hop_dong.trang_thai', ['cho_chot', 'hieu_luc']);
  const qt = (qtRaw ?? []) as any[];
  const dsChung = (chung ?? []) as any[];
  const maChung = new Set(dsChung.map((c) => String(c.ma).toUpperCase()));
  const keThua = new Map<string, number>();
  for (const q of qt) if (q.chung_id) keThua.set(q.chung_id, (keThua.get(q.chung_id) ?? 0) + 1);
  const canhBao = qt.filter((q) => canhBaoCho(q.canh_bao_chung) && (admin || duocLam(n, q.phong_ban)));
  const chungTheoId = new Map(dsChung.map((c) => [c.id, c]));

  const goiY: { mau: any; khach: string[] }[] = [];
  const daGom = new Set<string>();
  const dangCho = new Set(((dxs ?? []) as any[]).filter((d) => d.trang_thai === 'cho').map((d) => String(d.ma).toUpperCase()));
  const theoMa = new Map<string, any[]>();
  for (const q of qt) if (!q.chung_id) theoMa.set(String(q.ma).toUpperCase(), [...(theoMa.get(String(q.ma).toUpperCase()) ?? []), q]);
  for (const [ma, ds] of Array.from(theoMa)) {
    if (maChung.has(ma) || dangCho.has(ma)) continue;
    for (const q of ds) {
      if (daGom.has(q.id)) continue;
      const g = goiYNangChung(q, ds, maChung);
      if (!g.goiY) continue;
      for (const x of ds) if (g.khach.includes(x.hop_dong_id)) daGom.add(x.id);
      goiY.push({ mau: q, khach: g.khach });
    }
  }
  const tenKhach = new Map(qt.map((q) => [q.hop_dong_id, q.tt_hop_dong?.ma_khach ?? '']));

  // Đề xuất: chờ tôi duyệt, của tôi, và gần đây
  const dong = [] as { d: any; choToi: boolean; capTruoc?: number | null; guiLai?: boolean }[];
  for (const d of (dxs ?? []) as any[]) {
    let choToi = false, capTruoc: number | null = null;
    if (d.trang_thai === 'cho') {
      const chuoi = (Array.isArray(d.chuoi) ? d.chuoi : []) as any[];
      if (!chuoi.length) choToi = admin;
      else {
        const cap = chuoi.find((c) => c.so === d.cap_cho);
        const qd = (d.tt_de_xuat_quy_tac_chung_duyet ?? []) as any[];
        const daQuyet = quyetCuaVong(qd, d.vong).some((x) => x.cap === d.cap_cho && x.nguoi_id === n.id);
        const truoc = capCanDuyetTruoc(chuoi, d.cap_cho);
        capTruoc = truoc?.so ?? null;
        const daTruoc = truoc ? qd.filter((x) => x.cap === truoc.so && x.quyet_dinh === 'dong_y').map((x) => x.nguoi_id) : [];
        choToi = !!cap && d.nguoi_de_xuat_id !== n.id && !daQuyet && xetCapLienTiep(await nguoiDuocDuyetCap(org, cap), d.nguoi_de_xuat_id, daTruoc, n.id, admin).choPhep;
      }
    }
    const guiLai = d.trang_thai === 'tra_ve' && (d.nguoi_de_xuat_id === n.id || admin);
    dong.push({ d, choToi, capTruoc, guiLai });
  }
  const cho = dong.filter((x) => x.d.trang_thai === 'cho' || x.d.trang_thai === 'tra_ve');
  const xong = dong.filter((x) => x.d.trang_thai !== 'cho' && x.d.trang_thai !== 'tra_ve').slice(0, 30);

  return (
    <>
      {header}
      <div className="callout callout-accent text-[12.5px] mb-4">
        <b>Kế thừa</b> nghĩa là quy tắc của khách dùng đúng nội dung bản chung (nhãn <span className="pill pill-stable">Chung vX</span>): không cần phòng chốt lại, và khi bản chung có phiên bản mới thì quy tắc của khách đổi theo.
        Hợp đồng mới: quy tắc trùng bản chung thì kế thừa, khác thì giữ riêng kèm cảnh báo (không chặn kích hoạt).
        Khi bản chung mới trùng hoặc khác với bản riêng của khách: <b>giữ bản riêng</b>, báo phòng sở hữu; phòng review rồi chọn gộp vào bản chung hay giữ riêng.
        Quy tắc riêng có ở hơn {NGUONG_GOI_Y} khách thì được gợi ý nâng lên chung. Ai cũng đề xuất được quy tắc chung của phòng mình. Người được admin đặt là "sửa trực tiếp" cho một loại thay đổi thì gửi là có hiệu lực ngay (vẫn ghi phiên bản và nhật ký).
      </div>

      <section className="card card-pad mb-4">
        <h2 className="card-title mb-2">Đề xuất chờ duyệt / bị trả về ({cho.length})</h2>
        {!cho.length && <p className="text-[12.5px] text-[var(--ink-3)]">Không có đề xuất nào đang chờ.</p>}
        {!!cho.length && <BangDeXuat ds={cho} tenPhong={tenPhong} chung={dsChung} />}
      </section>

      <section id="canh-bao" className="card card-pad mb-4">
        <h2 className="card-title mb-2">Bản chung trùng / khác với bản riêng của khách ({canhBao.length})</h2>
        <p className="text-[12px] text-[var(--ink-3)] mb-2">Bản riêng của khách vẫn đang dùng. Phòng sở hữu chọn gộp vào bản chung (từ nay kế thừa) hoặc giữ riêng.</p>
        {!canhBao.length ? <p className="text-[12.5px] text-[var(--ink-3)]">Không có cảnh báo nào cần bạn xử lý.</p> : (
          <table className="tbl"><thead><tr><th>Khách</th><th>Mã</th><th>Bản riêng của khách</th><th>Bản chung</th><th>So sánh</th><th></th></tr></thead>
            <tbody>{canhBao.map((q) => {
              const cb = q.canh_bao_chung as CanhBaoChung;
              const c = chungTheoId.get(cb.chung_id);
              return (
                <tr key={q.id}>
                  <td><Link className="underline" href={`/tuan-thu/quy-tac/${q.hop_dong_id}?ma=${q.ma}`}>{q.tt_hop_dong?.ma_khach}</Link></td>
                  <td className="mono">{q.ma}<div className="text-[11px]">{tenPhong(q.phong_ban)}</div></td>
                  <td className="text-[12px]">{q.noi_dung}{q.gia_tri && <div className="text-[11.5px]">Giá trị: {q.gia_tri}</div>}</td>
                  <td className="text-[12px]">{cb.loai === 'bo' ? <i>Đã bỏ khỏi bộ chung (v{cb.phien_ban})</i> : c ? <>v{c.phien_ban}: {c.noi_dung}{c.gia_tri && <div className="text-[11.5px]">Giá trị: {c.gia_tri}</div>}</> : <i>Bản chung không còn</i>}</td>
                  <td><span className={`pill ${TEN_CB[cb.loai][1]}`}>{TEN_CB[cb.loai][0]}</span></td>
                  <td><XuLyCanhBao quyTacId={q.id} boChung={cb.loai === 'bo' || !c} /></td>
                </tr>);
            })}</tbody></table>
        )}
      </section>

      <section className="card card-pad mb-4">
        <h2 className="card-title mb-2">Gợi ý nâng lên chung ({goiY.length})</h2>
        <p className="text-[12px] text-[var(--ink-3)] mb-2">Quy tắc riêng cùng mã, cùng phòng, nội dung trùng hoặc gần giống, đang có ở hơn {NGUONG_GOI_Y} khách.</p>
        {!goiY.length ? <p className="text-[12.5px] text-[var(--ink-3)]">Chưa có gợi ý.</p> : (
          <table className="tbl"><thead><tr><th>Mã</th><th>Phòng</th><th>Nội dung</th><th>Khách đang có</th><th></th></tr></thead>
            <tbody>{goiY.map(({ mau, khach }) => (
              <tr key={mau.id}>
                <td className="mono">{mau.ma}</td><td className="text-[12px]">{tenPhong(mau.phong_ban)}</td>
                <td className="text-[12px]">{mau.noi_dung}{mau.gia_tri && <div className="text-[11.5px]">Giá trị: {mau.gia_tri}</div>}</td>
                <td className="text-[12px]">{khach.length}: {khach.map((h) => tenKhach.get(h)).filter(Boolean).join(', ')}</td>
                <td>{duocDeXuatChung(n, mau.phong_ban) ? <DeXuatChung loai="them" mau={mau} phongs={phongs} phongDuoc={[mau.phong_ban]} nhanNut="Đề xuất nâng lên chung" tuQuyTacId={mau.id} khachCo={khach.length} /> : <span className="text-[11.5px] text-[var(--ink-3)]">Phòng {tenPhong(mau.phong_ban)} đề xuất</span>}</td>
              </tr>))}</tbody></table>
        )}
      </section>

      <section className="card card-pad mb-4">
        <div className="flex items-center gap-3 flex-wrap mb-2">
          <h2 className="card-title">Bộ quy tắc chung hiện hành ({dsChung.length})</h2>
          <span className="ml-auto"><DeXuatChung loai="them" phongs={phongs} phongDuoc={phongDuoc} nhanNut="+ Đề xuất quy tắc chung mới" /></span>
        </div>
        {!dsChung.length && <p className="text-[12.5px] text-[var(--ink-3)]">Chưa có quy tắc chung. Đề xuất mới, hoặc nâng từ gợi ý ở trên.</p>}
        {phongs.map((p) => {
          const ds = dsChung.filter((c) => c.phong_ban === p.key);
          if (!ds.length) return null;
          return (
            <div key={p.key} className="mb-4">
              <div className="label mb-1">{p.ten}</div>
              <table className="tbl"><thead><tr><th>Mã</th><th>Quy tắc</th><th>Giá trị</th><th>Mức độ</th><th>Phiên bản</th><th>Khách kế thừa</th><th style={{ minWidth: 200 }}></th></tr></thead>
                <tbody>{ds.map((c) => (
                  <tr key={c.id}>
                    <td className="mono">{c.ma}</td><td className="text-[12px]">{c.noi_dung}{c.can_cu && <div className="text-[11px] text-[var(--ink-3)]">{c.can_cu}</div>}</td>
                    <td className="text-[12px]">{c.gia_tri}</td><td className="text-[12px]">{TEN_MUC_DO[c.muc_do as keyof typeof TEN_MUC_DO] ?? c.muc_do}</td>
                    <td>v{c.phien_ban}</td><td>{keThua.get(c.id) ?? 0}</td>
                    <td>{duocDeXuatChung(n, c.phong_ban) && !dangCho.has(String(c.ma).toUpperCase()) ? (
                      <div className="flex flex-col gap-1 items-start">
                        <DeXuatChung loai="sua" mau={c} phongs={phongs} phongDuoc={[c.phong_ban]} nhanNut="Sửa nội dung" />
                        <DeXuatChung loai="sua_nho" mau={c} phongs={phongs} phongDuoc={[c.phong_ban]} nhanNut="Sửa nhỏ" />
                        <DeXuatChung loai="bo" mau={c} phongs={phongs} phongDuoc={[c.phong_ban]} nhanNut="Bỏ khỏi bộ chung" />
                      </div>) : dangCho.has(String(c.ma).toUpperCase()) ? <span className="text-[11.5px]">Đang có đề xuất chờ duyệt</span> : null}</td>
                  </tr>))}</tbody></table>
            </div>);
        })}
        {!!(lichSu ?? []).length && (
          <details className="mt-2"><summary className="text-[12px] cursor-pointer">Lịch sử phiên bản ({(lichSu ?? []).length})</summary>
            <table className="tbl mt-2"><thead><tr><th>Lúc</th><th>Mã</th><th>Thay đổi</th><th>Nội dung</th><th>Người</th></tr></thead>
              <tbody>{((lichSu ?? []) as any[]).map((l) => (
                <tr key={l.id}><td className="text-[11.5px]">{new Date(l.luc).toLocaleString('vi-VN')}</td><td className="mono">{l.ma} v{l.phien_ban}</td>
                  <td className="text-[12px]">{TEN_LOAI_CHUNG[l.hanh_dong as LoaiThayDoiChung]}</td><td className="text-[12px]">{l.noi_dung}{l.gia_tri ? ` · ${l.gia_tri}` : ''}</td><td className="text-[11.5px]">{l.nguoi}</td></tr>))}</tbody></table>
          </details>
        )}
      </section>

      {!!xong.length && (
        <section className="card card-pad mb-4">
          <details><summary className="card-title cursor-pointer">Đề xuất đã xử lý gần đây ({xong.length})</summary>
            <div className="mt-2"><BangDeXuat ds={xong} tenPhong={tenPhong} chung={dsChung} /></div></details>
        </section>
      )}

      <section className="card card-pad mb-4" id="thong-tin-chung">
        <h2 className="card-title mb-1">Thông tin chung</h2>
        <KhoiThongTinChung org={org} laAdmin={admin} />
      </section>

      <section className="card card-pad mb-4">
        <h2 className="card-title mb-1">Chính sách duyệt quy tắc chung</h2>
        <p className="text-[12px] text-[var(--ink-3)] mb-2">Mỗi loại thay đổi: cần duyệt hay không, và tối đa 3 cấp (phòng hoặc người cụ thể). Không chọn cấp nào thì admin duyệt. Người đề xuất không tự duyệt ở cấp.</p>
        {admin ? <ChinhSachChung phongs={phongs} nguoi={nguoi} thieuSql89={thieuSql89} ds={LOAI.map((loai) => {
          const r = ((cs ?? []) as any[]).find((x) => x.loai === loai);
          return { loai, daCauHinh: !!r, canDuyet: r ? r.can_duyet !== false : true, cap: ((r?.cap ?? []) as any[]).map((c) => ({ ...c, can: c.can !== false })), suaTrucTiep: (Array.isArray(r?.sua_truc_tiep) ? r.sua_truc_tiep : []) as any[] };
        })} /> : (
          <ul className="text-[12.5px] m-0 pl-4">{LOAI.map((loai) => {
            const r = ((cs ?? []) as any[]).find((x) => x.loai === loai);
            const tt = (Array.isArray(r?.sua_truc_tiep) ? r.sua_truc_tiep : []) as any[];
            const toi = duocSuaTrucTiep(n, tt);
            return <li key={loai}>{TEN_LOAI_CHUNG[loai]}: {!r ? 'cần admin duyệt' : r.can_duyet === false ? 'không cần duyệt' : (r.cap ?? []).length ? `${r.cap.length} cấp` : 'cần admin duyệt'}{tt.length ? ` · ${tt.length} người/phòng được sửa trực tiếp${toi ? ' (có bạn)' : ''}` : ''}</li>;
          })}</ul>
        )}
      </section>
    </>
  );
}

function BangDeXuat({ ds, tenPhong, chung }: { ds: { d: any; choToi: boolean; capTruoc?: number | null; guiLai?: boolean }[]; tenPhong: (k: string) => string; chung: any[] }) {
  return (
    <table className="tbl"><thead><tr><th>Loại</th><th>Mã</th><th>Nội dung đề xuất</th><th>Bản chung hiện tại</th><th>Người đề xuất</th><th>Trạng thái</th><th style={{ minWidth: 220 }}></th></tr></thead>
      <tbody>{ds.map(({ d, choToi, capTruoc, guiLai }) => {
        const c = chung.find((x) => x.ma === d.ma);
        const quyet = ((d.tt_de_xuat_quy_tac_chung_duyet ?? []) as any[]);
        return (
          <tr key={d.id}>
            <td className="text-[12px]">{TEN_LOAI_CHUNG[d.loai as LoaiThayDoiChung]}{(d.khach_co ?? []).length ? <div className="text-[11px]">nâng từ {(d.khach_co as string[]).length} khách</div> : null}</td>
            <td className="mono">{d.ma}<div className="text-[11px]">{tenPhong(d.phong_ban)}</div></td>
            <td className="text-[12px]">{d.loai === 'bo' ? <i>Bỏ khỏi bộ chung</i> : <>{d.noi_dung}{d.gia_tri && <div className="text-[11.5px]">Giá trị: {d.gia_tri}</div>}</>}{d.ly_do && <div className="text-[11px] text-[var(--ink-3)]">Lý do: {d.ly_do}</div>}</td>
            <td className="text-[12px]">{c ? <>v{c.phien_ban}: {c.noi_dung}{c.gia_tri ? ` · ${c.gia_tri}` : ''}</> : '—'}</td>
            <td className="text-[11.5px]">{d.nguoi_de_xuat}<div>{new Date(d.created_at).toLocaleString('vi-VN')}</div></td>
            <td><span className={`pill ${TT_DX[d.trang_thai]?.[1]}`}>{TT_DX[d.trang_thai]?.[0]}</span>
              {d.trang_thai === 'cho' && <div className="text-[11px]">{d.tong_cap ? `Cấp ${d.cap_cho}/${d.tong_cap}` : 'Chờ admin'}</div>}
              {quyet.map((x) => <div key={x.id} className="text-[11px]">{x.quyet_dinh === 'dong_y' ? '✓' : x.quyet_dinh === 'tra_ve' ? '↩' : '✗'} {x.nguoi_email} (cấp {x.cap}{x.vong && x.vong > 1 ? `, vòng ${x.vong}` : ''}){x.quyet_dinh === 'tra_ve' ? (x.tra_ve_den === 'cap_truoc' ? ' trả về cấp trước' : ' trả về người đề xuất') : ''}{x.y_kien ? `: ${x.y_kien}` : ''}</div>)}
              {d.ly_do_quyet && <div className="text-[11px]">{d.ly_do_quyet}</div>}</td>
            <td>{choToi ? <DuyetChung id={d.id} capTruoc={capTruoc} /> : guiLai ? <GuiLaiChung id={d.id} bo={d.loai === 'bo'} mau={d} /> : null}</td>
          </tr>);
      })}</tbody></table>
  );
}
