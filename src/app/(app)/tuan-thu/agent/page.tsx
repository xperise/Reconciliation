import { supabaseAdmin } from '@/lib/supabase/admin';
import { PageHeader } from '@/components/PageHeader';
import { duocLam, nguoiTT } from '@/lib/tuan-thu/db';
import { PhongBan, TEN_PHONG_BAN } from '@/lib/tuan-thu/types';
import { GoiYSkill, KiemTraClaude, SuaSkill } from '../agent-ui';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { AGENT_CHUNG, MAC_DINH_CHUNG } from '@/lib/tuan-thu/agent-chung';
import { deXuatAgentChoToi, quyenAgentChung } from './chung-actions';
import { AgentChungPanel, type MucAgentChung, type DeXuat } from './chung-panel';
import Link from 'next/link';

export const dynamic = 'force-dynamic';
const PB: PhongBan[] = ['ke_toan', 'demand', 'supply', 'ceo'];

export default async function Page({ searchParams }: { searchParams: { pb?: string; tab?: string } }) {
  const n = (await nguoiTT())!;
  const org = await toChucHienTai();
  const sbChung = supabaseAdmin();
  const quyenMoi = await Promise.all(AGENT_CHUNG.map(async (ma) => ({ ma, quyen: await quyenAgentChung(n, ma) })));
  const choToiChuoi = await deXuatAgentChoToi(org, n).catch(() => []);
  const { data: cuaToi } = await sbChung.from('tt_agent_chung_de_xuat').select('id').eq('org_id', org).eq('nguoi_email', n.email ?? '').eq('trang_thai', 'tra_ve').limit(1);
  const coQuyenChung = quyenMoi.some((x) => x.quyen) || choToiChuoi.length > 0 || (cuaToi ?? []).length > 0;
  const tabChung = searchParams.tab === 'chung' && coQuyenChung;
  const tabs = (
    <nav className="tabs mb-4">
      <Link className={`tab ${tabChung ? '' : 'on'}`} href="/tuan-thu/agent">Agent của tôi</Link>
      {coQuyenChung && <Link className={`tab ${tabChung ? 'on' : ''}`} href="/tuan-thu/agent?tab=chung">Agent chung</Link>}
    </nav>
  );
  if (tabChung) {
    const items: MucAgentChung[] = await Promise.all(AGENT_CHUNG.map(async (ma) => {
      const { data: vs } = await sbChung.from('tt_agent_chung').select('phien_ban, ten, mo_ta, noi_dung, ly_do, luc').eq('org_id', org).eq('ma', ma).order('phien_ban', { ascending: false });
      const v0: any = (vs ?? [])[0];
      const quyen = quyenMoi.find((x) => x.ma === ma)!.quyen;
      return { ma, ten: v0?.ten ?? MAC_DINH_CHUNG[ma].ten, mo_ta: v0?.mo_ta ?? MAC_DINH_CHUNG[ma].mo_ta, phien_ban: v0?.phien_ban ?? 0, noi_dung: v0?.noi_dung ?? MAC_DINH_CHUNG[ma].noi_dung, quyen, lichSu: ((vs ?? []) as any[]).map((x) => ({ phien_ban: x.phien_ban, ly_do: x.ly_do, luc: x.luc })) };
    }));
    const laAdminChung = !!(n.laAdmin || n.quyen?.includes('quan_tri'));
    const mapCho = new Map(choToiChuoi.map((x) => [x.id, x]));
    const { data: tatCa } = await sbChung.from('tt_agent_chung_de_xuat').select('*').eq('org_id', org).in('trang_thai', ['cho_duyet', 'tra_ve']).order('luc', { ascending: false });
    const dsDx: DeXuat[] = [];
    for (const d of (tatCa ?? []) as any[]) {
      const laCuaToi = d.nguoi_email === n.email;
      const theoChuoi = (d.tong_cap ?? 0) > 0;
      const cho = mapCho.get(d.id);
      const choToi = d.trang_thai === 'cho_duyet' && !laCuaToi && (theoChuoi ? !!cho : laAdminChung);
      const xem = laCuaToi || choToi || (d.trang_thai === 'cho_duyet' && (laAdminChung || (!!n.phong_ban && d.phong_ban === n.phong_ban)));
      if (!xem) continue;
      dsDx.push({ id: d.id, ma: d.ma, noi_dung_moi: d.noi_dung_moi, ly_do: d.ly_do, phong_ban: d.phong_ban, nguoi_email: d.nguoi_email, luc: d.luc, trangThai: d.trang_thai, capCho: d.cap_cho ?? 0, tongCap: d.tong_cap ?? 0, lyDoDuyet: d.ly_do_duyet ?? '', choToi, capTruoc: cho?.capTruoc ?? null, laCuaToi });
    }
    return (
      <>
        <PageHeader eyebrow="Tuân thủ bảng kê" title="Quản lý Agent" description="Agent chung dùng cho mọi phòng: ghép cột mẫu, trích hợp đồng, đọc hợp đồng. Phòng được phân quyền đề xuất sửa; đề xuất qua chuỗi cấp duyệt (hoặc admin khi chưa có chuỗi) rồi mới thành phiên bản mới." />
        {tabs}
        <AgentChungPanel items={items} dangCho={dsDx} />
      </>
    );
  }
  const choPhep = PB.filter((p) => duocLam(n, p));
  const pb = (choPhep.includes(searchParams.pb as PhongBan) ? searchParams.pb : n.phong_ban ?? choPhep[0]) as PhongBan;
  const sb = supabaseAdmin();
  const [{ data: sk, error }, { data: gy }, { data: dung }] = await Promise.all([
    sb.from('tt_skill').select('*').eq('org_id', await toChucHienTai()).eq('phong_ban', pb).order('phien_ban', { ascending: false }),
    sb.from('tt_skill_goi_y').select('*').eq('org_id', await toChucHienTai()).eq('phong_ban', pb).eq('trang_thai', 'cho').order('luc', { ascending: false }),
    sb.from('tt_duyet').select('skill_phien_ban').eq('org_id', await toChucHienTai()).eq('buoc', pb),
  ]);
  if (error) return <div className="callout callout-high">Chưa chạy <code>supabase/migrations/39_tuan_thu_agent.sql</code> — chưa có bảng skill.</div>;
  const hienHanh = (sk ?? [])[0] as any;
  const soLanDung = (v: number) => ((dung ?? []) as any[]).filter((d) => d.skill_phien_ban === v).length;
  return (
    <>
      {tabs}
      <PageHeader eyebrow="Tuân thủ bảng kê" title={`Quản lý Agent · ${TEN_PHONG_BAN[pb]}`}
        description="Skill là bộ hướng dẫn agent đọc mỗi lần làm việc (chat, rà soát bước duyệt, phân tích sửa đổi). Sửa skill tạo phiên bản mới; mỗi lần duyệt ghi lại phiên bản skill đang dùng. Khi head duyệt khác đề xuất của agent, app tạo gợi ý bổ sung skill để head nhận hoặc bỏ qua."
        action={choPhep.length > 1 ? <div className="flex gap-1">{choPhep.map((p) => <Link key={p} href={`/tuan-thu/agent?pb=${p}`} className={`btn btn-sm ${p === pb ? 'btn-primary' : ''}`}>{TEN_PHONG_BAN[p]}</Link>)}</div> : undefined} />
      <div className="card card-pad mb-4 flex items-start gap-3 flex-wrap"><KiemTraClaude /><span className="text-[12px] text-[var(--ink-3)]">Gọi thử mô hình AI đang cấu hình (OpenAI hoặc Claude): kiểm tra key, model, và khả năng đọc PDF (cần cho Thêm hợp đồng).</span></div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card card-pad">
          <h2 className="card-title mb-2">Skill hiện hành — v{hienHanh?.phien_ban}</h2>
          {hienHanh && <SuaSkill key={`${pb}-${hienHanh.phien_ban}`} pb={pb} dau={hienHanh.noi_dung} phienBan={hienHanh.phien_ban} />}
        </section>
        <div>
          <section className="card card-pad mb-4">
            <h2 className="card-title mb-2">Gợi ý bổ sung skill (học từ quyết định)</h2>
            {(gy ?? []).length === 0 ? <p className="empty">Chưa có gợi ý. Gợi ý xuất hiện khi head duyệt khác đề xuất của agent và ghi lý do.</p>
              : (gy ?? []).map((g: any) => (
                <div key={g.id} className="callout callout-accent mb-2 text-[12.5px]">
                  <div className="text-[11px] mb-1">{g.nguon}</div>{g.noi_dung}
                  <div className="mt-2"><GoiYSkill id={g.id} /></div>
                </div>))}
          </section>
          <section className="card card-pad">
            <h2 className="card-title mb-2">Lịch sử phiên bản</h2>
            <table className="tbl"><thead><tr><th>Bản</th><th>Lúc</th><th>Lý do</th><th className="text-right">Số lần duyệt dùng</th></tr></thead>
              <tbody>{(sk ?? []).map((x: any) => (
                <tr key={x.id}><td>v{x.phien_ban}</td><td className="text-xs">{new Date(x.luc).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td><td className="text-[12px]">{x.ly_do}</td><td className="text-right">{soLanDung(x.phien_ban)}</td></tr>))}</tbody></table>
            <details className="mt-2"><summary className="text-[12px] cursor-pointer">Xem nội dung các bản cũ</summary>
              {(sk ?? []).slice(1).map((x: any) => <div key={x.id} className="mt-2"><b className="text-[12px]">v{x.phien_ban}</b><pre className="text-[11.5px] whitespace-pre-wrap">{x.noi_dung}</pre></div>)}</details>
          </section>
        </div>
      </div>
    </>
  );
}
