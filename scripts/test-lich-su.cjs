// Kiểm thử lõi lịch sử thay đổi: so sánh JSON, phiên bản tham số, audit (lich-su.ts)
const path = require("path"), fs = require("fs");
const ts = (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })();
const out = path.join(require("os").tmpdir(), "lich-su-test.js");
fs.writeFileSync(out, ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/lib/tuan-thu/lich-su.ts"), "utf8"), { compilerOptions: { module: 1, target: 99 } }).outputText);
const L = require(out);
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };

let k = L.soSanhJson({ a: 1, b: { c: 2, d: 3 } }, { a: 1, b: { c: 5 }, e: "x" });
ok(k.length === 3, "3 trường khác: đổi, bỏ, thêm");
ok(k.find((x) => x.duong_dan === "b.c").cu === 2 && k.find((x) => x.duong_dan === "b.c").moi === 5, "đổi b.c 2 → 5");
ok(k.find((x) => x.duong_dan === "b.d").moi === null, "bỏ b.d → sau là null");
ok(k.find((x) => x.duong_dan === "e").cu === null, "thêm e → trước là null");
ok(L.soSanhJson({ a: [1, 2] }, { a: [1, 2] }).length === 0, "mảng giá trị đơn giống nhau: không khác");
ok(L.soSanhJson({ a: [1, 2] }, { a: [1, 3] }).length === 1, "mảng giá trị đơn đổi: một dòng");
k = L.soSanhJson({ bac: [{ tu: 1, ty: 0.01 }] }, { bac: [{ tu: 1, ty: 0.02 }, { tu: 5, ty: 0.03 }] });
ok(k.some((x) => x.duong_dan === "bac[0].ty") && k.some((x) => x.duong_dan === "bac[1].tu"), "mảng đối tượng: so theo từng phần tử");
ok(L.soSanhJson("a", "b").length === 1 && L.soSanhJson("a", "a").length === 0, "giá trị đơn");
ok(L.soSanhJson(null, { x: 1 })[0].duong_dan === "x", "từ rỗng");

const pb = L.lichSuPhienBan([{ phien_ban: 2, tham_so: { phi: 20 }, created_at: "2026-02" }, { phien_ban: 1, tham_so: { phi: 10, vat: 0.08 }, created_at: "2026-01" }]);
ok(pb.length === 2 && pb[0].khac.length === 2, "v1 so với rỗng: 2 trường");
ok(pb[1].khac.length === 2 && pb[1].khac.find((x) => x.duong_dan === "phi").cu === 10, "v2 so với v1: đổi phí, bỏ vat");

const a = L.tuAudit({ created_at: "2026-03", action: "tuan_thu.sua_quy_tac", entity: "tt_quy_tac", actor_email: "a@x", before_data: { noi_dung: "A", gia_tri: "1" }, after_data: { noi_dung: "B", gia_tri: "1" } });
ok(a.loai === "quy_tac" && a.tieuDe === "Sửa quy tắc trực tiếp" && a.khac.length === 1, "audit sửa quy tắc: một trường đổi");
ok(L.tuAudit({ created_at: "x", action: "tuan_thu.kich_hoat_hop_dong", entity: "tt_hop_dong", actor_email: null, before_data: null, after_data: null }).khac.length === 0, "audit không có dữ liệu: không chi tiết");
ok(L.tenHanhDong("tuan_thu.abc_xyz") === "abc xyz", "hành động lạ: bỏ tiền tố");

const g = L.gopLichSu([{ luc: "2026-01" }], [{ luc: "2026-03" }, { luc: "" }]);
ok(g[0].luc === "2026-03" && g[2].luc === "", "gộp: mới nhất trước, không thời điểm xuống cuối");
ok(L.hienGiaTri(null) === "—" && L.hienGiaTri(true) === "Có" && L.hienGiaTri(1500000) === (1500000).toLocaleString("vi-VN"), "hiển thị giá trị");

console.log(fail ? `\n${fail} lỗi` : "\nALL PASS");
process.exit(fail ? 1 : 0);
