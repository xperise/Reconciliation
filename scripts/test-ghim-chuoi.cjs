// Kiểm thử ghim chuỗi duyệt bảng kê vào lần chạy (cau-hinh.ts apDanhSachBuoc, SQL 90)
const path = require("path"), fs = require("fs");
const ts = (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })();
const dir = process.env.TMPDIR || require("os").tmpdir();
const out = path.join(dir, "ghim-chuoi-test.js");
const src = fs.readFileSync(path.join(__dirname, "../src/lib/tuan-thu/cau-hinh.ts"), "utf8");
fs.writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 1, target: 99 } }).outputText);
const T = require(out);
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };
const md = T.CAU_HINH_MAC_DINH;

// Ghim đúng chuỗi mặc định (dạng BuocCauHinh không có nhom): giữ song song demand / supply theo thuTu
let g = T.apDanhSachBuoc(md, md.buoc);
ok(g && g.buoc.length === 4, "ghim chuỗi mặc định: đủ 4 bước");
ok(g.buoc[1].nhom === 2 && g.buoc[2].nhom === 2 && g.buoc[3].nhom === 3, "bước không có nhom: nhom lấy theo thuTu (demand, supply song song)");
ok(g.roles === md.roles, "giữ role của tổ chức");

// Chuỗi riêng 2 bước
const rieng = [{ key: "ke_toan_duyet", nhom: 1, roleKey: "ke_toan", mode: "any", ketQua: ["duyet", "tra_ve"] }, { key: "ceo_duyet", nhom: 2, roleKey: "ceo", mode: "any", ketQua: ["duyet", "tra_ve"] }];
g = T.apDanhSachBuoc(md, rieng);
ok(g && g.buoc.length === 2 && g.buoc[1].roleKey === "ceo", "chuỗi riêng 2 bước áp được");
ok(g.buoc[0].yeuCauDuyet === true && g.buoc[0].chayKhi === "luon", "mặc định yêu cầu duyệt, chạy luôn");

// Không hợp lệ / trống
ok(T.apDanhSachBuoc(md, null) === null && T.apDanhSachBuoc(md, []) === null, "chưa ghim (trống / chưa chạy SQL 90): null → dùng chuỗi hiện hành");
ok(T.apDanhSachBuoc(md, [{ key: "x", nhom: 1, roleKey: "phong_da_xoa", mode: "any", ketQua: ["duyet"] }]) === null, "chuỗi ghim có role đã bị xoá: null → dùng chuỗi hiện hành");

// Ghim là bản chụp: đổi cấu hình sau đó không đổi chuỗi đã ghim
const ghim = JSON.parse(JSON.stringify(md.buoc));
const cauMoi = { ...md, buoc: rieng };
g = T.apDanhSachBuoc(cauMoi, ghim);
ok(g.buoc.length === 4, "đổi chuỗi hiện hành sau khi ghim: lần chạy vẫn theo chuỗi đã ghim");

console.log(fail ? `${fail} FAIL` : "ALL PASS");
process.exit(fail ? 1 : 0);
