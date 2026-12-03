// Kiểm thử chuỗi duyệt đổi tham số: khách riêng thắng mặc định, ghim chuỗi, cấp chỉ nhận thông tin (chuoi-tham-so.ts)
const path = require("path"), fs = require("fs");
const ts = (() => { try { return require("typescript"); } catch { return (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(); } })();
const dir = process.env.TMPDIR || require("os").tmpdir();
const out = path.join(dir, "chuoi-tham-so-test.js");
const src = fs.readFileSync(path.join(__dirname, "../src/lib/tuan-thu/chuoi-tham-so.ts"), "utf8");
fs.writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 1, target: 99 } }).outputText);
const T = require(out);
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };

const capKT = { so: 1, loai: "phong", gia_tri: "ke_toan", cach: "any", can: true };
const capCEO = { so: 2, loai: "nguoi", gia_tri: "u-ceo", cach: "any", can: true };
const md = { loai: "dieu_khoan_tien", can_duyet: true, cap: [capKT] };

// Chọn chuỗi
let c = T.chonChuoiThamSo(md, [], "hd1", "dieu_khoan_tien");
ok(c.nguon === "mac_dinh" && c.cap.length === 1 && c.canDuyet, "không có dòng riêng: dùng mặc định");
c = T.chonChuoiThamSo(md, [{ hop_dong_id: "hd1", loai: "dieu_khoan_tien", can_duyet: true, cap: [capCEO, capKT] }], "hd1", "dieu_khoan_tien");
ok(c.nguon === "khach" && c.cap.length === 2, "khách riêng thắng mặc định");
ok(c.cap[0].gia_tri === "ke_toan" && c.cap[0].so === 1 && c.cap[1].so === 2, "cấp được sắp và đánh số lại");
c = T.chonChuoiThamSo(md, [{ hop_dong_id: "hd2", loai: "dieu_khoan_tien", can_duyet: false, cap: [] }], "hd1", "dieu_khoan_tien");
ok(c.nguon === "mac_dinh", "dòng riêng của khách khác không áp dụng");
c = T.chonChuoiThamSo(md, [{ hop_dong_id: "hd1", loai: "mo_ta", can_duyet: false, cap: [] }], "hd1", "dieu_khoan_tien");
ok(c.nguon === "mac_dinh", "dòng riêng của loại khác không áp dụng");
c = T.chonChuoiThamSo(md, [{ hop_dong_id: "hd1", loai: "dieu_khoan_tien", can_duyet: false, cap: [] }], "hd1", "dieu_khoan_tien");
ok(c.nguon === "khach" && c.canDuyet === false, "khách riêng có thể bỏ duyệt");
c = T.chonChuoiThamSo(null, [], "hd1", "x");
ok(c.canDuyet === true && c.cap.length === 0, "không cấu hình gì: cần duyệt, đường cũ theo phòng");
c = T.chonChuoiThamSo({ loai: "x", cap: [{ so: 1, loai: "phong", gia_tri: "", cach: "any" }] }, [], "hd1", "x");
ok(c.cap.length === 0, "cấp chưa chọn người bị bỏ");

// Cấp chỉ nhận thông tin
ok(T.capCho({ ...capKT, can: false }).che_do === "nhan_thong_tin", "can=false → chỉ nhận thông tin");
ok(T.capCho({ ...capKT }).che_do === "can_duyet", "can=true → cần duyệt");
ok(T.capCho({ so: 1, loai: "phong", gia_tri: "x", cach: "all" }).che_do === "can_duyet", "thiếu can → cần duyệt");
const chuoi = [{ ...capKT, can: false }, capCEO, { so: 3, loai: "phong", gia_tri: "demand", cach: "all", can: false }];
let t = T.capCanDuyetTiep(chuoi, 1);
ok(t.cap && t.cap.so === 2 && t.chiBaoTin.length === 1 && t.chiBaoTin[0].so === 1, "bỏ qua cấp 1 chỉ báo tin, dừng ở cấp 2");
t = T.capCanDuyetTiep(chuoi, 3);
ok(t.cap === null && t.chiBaoTin.length === 1, "sau cấp 2 chỉ còn cấp báo tin: có hiệu lực");
t = T.capCanDuyetTiep([{ ...capKT, can: false }], 1);
ok(t.cap === null, "mọi cấp chỉ báo tin: có hiệu lực ngay");

// Ghim
ok(T.chuoiCuaDeXuat({ chuoi: [capCEO] }, [capKT])[0].gia_tri === "u-ceo", "đề xuất có chuỗi ghim: dùng bản ghim");
ok(T.chuoiCuaDeXuat({ chuoi: null }, [capKT])[0].gia_tri === "ke_toan", "đề xuất cũ: dùng mặc định của loại");
ok(T.chuoiCuaDeXuat({}, null).length === 0, "không có gì: chuỗi rỗng");

console.log(fail ? `\n${fail} lỗi` : "\nTất cả OK");
process.exit(fail ? 1 : 0);
