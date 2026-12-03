// Kiểm thử thông tin chung + đối chiếu khi review hợp đồng mới (src/lib/tuan-thu/thong-tin-chung.ts, SQL 94)
const path = require("path"), fs = require("fs");
const ts = (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })();
const dir = process.env.TMPDIR || require("os").tmpdir();
const out = path.join(dir, "thong-tin-chung-test.js");
const src = fs.readFileSync(path.join(__dirname, "../src/lib/tuan-thu/thong-tin-chung.ts"), "utf8");
fs.writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 1, target: 99 } }).outputText);
const T = require(out);
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };

const tsHd = { ben_ban: { ten: "Công ty UTS", mst: "0317855759", dia_chi: "35 Nguyễn Huệ" }, tai_khoan: { so: "1068 273 979", ngan_hang: "VCB" }, han_muc_thang: 3000000 };
ok(T.layTheoDuong(tsHd, "ben_ban.mst") === "0317855759", "lấy theo đường dẫn");
ok(T.layTheoDuong(tsHd, "x.y.z") === undefined, "đường dẫn không có: undefined");
const moi = T.datTheoDuong(tsHd, "ben_ban.mst", "999");
ok(moi.ben_ban.mst === "999" && moi.ben_ban.ten === "Công ty UTS" && tsHd.ben_ban.mst === "0317855759", "đặt theo đường dẫn: giữ trường khác, không sửa gốc");
ok(T.datTheoDuong({}, "a.b", 1).a.b === 1, "đặt vào nhánh chưa có");
ok(T.giongNhau("1068273979", "1068 273 979") && T.giongNhau("0317-855-759", "0317855759"), "số TK / MST viết khác kiểu vẫn khớp");
ok(T.giongNhau(3000000, "3000000"), "số và chuỗi số khớp");
ok(!T.giongNhau("VCB", "BIDV"), "khác thì khác");
ok(T.duongDanHopLe("ben_ban.mst") && !T.duongDanHopLe("Ben ban") && !T.duongDanHopLe("a..b"), "kiểm đường dẫn");

const chung = [
  { duong_dan: "ben_ban.mst", ten: "MST", gia_tri: "0317855759" },
  { duong_dan: "tai_khoan.so", ten: "Số TK", gia_tri: "1068273979" },
  { duong_dan: "tai_khoan.ngan_hang", ten: "Ngân hàng", gia_tri: "Vietcombank" },
  { duong_dan: "ben_ban.dien_thoai", ten: "ĐT", gia_tri: "" },
];
let d = T.doiChieu(tsHd, chung, {});
ok(d.length === 3, "trường chung trống không đối chiếu");
ok(!d[0].khac && !d[1].khac, "trùng (kể cả khác cách viết) → kế thừa");
ok(d[2].khac && d[2].chuaXuLy, "khác → chưa xử lý xung đột");
d = T.doiChieu(tsHd, chung, { "tai_khoan.ngan_hang": { chon: "rieng", gia_tri_hop_dong: "VCB" } });
ok(d[2].khac && !d[2].chuaXuLy && d[2].chon.chon === "rieng", "đã chọn giữ riêng → đã xử lý");
d = T.doiChieu({ ...tsHd, tai_khoan: { so: "1", ngan_hang: "BIDV" } }, chung, { "tai_khoan.ngan_hang": { chon: "rieng", gia_tri_hop_dong: "VCB" } });
ok(d[2].chuaXuLy && d[2].chon === null, "giá trị hợp đồng đổi sau khi chọn → chọn lại");
d = T.doiChieu({ ...tsHd, tai_khoan: { so: "1068273979", ngan_hang: "Vietcombank" } }, chung, { "tai_khoan.ngan_hang": { chon: "chung" } });
ok(!d[2].khac && d[2].chon.chon === "chung", "đã dùng giá trị chung → khớp");

const ds = [tsHd, { ben_ban: { mst: "0317855759" } }, { ben_ban: { mst: "111" } }, {}];
const g = T.giaTriPhoBien(ds, "ben_ban.mst");
ok(g.gia_tri === "0317855759" && g.so === 2, "gợi ý giá trị phổ biến nhất");
ok(T.giaTriPhoBien([{}, {}], "ben_ban.mst") === null, "không ai có giá trị: không gợi ý");
ok(T.demCungGiaTri(ds, "tai_khoan.ngan_hang", "vcb") === 1 && T.demCungGiaTri(ds, "x", "") === 0, "đếm khách cùng giá trị riêng");

console.log(fail ? `${fail} FAIL` : "ALL PASS");
process.exit(fail ? 1 : 0);
