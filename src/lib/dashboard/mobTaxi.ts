import { tokenAdmin, xoaTokenAdmin } from "@/lib/tuan-thu/admin-session";
import { danhSachCongTyAdmin } from "@/lib/tuan-thu/corporate-api";

/**
 * Giao dịch taxi XPAY lấy thẳng từ Card Core (thay cho upload bảng kê Excel mỗi ngày).
 * Nguồn: tài liệu "API dùng trong 4 trang Statement" — trang /statement/taxi:
 *   GET {UTS_CARD_CORE_API_URL}/ops/reports/transactions?product_type=taxi_trip&from&to&cursor&limit
 *   from/to ISO 8601 theo captured_at; trả { corporate, data: Row[], next_cursor }; số tiền dạng chuỗi.
 * Token: phiên dịch vụ admin (giống Tuân thủ), gửi thẳng trong Authorization, không có Bearer.
 * Tên công ty: Card Core chỉ trả corporate_id → tra tên ở Corporate API (UTS_CORPORATE_API_URL).
 */
export const CARD_CORE_ENV = "UTS_CARD_CORE_API_URL";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v).trim());

let tenCache: { at: number; map: Record<string, string> } | null = null;
async function tenCongTy(): Promise<Record<string, string>> {
  if (tenCache && Date.now() - tenCache.at < 3600_000) return tenCache.map;
  const map: Record<string, string> = {};
  for (const c of await danhSachCongTyAdmin("")) if (c.corporate_id) map[c.corporate_id] = c.ten || c.ten_hien_thi || "";
  tenCache = { at: Date.now(), map };
  return map;
}

/** dd/mm/yyyy HH:MM:SS theo giờ Việt Nam (đúng dạng cột "Ngày giao dịch" của file Excel) */
function vnTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  const d = new Date(t + 7 * 3600e3), p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}
const dmy = (ymd: string) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd.split("-").reverse().join("/") : ymd);

async function goi(url: string): Promise<{ data: Row[]; next_cursor?: string | null; corporate?: Row | null }> {
  for (let lan = 0; lan < 2; lan++) {
    const token = await tokenAdmin();
    const r = await fetch(url, { headers: { Authorization: token }, signal: AbortSignal.timeout(30_000), cache: "no-store" });
    if (r.status === 401 && lan === 0) { xoaTokenAdmin(); continue; }
    if (!r.ok) throw new Error(`Card Core trả HTTP ${r.status}${r.status === 401 || r.status === 403 ? " (tài khoản dịch vụ chưa có quyền xem giao dịch thẻ)" : ""}`);
    return (await r.json()) as { data: Row[]; next_cursor?: string | null };
  }
  throw new Error("Card Core từ chối token");
}

/** Mã có thể là "Số giao dịch" của file Excel — trình duyệt tự chọn trường khớp với dữ liệu cũ. */
export const ID_FIELDS = ["capture_external_ref", "external_ref", "auth_external_ref", "booking_ref", "capture_id"] as const;

/**
 * Lấy mọi giao dịch taxi có captured_at trong [from, to] (YYYY-MM-DD, giờ VN, trọn ngày),
 * đổi sang đúng tên cột file Excel để dashboard xử lý chung một đường với upload tay.
 */
export async function layGiaoDichTaxi(from: string, to: string) {
  const base = process.env[CARD_CORE_ENV];
  if (!base) throw new Error(`Chưa cấu hình ${CARD_CORE_ENV} (địa chỉ Card Core) trên Vercel.`);
  const q0 = new URLSearchParams({ product_type: "taxi_trip", from: `${from}T00:00:00+07:00`, to: `${to}T23:59:59.999+07:00`, limit: "200" });
  const raw: Row[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  for (let trang = 0; trang < 500; trang++) {
    const q = new URLSearchParams(q0);
    if (cursor) q.set("cursor", cursor);
    const j = await goi(`${base.replace(/\/$/, "")}/ops/reports/transactions?${q}`);
    raw.push(...(Array.isArray(j.data) ? j.data : []));
    const nx = j.next_cursor ? String(j.next_cursor) : null;
    if (!nx || seen.has(nx)) break;   // hết trang, hoặc cursor lặp lại → dừng
    seen.add(nx); cursor = nx;
  }
  let ten: Record<string, string> = {}, loiTen = "";
  try { ten = await tenCongTy(); } catch (e) { loiTen = e instanceof Error ? e.message : String(e); }
  const rows = raw.filter((r) => s(r.product_type || "taxi_trip") === "taxi_trip").map((r) => {
    const cid = s(r.corporate_id);
    return {
      ids: Object.fromEntries(ID_FIELDS.map((f) => [f, s(r[f])])),
      "Số tiền": s(r.net_amount || r.amount),
      "Ngày đi thực tế": dmy(s(r.service_date)),
      "Ngày giao dịch": vnTime(s(r.captured_at)),
      "Đơn vị phát sinh": s(r.merchant_name),
      "Công ty": ten[cid] || "",
      corporate_id: cid,
      "Số thẻ": s(r.pan_last4 || r.pan_masked),
      "Mã NV": s(r.driver_staff_code),
      "BS Xe": s(r.plate_number),
      "Tên in trên Thẻ": s(r.card_display_name),
      "Điểm đón/Ghi chú": s(r.pickup_location),
      "Điểm trả": s(r.destination),
      "Khoảng cách (km)": s(r.distance_km),
    };
  });
  return { rows, loiTen };
}
