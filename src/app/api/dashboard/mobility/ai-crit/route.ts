import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { adminClient, guard } from "@/lib/dashboard/server";
import { errMsg, fail } from "@/lib/dashboard/mobility";
import { mobScope } from "@/lib/dashboard/mobScope";
import { goiMoHinh, TEN_MO_HINH } from "@/lib/uts/ai-provider";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** "Việc critical hôm nay" ở Dashboard tiến độ.
 *  Trang tính sẵn tín hiệu rủi ro của từng khách (GMV 30 ngày so với 30 ngày trước, số thẻ active, next step quá hạn, việc meeting chưa xong)
 *  trên đúng phạm vi người đó được xem, gửi tối đa 60 khách nặng nhất. AI chọn 10–20 việc, viết hành động cụ thể và hạn xử lý.
 *  Kết quả lưu theo người + ngày (mob_db aicrit/<băm email>-<ngày>[-<PIC>]) để cả ngày mở lại không phải gọi AI. */

type Cand = { k: string; ten: string; pic?: string; tin_hieu: string[]; diem: number; [x: string]: unknown };
type Viec = { k: string; muc: "critical" | "high" | "normal"; viec: string; ly_do: string; han_ngay: number; nguoi?: string };

const docId = (email: string, day: string, who: string) =>
  "aicrit/" + createHash("sha1").update(email.toLowerCase()).digest("hex").slice(0, 16) + "-" + day.replace(/-/g, "") + (who ? "-" + createHash("sha1").update(who).digest("hex").slice(0, 8) : "");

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
            han_ngay: { type: "integer", description: "số ngày phải xong kể từ hôm nay: critical 2, high 5, normal 7 (được rút ngắn nếu dữ liệu có hạn sớm hơn)" },
            nguoi: { type: "string", description: "người nên làm (PIC chính / BD / CS trong dữ liệu)" },
          },
          required: ["k", "muc", "viec", "ly_do", "han_ngay"],
        },
      },
    },
    required: ["viec"],
  },
};

const SYSTEM = (today: string) => `Bạn là trợ lý quản lý khách hàng XPAY (thẻ taxi doanh nghiệp) của Xperise. Hôm nay ${today}.
Từ danh sách khách kèm tín hiệu rủi ro, chọn 10–20 việc quan trọng nhất cần làm hôm nay, ưu tiên khách bị giảm doanh thu mạnh (số tiền mất lớn) hoặc ít thẻ active hơn.
- Mỗi khách tối đa 1 việc. Đủ 10 việc nếu có đủ khách, không quá 20.
- Hành động phải cụ thể, làm được ngay: gọi ai / hỏi gì / gửi gì / hẹn gì. Dựa vào status gần nhất, meeting, next step nếu có.
- Lý do dẫn đúng số liệu được đưa (GMV, số thẻ, ngày). Không bịa số, không bịa tên người liên hệ.
- Mức: critical = mất doanh thu lớn hoặc khách gần như ngừng; high = giảm rõ; normal = cần theo dõi.
- Viết tiếng Việt, ngắn gọn. Không ghi số điện thoại, email hay số thẻ.
Gọi công cụ ghi_danh_sach một lần.`;

async function auth(req: Request) {
  const g = await guard(false, "m");
  if ("error" in g) return { err: fail(g.error, g.status) };
  return { g, sc: await mobScope(g.user.email) };
}

export async function GET(req: Request) {
  try {
    const a = await auth(req); if ("err" in a) return a.err;
    const q = new URL(req.url).searchParams, day = String(q.get("day") || ""), who = String(q.get("who") || "").slice(0, 60);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("Ngày không hợp lệ", 400);
    const { data, error } = await adminClient().from("mob_db").select("data,updated_at").eq("path", docId(a.g.user.email, day, who)).maybeSingle();
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, data: data?.data ?? null, ts: data?.updated_at ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return fail(errMsg(e), 500); }
}

export async function POST(req: Request) {
  try {
    const a = await auth(req); if ("err" in a) return a.err;
    const b = (await req.json().catch(() => ({}))) as { day?: string; who?: string; cands?: Cand[] };
    const day = String(b.day || ""), who = String(b.who || "").slice(0, 60);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("Ngày không hợp lệ", 400);
    let cands = (Array.isArray(b.cands) ? b.cands : []).filter((c) => c && typeof c.k === "string").slice(0, 60);
    const sc = a.sc; if (!sc.all) { const ks = sc.keys; cands = cands.filter((c) => ks.has(c.k)); }   // người bị giới hạn chỉ phân tích khách của mình
    if (!cands.length) return fail("Không có khách nào có tín hiệu giảm để phân tích", 400, "empty");
    const body = JSON.stringify(cands);
    if (body.length > 120_000) return fail("Dữ liệu gửi lên quá lớn", 413);
    const r = await goiMoHinh({
      system: SYSTEM(day), max_tokens: 4000, tools: [TOOL], tool_choice: { type: "tool", name: TOOL.name },
      messages: [{ role: "user", content: `Danh sách khách có tín hiệu rủi ro (đã xếp theo mức nặng, tiền theo đồng):\n${body}` }],
    });
    const use = (r.content || []).find((x: { type?: string }) => x.type === "tool_use") as { input?: { tom_tat?: string; viec?: Viec[] } } | undefined;
    const ok = new Set(cands.map((c) => c.k)), seen = new Set<string>();
    const viec = (use?.input?.viec || []).filter((v) => v && ok.has(v.k) && !seen.has(v.k) && seen.add(v.k)).slice(0, 20).map((v) => ({
      k: v.k, muc: ["critical", "high", "normal"].includes(v.muc) ? v.muc : "high",
      viec: String(v.viec || "").slice(0, 200), ly_do: String(v.ly_do || "").slice(0, 300),
      han_ngay: Math.max(0, Math.min(30, Math.round(Number(v.han_ngay) || 5))), nguoi: v.nguoi ? String(v.nguoi).slice(0, 60) : undefined,
    }));
    if (!viec.length) return fail("AI chưa trả về được danh sách, thử lại sau", 502);
    const data = { day, who, tom_tat: String(use?.input?.tom_tat || "").slice(0, 500), viec, n: cands.length, model: TEN_MO_HINH(), by: a.g.user.email, at: new Date().toISOString() };
    const { error } = await adminClient().from("mob_db").upsert({ path: docId(a.g.user.email, day, who), col: "aicrit", data, updated_by: a.g.user.email, updated_at: new Date().toISOString() }, { onConflict: "path" });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return fail(errMsg(e), 500); }
}
