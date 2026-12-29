/**
 * Gọi Uts MCP (nay tên Beautiful MCP) từ server — dùng chung cho Travel (hotel/flight_statement, có giá vốn cost_amount)
 * và Mobility (mobility_statement, GMV XPay). Giao thức MCP Streamable HTTP: POST JSON-RPC, trả JSON hoặc SSE.
 * Biến môi trường: UTS_MCP_URL (endpoint, vd https://…/mcp), UTS_MCP_TOKEN (gửi "Authorization: Bearer …", nếu có).
 * Chưa đặt UTS_MCP_URL → mcpBat() = false, nơi gọi dùng API cũ.
 */
export const MCP_URL_ENV = "UTS_MCP_URL";
export const mcpBat = () => !!process.env[MCP_URL_ENV];

let phien: { id: string | null; at: number } | null = null;
let soId = 1;

function docKetQua(text: string, id: number): any {
  const t = text.trim();
  if (t.startsWith("{") || t.startsWith("[")) return JSON.parse(t);
  // SSE: các dòng "data: {...}"; lấy thông điệp có id khớp
  let cuoi: any = null;
  for (const dong of t.split(/\r?\n/)) {
    if (!dong.startsWith("data:")) continue;
    try { const j = JSON.parse(dong.slice(5).trim()); if (j && (j.id === id || cuoi == null)) cuoi = j; if (j?.id === id) return j; } catch { /* bỏ */ }
  }
  if (cuoi) return cuoi;
  throw new Error("MCP trả về không đọc được");
}

async function gui(method: string, params: unknown, laThongBao = false): Promise<{ body: any; sid: string | null }> {
  const url = process.env[MCP_URL_ENV];
  if (!url) throw new Error(`Chưa cấu hình ${MCP_URL_ENV}`);
  const id = soId++;
  const h: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  if (process.env.UTS_MCP_TOKEN) h.Authorization = `Bearer ${process.env.UTS_MCP_TOKEN}`;
  if (phien?.id) h["Mcp-Session-Id"] = phien.id;
  const r = await fetch(url, { method: "POST", headers: h, cache: "no-store", signal: AbortSignal.timeout(60_000),
    body: JSON.stringify(laThongBao ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id, method, params }) });
  const sid = r.headers.get("mcp-session-id");
  if (r.status === 404 && phien?.id) { phien = null; throw Object.assign(new Error("phiên MCP hết hạn"), { het: true }); }
  if (!r.ok && !(laThongBao && r.status === 202)) throw new Error(`MCP HTTP ${r.status}${r.status === 401 || r.status === 403 ? " (sai hoặc thiếu UTS_MCP_TOKEN)" : ""}`);
  if (laThongBao) return { body: null, sid };
  const j = docKetQua(await r.text(), id);
  if (j?.error) throw new Error(`MCP lỗi: ${j.error.message || JSON.stringify(j.error).slice(0, 200)}`);
  return { body: j?.result, sid };
}

async function khoiTao() {
  if (phien && Date.now() - phien.at < 20 * 60_000) return;
  phien = null;
  const { sid } = await gui("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "xperise-dashboard", version: "1" } });
  phien = { id: sid, at: Date.now() };
  await gui("notifications/initialized", {}, true).catch(() => undefined);
}

/** Gọi một công cụ MCP, trả về object JSON công cụ trả (structuredContent hoặc text JSON). */
export async function goiCongCu(ten: string, args: Record<string, unknown>): Promise<any> {
  for (let lan = 0; lan < 2; lan++) {
    await khoiTao();
    try {
      const { body } = await gui("tools/call", { name: ten, arguments: args });
      if (body?.isError) throw new Error(`MCP ${ten}: ${(body.content || []).map((c: any) => c.text).join(" ").slice(0, 300)}`);
      if (body?.structuredContent) return body.structuredContent;
      const txt = (body?.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
      return JSON.parse(txt);
    } catch (e) { if ((e as { het?: boolean }).het && lan === 0) continue; throw e; }
  }
}

/** Lấy hết các trang (500 dòng/trang) của một công cụ bảng kê. */
export async function layHet(ten: string, args: Record<string, unknown>): Promise<any[]> {
  const out: any[] = [];
  for (let offset = 0, trang = 0; trang < 200; trang++) {
    const j = await goiCongCu(ten, { ...args, limit: 500, offset });
    out.push(...(Array.isArray(j?.rows) ? j.rows : []));
    if (!j?.truncated || j.next_offset == null || j.next_offset <= offset) break;
    offset = j.next_offset;
  }
  return out;
}
