// Dashboard Mobility — "Việc critical hôm nay": chọn khách có tín hiệu nặng nhất và cho AI viết 10–20 việc.
// Dùng chung cho nút trên trang (api/dashboard/mobility/ai-crit) và lịch chạy sáng (api/cron/mobility-crit).
// Luật tín hiệu chép từ issuesOf() / critCands() của mobility.html — đổi một bên phải sửa bên kia.
import { createHash } from "crypto";
import { adminClient } from "@/lib/dashboard/server";
import { goiMoHinh, NHA_CUNG_CAP, TEN_MO_HINH } from "@/lib/uts/ai-provider";

export type Cand = { k: string; ten: string; pic?: string; tin_hieu: string[]; [x: string]: unknown };
export type Viec = { k: string; muc: "critical" | "high" | "normal"; viec: string; ly_do: string; han_ngay: number; nguoi?: string };
export type CritDoc = { day: string; who: string; tom_tat: string; viec: Viec[]; n: number; model: string; by: string; at: string; auto?: boolean };

const h8 = (s: string, n = 16) => createHash("sha1").update(s).digest("hex").slice(0, n);
/** Bản người dùng tự bấm "Phân tích lại" */
export const docUser = (email: string, day: string, who: string) => "aicrit/" + h8(email.toLowerCase()) + "-" + day.replace(/-/g, "") + (who ? "-" + h8(who, 8) : "");
/** Bản lịch chạy sáng: who = "" (cả đội) hoặc tên PIC */
export const docAuto = (day: string, who: string) => "aicrit/auto-" + day.replace(/-/g, "") + "-" + (who ? h8(who, 8) : "all");

const TOOL = {
  name: "ghi_danh_sach",
  description: "Ghi danh sách việc critical cần làm hôm nay.",
  input_schema: {
    type: "object",
    properties: {
      tom_tat: { type: "string", description: "1–2 câu nhận xét chung về tình hình hôm nay" },
      viec: {
        type: "array", minItems: 1, maxItems: 20,
        items: {
          type: "object",
          properties: {
            k: { type: "string", description: "mã khách, đúng như trong dữ liệu" },
            muc: { type: "string", enum: ["critical", "high", "normal"] },
            viec: { type: "string", description: "hành động cụ thể, bắt đầu bằng động từ, tối đa 20 chữ" },
            ly_do: { type: "string", description: "vì sao gấp, dẫn đúng số liệu trong dữ liệu, tối đa 25 chữ" },
            han_ngay: { type: "integer", description: "số ngày phải xong kể từ hôm nay: critical 2, high 5, normal 7 (rút ngắn nếu dữ liệu có hạn sớm hơn)" },
            nguoi: { type: "string", description: "người nên làm (PIC chính / BD / CS trong dữ liệu)" },
          },
          required: ["k", "muc", "viec", "ly_do", "han_ngay"],
        },
      },
    },
    required: ["viec"],
  },
};

const SYSTEM = (today: string) => `Bạn là trưởng nhóm chăm sóc khách hàng XPAY (thẻ taxi doanh nghiệp) của Xperise. Hôm nay ${today}.
Từ danh sách khách kèm tín hiệu rủi ro, hãy suy nghĩ kỹ rồi chọn 10–20 việc quan trọng nhất cần làm hôm nay.
Cách cân nhắc:
- Ưu tiên khách mất nhiều doanh thu nhất (GMV 30 ngày trước − GMV 30 ngày gần đây) và khách nhiều thẻ ngừng dùng.
- Đọc status gần nhất, meeting, next step, liên hệ gần nhất để hiểu NGUYÊN NHÂN (tài xế từ chối thẻ, khách chuyển hãng khác, thiếu bảng kê, nhân viên nghỉ, mới thử nghiệm…) và đưa ra việc xử lý đúng nguyên nhân đó.
- Khách vừa được liên hệ trong 2–3 ngày gần đây và đang chờ phản hồi thì hạ ưu tiên, trừ khi mất doanh thu rất lớn.
- Mỗi khách tối đa 1 việc. Đủ 10 việc nếu có đủ khách, không quá 20.
- Hành động phải cụ thể, làm được ngay: gọi ai (vai trò) / hỏi gì / gửi gì / hẹn gì.
- Lý do dẫn đúng số liệu được đưa (GMV theo triệu đồng, số thẻ, ngày). Không bịa số, không bịa tên người liên hệ.
- Mức: critical = mất doanh thu lớn hoặc khách gần như ngừng; high = giảm rõ; normal = cần theo dõi.
- Viết tiếng Việt, ngắn gọn. Không ghi số điện thoại, email hay số thẻ.
Cuối cùng gọi công cụ ghi_danh_sach một lần.`;

/** Gọi AI cho danh sách khách đã chọn; Claude thì bật suy nghĩ (thinking) */
export async function aiCrit(cands: Cand[], day: string): Promise<{ tom_tat: string; viec: Viec[] }> {
  const body = JSON.stringify(cands);
  const claude = NHA_CUNG_CAP() === "anthropic";
  const req = {
    system: SYSTEM(day), max_tokens: claude ? 16000 : 4000, tools: [TOOL],
    // thinking không đi cùng tool_choice ép buộc → để mô hình tự gọi công cụ
    ...(claude ? { thinking: { type: "enabled", budget_tokens: 8000 } } : { tool_choice: { type: "tool", name: TOOL.name } }),
    messages: [{ role: "user", content: `Danh sách khách có tín hiệu rủi ro (đã xếp theo mức nặng, tiền theo đồng):\n${body}` }],
  };
  const r = await goiMoHinh(req as Parameters<typeof goiMoHinh>[0]);
  const use = (r.content || []).find((x: { type?: string }) => x.type === "tool_use") as { input?: { tom_tat?: string; viec?: Viec[] } } | undefined;
  const ok = new Set(cands.map((c) => c.k)), seen = new Set<string>();
  const viec = (use?.input?.viec || []).filter((v) => v && ok.has(v.k) && !seen.has(v.k) && seen.add(v.k)).slice(0, 20).map((v) => ({
    k: v.k, muc: (["critical", "high", "normal"].includes(v.muc) ? v.muc : "high") as Viec["muc"],
    viec: String(v.viec || "").slice(0, 200), ly_do: String(v.ly_do || "").slice(0, 300),
    han_ngay: Math.max(0, Math.min(30, Math.round(Number(v.han_ngay) || 5))), nguoi: v.nguoi ? String(v.nguoi).slice(0, 60) : undefined,
  }));
  if (!viec.length) throw new Error("AI chưa trả về được danh sách");
  return { tom_tat: String(use?.input?.tom_tat || "").slice(0, 500), viec };
}

export async function saveCrit(path: string, data: CritDoc) {
  const { error } = await adminClient().from("mob_db").upsert({ path, col: "aicrit", data, updated_by: data.by, updated_at: new Date().toISOString() }, { onConflict: "path" });
  if (error) throw new Error(error.message);
}
export async function readCrit(path: string): Promise<CritDoc | null> {
  const { data, error } = await adminClient().from("mob_db").select("data").eq("path", path).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.data as CritDoc) ?? null;
}

// ---------------- Tín hiệu rủi ro tính ở máy chủ (cho lịch chạy sáng) ----------------
type Entry = { pic?: string | null; bd?: unknown; cs?: unknown; st?: string; deleted?: unknown; name?: string; stt?: { t?: string } | null; ns?: string; nx?: string;
  acts?: Record<string, { t?: string; d?: string; res?: string } | null>; mtg?: { d?: string; lap?: string; cond?: string; nx?: string; act?: { due?: string; ok?: boolean }[]; id?: string }[]; tk?: Record<string, { ok?: boolean; due?: string; t?: string } | null> };
const addD = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diffD = (a: string, b: string) => Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 864e5);
const iso = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const tr = (v: number) => (v / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: v < 1e7 ? 2 : 1 });
const arr = (v: unknown) => (Array.isArray(v) ? v.map(String) : v ? String(v).split(/\s*[,;/]\s*/) : []).filter(Boolean);

export type CritData = { rows: { k: string; ten: string; pic: string; bd: string[]; cs: string[]; I: { lv: string; t: string; lost: number }[]; cand: Cand }[]; team: string[] };

export async function loadCritData(today: string): Promise<CritData> {
  const sb = adminClient();
  const [stR, cfgR] = await Promise.all([
    sb.from("mob_state").select("tx:data->tx, customers:data->customers, merge:data->merge").eq("id", "main").maybeSingle(),
    sb.from("mob_db").select("data").eq("path", "cfg/main").maybeSingle(),
  ]);
  if (stR.error) throw new Error(stR.error.message);
  const crm: Record<string, Entry> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("mob_db").select("data").eq("col", "crm").range(from, from + 999);
    if (error) throw new Error(error.message);
    (data || []).forEach((r: { data: Record<string, Entry> }) => Object.assign(crm, r.data || {}));
    if (!data || data.length < 1000) break;
  }
  const cards: Record<string, number> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("mob_card").select("key").range(from, from + 999);
    if (error) break;
    (data || []).forEach((r: { key: string }) => { cards[r.key] = (cards[r.key] || 0) + 1; });
    if (!data || data.length < 1000) break;
  }
  const st = (stR.data || {}) as { tx?: unknown[][]; customers?: unknown[][]; merge?: Record<string, string> };
  const merge = st.merge || {}, M = (k: string) => merge[k] || k;
  const a30 = addD(today, -30), a60 = addD(today, -60);
  const ag: Record<string, { g30: number; g60: number; c30: Set<string>; c60: Set<string>; last: string }> = {};
  for (const t of st.tx || []) {
    const d = String(t[0] || ""); if (!d || d > today || d <= a60) continue;
    const k = M(String(t[2] || "")), x = ag[k] || (ag[k] = { g30: 0, g60: 0, c30: new Set(), c60: new Set(), last: "" });
    const v = Number(t[4]) || 0, cd = t[3] ? String(t[3]) : "";
    if (d > x.last) x.last = d;
    if (d > a30) { x.g30 += v; if (cd) x.c30.add(cd); } else { x.g60 += v; if (cd) x.c60.add(cd); }
  }
  const cust: Record<string, { name: string; pic: string }> = {};
  (st.customers || []).forEach((c) => { if (c && c[0]) cust[M(String(c[0]))] = { name: String(c[1] || ""), pic: String(c[2] || "") }; });
  const keys = new Set([...Object.keys(cust), ...Object.keys(crm)]);
  const rows: CritData["rows"] = [];
  for (const k of keys) {
    const e = crm[k] || {}, c = cust[k];
    if (e.deleted || (!c && !e.name)) continue;
    const x = ag[k], nCard = cards[k] || 0;
    if (e.st === "Thanh lý" && !(x && x.g30)) continue;
    const I: { lv: string; t: string; lost: number }[] = [];
    if (x) {
      const drop = x.g60 > 0 ? 1 - x.g30 / x.g60 : 0;
      if (x.g60 > 0 && drop >= 0.3) I.push({ lv: drop >= 0.5 || x.g30 === 0 ? "critical" : "high", t: x.g30 === 0 ? `Không có giao dịch 30 ngày gần đây (30 ngày trước: ${tr(x.g60)} triệu)` : `GMV 30 ngày giảm ${Math.round(drop * 100)}%: ${tr(x.g60)} → ${tr(x.g30)} triệu`, lost: x.g60 - x.g30 });
      if (x.c60.size && x.c30.size < x.c60.size) I.push({ lv: x.c30.size === 0 ? "critical" : x.c30.size <= x.c60.size / 2 ? "high" : "normal", t: `Thẻ active giảm ${x.c60.size} → ${x.c30.size} thẻ`, lost: 0 });
    }
    if (nCard >= 3 && (!x || x.c30.size / nCard < 0.3)) I.push({ lv: x && x.c30.size ? "normal" : "high", t: `Mới ${x ? x.c30.size : 0}/${nCard} thẻ đã phát có giao dịch 30 ngày`, lost: 0 });
    if (!I.length) continue;   // chỉ khách có tín hiệu doanh thu / thẻ mới vào danh sách
    if (iso(e.nx) && e.nx! < today) I.push({ lv: "high", t: `Next step "${e.ns || "chưa ghi"}" quá hạn ${diffD(today, e.nx!)} ngày`, lost: 0 });
    const acts = Object.values(e.acts || {}).filter((a): a is { t?: string; d?: string; res?: string } => !!a && iso(a.d)).sort((a, b) => String(b.d).localeCompare(String(a.d)));
    const m = (e.mtg || []).slice().sort((a, b) => String(b.d || "").localeCompare(String(a.d || "")))[0];
    const pic = e.pic != null ? String(e.pic) : c?.pic || "", bd = arr(e.bd), cs = arr(e.cs), ten = e.name || c?.name || k;
    rows.push({ k, ten, pic, bd, cs, I, cand: {
      k, ten, pic, bd: bd.join(", "), cs: cs.join(", "), tin_hieu: I.map((i) => `[${i.lv}] ${i.t}`),
      gmv30: x ? Math.round(x.g30) : 0, gmv30_truoc: x ? Math.round(x.g60) : 0, the_active30: x ? x.c30.size : 0, the_active30_truoc: x ? x.c60.size : 0, so_the: nCard,
      giao_dich_gan_nhat: x?.last || "", status: e.stt?.t ? String(e.stt.t).slice(0, 300) : "", next_step: e.ns ? `${e.ns}${e.nx ? " (" + e.nx + ")" : ""}` : "",
      lien_he_gan_nhat: acts[0] ? `${acts[0].d} ${acts[0].t || ""} ${acts[0].res || ""}`.trim() : "",
      meeting: m ? `${m.d}: ${[m.lap && "lý do ngừng " + m.lap, m.cond && "điều kiện quay lại " + m.cond, m.nx && "tiếp theo " + m.nx].filter(Boolean).join("; ")}`.slice(0, 400) : "",
    } });
  }
  const w = (lv: string) => (lv === "critical" ? 3e6 : lv === "high" ? 1e6 : 2e5);
  const score = (r: CritData["rows"][number]) => r.I.reduce((a, i) => a + w(i.lv) + (i.lost || 0), 0);
  rows.sort((a, b) => score(b) - score(a));
  const team = ((cfgR.data?.data as { team?: ({ name?: string } | string[])[] })?.team || []).map((t) => (Array.isArray(t) ? t[0] : t.name)).filter((x): x is string => !!x);
  return { rows, team };
}

/** Ứng viên cho một phạm vi: who = "" (cả đội) hoặc tên PIC (PIC chính / BD / CS) */
export const candsFor = (D: CritData, who: string) =>
  D.rows.filter((r) => !who || r.pic === who || r.bd.includes(who) || r.cs.includes(who)).slice(0, 60).map((r) => r.cand);

export { TEN_MO_HINH };
