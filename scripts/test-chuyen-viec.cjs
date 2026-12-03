// Kiểm thử chuyển việc của người đã nghỉ / ngưng (src/lib/tuan-thu/chuyen-viec.ts, SQL 92)
const path = require("path"), fs = require("fs");
const ts = (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })();
const dir = process.env.TMPDIR || require("os").tmpdir();
const out = path.join(dir, "chuyen-viec-test.js");
const src = fs.readFileSync(path.join(__dirname, "../src/lib/tuan-thu/chuyen-viec.ts"), "utf8");
fs.writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 1, target: 99 } }).outputText);
const T = require(out);
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };

const cap = [{ so: 1, loai: "nguoi", gia_tri: "A", cach: "any" }, { so: 2, loai: "phong", gia_tri: "A", cach: "all" }, { so: 3, loai: "nguoi", gia_tri: "B" }];
let r = T.thayNguoiTrongCap(cap, "A", "C");
ok(r.so === 1 && r.moi[0].gia_tri === "C" && r.moi[0].cach === "any", "thay người ở cấp người cụ thể, giữ các trường khác");
ok(r.moi[1].gia_tri === "A", "không đụng cấp phòng trùng chuỗi");
ok(cap[0].gia_tri === "A", "không sửa mảng gốc");
r = T.thayNguoiTrongCap(cap, "A", null);
ok(r.so === 1 && r.moi[0].gia_tri === "A", "den = null: chỉ đếm");
ok(T.thayNguoiTrongCap(null, "A", "C").so === 0, "chuỗi trống: 0");

const buoc = [{ key: "kt", nguoi: "A" }, { key: "ceo", nguoi: null }, { key: "d", nguoi: "A" }];
r = T.thayNguoiTrongBuoc(buoc, "A", "C");
ok(r.so === 2 && r.moi[0].nguoi === "C" && r.moi[2].nguoi === "C" && r.moi[1].nguoi === null, "thay người duyệt đích danh trong bước bảng kê");

const bo = T.boNguoiNgungKhoiBuoc(buoc, new Set(["A"]));
ok(bo[0].nguoi === null && bo[2].nguoi === null && bo[0].key === "kt", "bước chỉ định người ngưng → về cả phòng");
ok(T.boNguoiNgungKhoiBuoc(buoc, new Set()) === buoc, "không ai ngưng: giữ nguyên");

let h = T.nguoiDuyetHieuLuc(["A", "B"], new Set(["A"]), ["X"]);
ok(h.ds.length === 1 && h.ds[0] === "B" && !h.veAdmin, "phòng còn người hoạt động: bỏ người ngưng");
h = T.nguoiDuyetHieuLuc(["A"], new Set(["A"]), ["X", "A"]);
ok(h.veAdmin && h.ds.length === 1 && h.ds[0] === "X", "người duyệt đích danh đã ngưng → admin (bỏ admin cũng đang ngưng)");
h = T.nguoiDuyetHieuLuc([], new Set(), ["X"]);
ok(h.veAdmin && h.ds[0] === "X", "phòng không còn ai → admin");

let d = T.thayTrongDong({ id: 1, nguoi_loai: "nguoi", nguoi_gia_tri: "A", cap }, [{ ten: "cap", kieu: "cap" }, { ten: "nguoi_gia_tri", kieu: "nguoi_gia_tri" }], "A", "C");
ok(d.so === 2 && d.capNhat.nguoi_gia_tri === "C" && d.capNhat.cap[0].gia_tri === "C", "dòng chính sách: thay cả cấp và người áp dụng");
d = T.thayTrongDong({ nguoi_loai: "phong", nguoi_gia_tri: "A" }, [{ ten: "nguoi_gia_tri", kieu: "nguoi_gia_tri" }], "A", "C");
ok(d.so === 0, "nguoi_gia_tri loại phòng: không thay");
d = T.thayTrongDong({ nguoi: "A" }, [{ ten: "nguoi", kieu: "uuid" }], "A", null);
ok(d.so === 1 && Object.keys(d.capNhat).length === 0, "đếm không ghi");

console.log(fail ? `${fail} FAIL` : "ALL PASS");
process.exit(fail ? 1 : 0);
