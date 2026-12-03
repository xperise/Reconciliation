// Kiểm thử ghép đề xuất theo luật với kết luận agent AI rà soát (de-xuat.ts)
const path = require("path"), fs = require("fs"), os = require("os");
const ts = (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dx-"));
const tr = (f, o) => fs.writeFileSync(path.join(dir, o), ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/lib/tuan-thu", f), "utf8"), { compilerOptions: { module: 1, target: 99 } }).outputText);
tr("cau-hinh.ts", "cau-hinh.js"); tr("de-xuat.ts", "de-xuat.js");
const D = require(path.join(dir, "de-xuat.js"));
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };

ok(D.docKetLuanAI("ĐỀ XUẤT DUYỆT\n- ổn") === "duyet", "ĐỀ XUẤT DUYỆT");
ok(D.docKetLuanAI("**ĐỀ XUẤT TRẢ VỀ**\n- thiếu giải trình") === "tra_ve", "ĐỀ XUẤT TRẢ VỀ có markdown");
ok(D.docKetLuanAI("\n\nKHÔNG CẦN CHẶN\n") === "duyet", "KHÔNG CẦN CHẶN (dòng trống đầu)");
ok(D.docKetLuanAI("NÊN CHẶN") === "chan", "NÊN CHẶN");
ok(D.docKetLuanAI("Nên trả về kế toán") === "tra_ve", "chữ thường: nên trả về kế toán");
ok(D.docKetLuanAI("Đề xuất duyệt".normalize("NFD")) === "duyet", "chuỗi NFD vẫn đọc được");
ok(D.docKetLuanAI("Tôi nghĩ là ổn") === null, "không rõ: null");
ok(D.docKetLuanAI(null) === null, "rỗng: null");

const luatDuyet = { ket_luan: "duyet", ly_do: [], luu_y: [] };
const luatTraVe = { ket_luan: "tra_ve", ly_do: ["thiếu"], luu_y: [] };
let k = D.ketHopDeXuat(luatDuyet, null);
ok(k.ai === null && k.lech === false, "không có AI: không lệch");
k = D.ketHopDeXuat(luatDuyet, { noi_dung: "ĐỀ XUẤT TRẢ VỀ\n- a" });
ok(k.lech === true && k.ket_luan === "duyet", "AI trả về khi luật duyệt: lệch, luật giữ nguyên");
k = D.ketHopDeXuat(luatTraVe, { noi_dung: "ĐỀ XUẤT DUYỆT" });
ok(k.lech === true, "AI duyệt khi luật trả về: lệch");
k = D.ketHopDeXuat(luatTraVe, { noi_dung: "NÊN CHẶN" });
ok(k.lech === false, "AI chặn khi luật trả về: không lệch");
k = D.ketHopDeXuat(luatDuyet, { noi_dung: "lan man" });
ok(k.lech === false && k.ai.ket_luan === null, "AI không rõ kết luận: không tính lệch");
ok(/Agent AI: trả về \(lệch với luật\)/.test(D.textDeXuat(D.ketHopDeXuat(luatDuyet, { noi_dung: "ĐỀ XUẤT TRẢ VỀ" }))), "text lưu kèm kết luận AI");
ok(D.textDeXuat(luatDuyet) === "Đề xuất DUYỆT", "text cũ không đổi khi không có AI");

console.log(fail ? `\n${fail} lỗi` : "\nALL PASS");
process.exit(fail ? 1 : 0);
