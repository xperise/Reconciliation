'use server';

/**
 * Quy tắc chung (07/12/2026): admin tự đặt — thêm / sửa / xoá thẳng, không còn đề xuất, duyệt theo cấp hay nâng từ quy tắc khách.
 * Agent mỗi phòng dùng bộ này (cùng điều khoản hợp đồng + tham số máy) khi rà soát lần chạy bảng kê.
 * Agent gợi ý quy tắc chung từ cảnh báo và kết luận rà soát của các lần chạy gần đây, hoặc theo skill của từng phòng.
 */
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { coQuyen, nguoiTT } from '@/lib/tuan-thu/db';
import { toChucHienTai } from '@/lib/tuan-thu/to-chuc-server';
import { writeAudit } from '@/lib/audit';
import { goiMoHinh } from '@/lib/tuan-thu/ai-provider';
import { skillHienHanh } from '@/lib/tuan-thu/agent';
import { docCauHinhQuyTrinh } from '@/lib/tuan-thu/cau-hinh-db';
import type { PhongBan } from '@/lib/tuan-thu/types';

type KQ = { ok: true; thongBao?: string } | { ok: false; loi: string };
export type QuyTacChungNhap = { ma: string; phong_ban: string; noi_dung: string; gia_tri?: string | null; can_cu?: string | null; muc_do: string };
export type GoiYChung = QuyTacChungNhap & { ly_do: string; nguon: string };

const MUC_DO = ['chan_gui', 'giai_trinh', 'theo_doi'];
const CAN_SQL = 'Cần chạy SQL 88 (88_tuan_thu_quy_tac_chung.sql) trên Supabase.';
const loiDb = (m: string) => (/tt_quy_tac_chung|does not exist|schema cache/i.test(m) ? CAN_SQL : m);

async function adminBatBuoc() {
  const n = await nguoiTT();
  if (!n) throw new Error('Chưa đăng nhập.');
  if (!n.laAdmin && !coQuyen(n, 'quan_tri')) throw new Error('Chỉ admin đặt quy tắc chung.');
  return n;
}

function chuanHoa(x: QuyTacChungNhap) {
  const ma = String(x.ma ?? '').trim().toUpperCase();
  const noi_dung = String(x.noi_dung ?? '').trim();
  if (!ma) throw new Error('Nhập mã quy tắc.');
  if (!noi_dung) throw new Error('Nhập nội dung quy tắc.');
  if (!x.phong_ban) throw new Error('Chọn phòng.');
  return { ma, phong_ban: x.phong_ban, noi_dung, gia_tri: String(x.gia_tri ?? '').trim() || null, can_cu: String(x.can_cu ?? '').trim() || null,
    muc_do: MUC_DO.includes(x.muc_do) ? x.muc_do : 'giai_trinh' };
}

/** Thêm (id rỗng) hoặc sửa một quy tắc chung. Ghi phiên bản + lịch sử + audit. */
export async function luuQuyTacChung(id: string | null, x: QuyTacChungNhap): Promise<KQ> {
  try {
    const n = await adminBatBuoc();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const nd = chuanHoa(x);
    const luc = new Date().toISOString();
    let c: any, cu: any = null, hanh: 'them' | 'sua';
    if (id) {
      ({ data: cu } = await sb.from('tt_quy_tac_chung').select('*').eq('org_id', org).eq('id', id).single());
      if (!cu) throw new Error('Không tìm thấy quy tắc chung.');
      const { data, error } = await sb.from('tt_quy_tac_chung').update({ ...nd, phien_ban: cu.phien_ban + 1, nguoi_cap_nhat: n.email, updated_at: luc }).eq('org_id', org).eq('id', id).select('*').single();
      if (error) throw new Error(/duplicate|unique/i.test(error.message) ? `Mã ${nd.ma} đã có.` : error.message);
      c = data; hanh = 'sua';
    } else {
      const { data, error } = await sb.from('tt_quy_tac_chung').insert({ org_id: org, ...nd, phien_ban: 1, nguoi_cap_nhat: n.email }).select('*').single();
      if (error) throw new Error(/duplicate|unique/i.test(error.message) ? `Mã ${nd.ma} đã có — sửa quy tắc đó hoặc đặt mã khác.` : error.message);
      c = data; hanh = 'them';
    }
    await sb.from('tt_quy_tac_chung_lich_su').insert({ org_id: org, ma: c.ma, phien_ban: c.phien_ban, hanh_dong: hanh, phong_ban: c.phong_ban, noi_dung: c.noi_dung,
      gia_tri: c.gia_tri, can_cu: c.can_cu, cach_kiem: c.cach_kiem, muc_do: c.muc_do, nguoi: n.email, ghi_chu: 'Admin đặt trực tiếp' });
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: hanh === 'them' ? 'tuan_thu.them_quy_tac_chung' : 'tuan_thu.sua_quy_tac_chung', entity: 'tt_quy_tac_chung', entityId: c.ma,
      before: cu ? { noi_dung: cu.noi_dung, gia_tri: cu.gia_tri, muc_do: cu.muc_do, phong_ban: cu.phong_ban } : null, after: nd });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: hanh === 'them' ? `Đã thêm ${c.ma}.` : `Đã lưu ${c.ma} (v${c.phien_ban}).` };
  } catch (e) { return { ok: false, loi: loiDb(e instanceof Error ? e.message : String(e)) }; }
}

/** Xoá một quy tắc chung (ghi lịch sử "bỏ"). */
export async function xoaQuyTacChung(id: string): Promise<KQ> {
  try {
    const n = await adminBatBuoc();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const { data: cu } = await sb.from('tt_quy_tac_chung').select('*').eq('org_id', org).eq('id', id).single();
    if (!cu) throw new Error('Không tìm thấy quy tắc chung.');
    // Quy tắc khách cũ kế thừa bản này (trước 07/12/2026) → tách khỏi bản chung để xoá được
    await sb.from('tt_quy_tac').update({ chung_id: null, chung_phien_ban: null }).eq('org_id', org).eq('chung_id', id);
    const { error } = await sb.from('tt_quy_tac_chung').delete().eq('org_id', org).eq('id', id);
    if (error) throw new Error(error.message);
    await sb.from('tt_quy_tac_chung_lich_su').insert({ org_id: org, ma: cu.ma, phien_ban: cu.phien_ban + 1, hanh_dong: 'bo', phong_ban: cu.phong_ban, noi_dung: cu.noi_dung,
      gia_tri: cu.gia_tri, can_cu: cu.can_cu, cach_kiem: cu.cach_kiem, muc_do: cu.muc_do, nguoi: n.email, ghi_chu: 'Admin xoá' });
    await writeAudit({ actorId: n.id, actorEmail: n.email, action: 'tuan_thu.xoa_quy_tac_chung', entity: 'tt_quy_tac_chung', entityId: cu.ma, before: { noi_dung: cu.noi_dung, gia_tri: cu.gia_tri } });
    revalidatePath('/tuan-thu/cau-hinh');
    return { ok: true, thongBao: `Đã xoá ${cu.ma}.` };
  } catch (e) { return { ok: false, loi: loiDb(e instanceof Error ? e.message : String(e)) }; }
}

const catNgan = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Agent gợi ý quy tắc chung. Nguồn: 'lan_chay' = cảnh báo + kết luận rà soát của các lần chạy gần đây; 'skill' = skill của phòng.
 * Không ghi gì: admin xem rồi bấm Thêm (có thể sửa trước khi lưu).
 */
export async function goiYQuyTacChung(nguon: 'lan_chay' | 'skill', phong: string | null): Promise<{ ok: true; ds: GoiYChung[] } | { ok: false; loi: string }> {
  try {
    await adminBatBuoc();
    const sb = supabaseAdmin();
    const org = await toChucHienTai();
    const cauHinh = await docCauHinhQuyTrinh();
    const phongs = cauHinh.roles.map((r) => ({ key: r.key as string, ten: r.ten as string })).filter((p) => !phong || p.key === phong);
    if (!phongs.length) throw new Error('Không có phòng nào.');
    const { data: hienCo, error: eC } = await sb.from('tt_quy_tac_chung').select('ma, phong_ban, noi_dung, gia_tri').eq('org_id', org).order('ma');
    if (eC) throw new Error(eC.message);
    const dongHienCo = ((hienCo ?? []) as any[]).map((c) => `${c.ma} [${c.phong_ban}] ${c.noi_dung}${c.gia_tri ? ` — ${c.gia_tri}` : ''}`).join('\n') || '(chưa có)';

    let duLieu = '';
    if (nguon === 'lan_chay') {
      const { data: lcs } = await sb.from('tt_lan_chay').select('id, thang, tt_hop_dong(ma_khach)').eq('org_id', org).order('created_at', { ascending: false }).limit(40);
      const ids = ((lcs ?? []) as any[]).map((l) => l.id);
      if (!ids.length) throw new Error('Chưa có lần chạy bảng kê nào để gợi ý — chọn "Theo skill của phòng".');
      const [{ data: cbs }, { data: rss }] = await Promise.all([
        sb.from('tt_canh_bao').select('lan_chay_id, ma_quy_tac, phong_ban, muc_do, noi_dung, giai_trinh').in('lan_chay_id', ids).limit(2000),
        sb.from('tt_ai_ket_qua').select('lan_chay_id, phong_ban, noi_dung').eq('loai', 'ra_soat').in('lan_chay_id', ids).order('luc', { ascending: false }).limit(60),
      ]);
      const khachCua = new Map(((lcs ?? []) as any[]).map((l) => [l.id, (l.tt_hop_dong?.ma_khach ?? '') as string]));
      const nhom = new Map<string, { pb: string; ma: string; muc: string; mau: string[]; khach: Set<string>; giaiTrinh: string[] }>();
      for (const c of (cbs ?? []) as any[]) {
        if (phong && c.phong_ban !== phong) continue;
        const k = `${c.phong_ban}|${c.ma_quy_tac}`;
        const g = nhom.get(k) ?? { pb: c.phong_ban, ma: c.ma_quy_tac, muc: c.muc_do, mau: [] as string[], khach: new Set<string>(), giaiTrinh: [] as string[] };
        if (g.mau.length < 3) g.mau.push(catNgan(c.noi_dung, 200));
        if (c.giai_trinh && g.giaiTrinh.length < 2) g.giaiTrinh.push(catNgan(c.giai_trinh, 150));
        g.khach.add(khachCua.get(c.lan_chay_id) ?? '');
        nhom.set(k, g);
      }
      const dongCb = Array.from(nhom.values()).sort((a, b) => b.khach.size - a.khach.size).slice(0, 60)
        .map((g) => `- ${g.ma} [${g.pb}, ${g.muc}] ở ${g.khach.size} khách: ${g.mau.join(' | ')}${g.giaiTrinh.length ? ` | giải trình: ${g.giaiTrinh.join(' | ')}` : ''}`).join('\n');
      const dongRs = ((rss ?? []) as any[]).filter((r) => !phong || r.phong_ban === phong).slice(0, 30)
        .map((r) => `- [${r.phong_ban}] khách ${khachCua.get(r.lan_chay_id) ?? ''}: ${catNgan(String(r.noi_dung).replace(/\s+/g, ' '), 500)}`).join('\n');
      duLieu = `CẢNH BÁO CỦA ${ids.length} LẦN CHẠY GẦN ĐÂY (gom theo mã):\n${dongCb || '(không có)'}\n\nKẾT LUẬN RÀ SOÁT CỦA AGENT CÁC PHÒNG:\n${dongRs || '(không có)'}`;
    } else {
      const sks = await Promise.all(phongs.map(async (p) => ({ p, sk: await skillHienHanh(p.key as PhongBan, org) })));
      duLieu = sks.map(({ p, sk }) => `SKILL PHÒNG ${p.ten} (${p.key}), v${sk.phien_ban}:\n${catNgan(sk.noi_dung, 6000)}`).join('\n\n');
    }

    const tool = { name: 'goi_y_quy_tac_chung', description: 'Trả danh sách quy tắc chung gợi ý.', input_schema: { type: 'object', properties: {
      goi_y: { type: 'array', items: { type: 'object', properties: {
        ma: { type: 'string', description: 'mã ngắn, ví dụ KT-C01' }, phong_ban: { type: 'string', enum: phongs.map((p) => p.key) },
        noi_dung: { type: 'string' }, gia_tri: { type: 'string' }, can_cu: { type: 'string' }, muc_do: { type: 'string', enum: MUC_DO }, ly_do: { type: 'string' },
      }, required: ['ma', 'phong_ban', 'noi_dung', 'muc_do', 'ly_do'] } } }, required: ['goi_y'] } };
    const system = `Bạn giúp admin xperise lập BỘ QUY TẮC CHUNG kiểm bảng kê, áp cho MỌI khách. Agent của từng phòng dùng bộ này cùng điều khoản hợp đồng và tham số máy của từng khách khi rà soát.
Quy tắc chung phải đúng với mọi khách: KHÔNG nêu tên, mã khách hay số tiền / tỷ lệ riêng của một hợp đồng (những thứ đó nằm ở tham số máy). Viết dạng "kiểm X theo hợp đồng / tham số".
Không gợi ý trùng quy tắc đã có. Tối đa 10 gợi ý, ưu tiên điều xảy ra ở nhiều khách hoặc rủi ro tiền. Tiếng Việt, mỗi nội dung ≤ 35 từ.`;
    const yeuCau = `PHÒNG: ${phongs.map((p) => `${p.key} = ${p.ten}`).join('; ')}

QUY TẮC CHUNG ĐÃ CÓ:
${dongHienCo}

${duLieu}

Gợi ý quy tắc chung mới (lý do: dựa vào dữ liệu nào ở trên). Gọi công cụ ${tool.name} đúng một lần.`;
    const d = await goiMoHinh({ system, max_tokens: 4000, tools: [tool], tool_choice: { type: 'tool', name: tool.name }, messages: [{ role: 'user', content: yeuCau }] });
    const u = (d.content ?? []).find((b: any) => b.type === 'tool_use' && b.name === tool.name);
    const ds = ((u?.input?.goi_y ?? []) as any[]).filter((g) => g?.ma && g?.noi_dung && phongs.some((p) => p.key === g.phong_ban))
      .map((g): GoiYChung => ({ ma: String(g.ma).toUpperCase(), phong_ban: g.phong_ban, noi_dung: String(g.noi_dung), gia_tri: g.gia_tri ?? null, can_cu: g.can_cu ?? null,
        muc_do: MUC_DO.includes(g.muc_do) ? g.muc_do : 'giai_trinh', ly_do: String(g.ly_do ?? ''), nguon }));
    if (!u) throw new Error('Agent không trả kết quả có cấu trúc — thử lại.');
    return { ok: true, ds };
  } catch (e) { return { ok: false, loi: loiDb(e instanceof Error ? e.message : String(e)) }; }
}
