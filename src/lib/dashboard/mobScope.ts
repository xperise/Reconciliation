// Dashboard Mobility — phạm vi xem theo người đăng nhập (chặn từ máy chủ).
// Lãnh đạo (danh sách "xem tất cả") thấy mọi khách; người khác chỉ thấy khách mà mình là
// PIC chính, PIC BD hoặc PIC CS. Tên người lấy từ Danh sách PIC (cfg/main.team, khớp theo email).
import { adminClient } from "@/lib/dashboard/server";

/** Luôn được xem tất cả (thêm người khác: cfg/main.xemTatCa hoặc env MOBILITY_ALL_EMAILS, phân tách bằng dấu phẩy) */
const ALL_DEFAULT = ["longle@xperise.com", "vanle@xperise.com", "dannyho@xperise.com", "khaivo@xperise.com"];   // Long, Vân, anh Dương, anh Khải

type Entry = { pic?: string | null; bd?: unknown; cs?: unknown; deleted?: string | null };
type TeamRow = { name?: string; email?: string } | [string, string, string?];
export type Scope = { all: true; email: string } | { all: false; email: string; name: string | null; keys: Set<string> };

let cache: { at: number; cfg: { team?: TeamRow[]; xemTatCa?: string[] }; crm: Record<string, Entry>; custPic: Record<string, string>; merge: Record<string, string> } | null = null;
let loading: Promise<void> | null = null;

async function load(force = false) {
  if (!force && cache && Date.now() - cache.at < 30_000) return;
  if (loading) return loading;
  loading = (async () => {
    const sb = adminClient();
    const [cfgR, stR] = await Promise.all([
      sb.from("mob_db").select("data").eq("path", "cfg/main").maybeSingle(),
      sb.from("mob_state").select("customers:data->customers, merge:data->merge").eq("id", "main").maybeSingle(),
    ]);
    if (cfgR.error) throw new Error(cfgR.error.message);
    if (stR.error) throw new Error(stR.error.message);
    const crm: Record<string, Entry> = {};
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("mob_db").select("data").eq("col", "crm").range(from, from + 999);
      if (error) throw new Error(error.message);
      (data || []).forEach((r: { data: Record<string, Entry> }) => Object.assign(crm, r.data || {}));
      if (!data || data.length < 1000) break;
    }
    const custPic: Record<string, string> = {};
    const st = (stR.data || {}) as { customers?: unknown[][]; merge?: Record<string, string> };
    (st.customers || []).forEach((c) => { if (c && c[0]) custPic[String(c[0])] = String(c[2] || ""); });
    cache = { at: Date.now(), cfg: (cfgR.data?.data || {}) as { team?: TeamRow[]; xemTatCa?: string[] }, crm, custPic, merge: st.merge || {} };
  })().finally(() => { loading = null; });
  return loading;
}

/** Gọi sau khi ghi crm / cfg để lần đọc sau tính lại ngay */
export function invalidateScope() { if (cache) cache.at = 0; }

const arr = (v: unknown) => (Array.isArray(v) ? v.map(String) : v ? String(v).split(/\s*[,;/]\s*/) : []).filter(Boolean);
export const allEmails = (cfg: { xemTatCa?: string[] }) =>
  [...ALL_DEFAULT, ...(process.env.MOBILITY_ALL_EMAILS || "").split(","), ...(cfg.xemTatCa || [])].map((x) => String(x).trim().toLowerCase()).filter(Boolean);

export async function mobScope(email: string): Promise<Scope> {
  const e = String(email || "").toLowerCase();
  await load();
  const c = cache!;
  if (allEmails(c.cfg).includes(e)) return { all: true, email: e };
  const t = (c.cfg.team || []).map((r) => (Array.isArray(r) ? { name: r[0], email: r[2] } : r)).find((r) => String(r.email || "").toLowerCase() === e);
  const name = t?.name ? String(t.name) : null;
  const keys = new Set<string>();
  if (name) {
    for (const [k, en] of Object.entries(c.crm)) {
      if (!en) continue;
      const pic = en.pic != null ? String(en.pic) : c.custPic[k] || "";
      if (pic === name || arr(en.bd).includes(name) || arr(en.cs).includes(name)) keys.add(k);
    }
    for (const [k, p] of Object.entries(c.custPic)) if (!(k in c.crm) && p === name) keys.add(k);
    for (const [from, to] of Object.entries(c.merge)) if (keys.has(to)) keys.add(from);
  }
  return { all: false, email: e, name, keys };
}

/** Khách đã có trong crm chưa (để cho phép người bị giới hạn tạo khách mới) */
export async function crmHas(k: string) { await load(); return k in cache!.crm; }

const own = (s: Scope, k: unknown) => s.all || s.keys.has(String(k));

/** Lọc số liệu mob_state cho người bị giới hạn: chỉ giữ dòng của khách mình */
export function filterState(data: Record<string, unknown> | null, s: Scope) {
  if (!data || s.all) return data;
  const d: Record<string, unknown> = { ...data };
  const rows = (v: unknown, i = 0) => (Array.isArray(v) ? v.filter((r) => Array.isArray(r) && own(s, r[i])) : v);
  const keyed = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => own(s, k))) : v);
  d.tx = rows(d.tx, 2);
  d.customers = rows(d.customers, 0);
  if (d.book && typeof d.book === "object") d.book = { ...(d.book as object), rows: rows((d.book as { rows?: unknown }).rows, 0) };
  if (d.crm0 && typeof d.crm0 === "object") { const c0 = d.crm0 as { rows?: unknown; acts?: unknown }; d.crm0 = { ...c0, rows: keyed(c0.rows), acts: rows(c0.acts, 0) }; }
  d.cs = keyed(d.cs);
  d.newco = keyed(d.newco);
  if (d.alias && typeof d.alias === "object") d.alias = Object.fromEntries(Object.entries(d.alias as Record<string, string>).filter(([, k]) => own(s, k)));
  return d;
}

/** Lọc một tài liệu crm/bXX (đối tượng theo mã khách) */
export function filterCrm(data: unknown, s: Scope) {
  if (s.all || !data || typeof data !== "object") return data;
  return Object.fromEntries(Object.entries(data as Record<string, unknown>).filter(([k]) => s.keys.has(k)));
}

/** Nhóm tài liệu người bị giới hạn được đọc nguyên vẹn; nhóm khác (export, bak, mcc…) bị chặn */
export const OPEN_COLS = ["cfg"];
