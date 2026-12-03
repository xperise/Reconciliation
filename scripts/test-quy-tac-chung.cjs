// Kiểm thử quy tắc chung: so nội dung, kế thừa khi có hợp đồng mới, áp bản chung mới, gợi ý nâng lên chung (quy-tac-chung.ts)
const path = require("path"), fs = require("fs");
const ts = (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })();
const dir = process.env.TMPDIR || require("os").tmpdir();
const out = path.join(dir, "quy-tac-chung-test.js");
const src = fs.readFileSync(path.join(__dirname, "../src/lib/tuan-thu/quy-tac-chung.ts"), "utf8");
fs.writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 1, target: 99 } }).outputText);
const T = require(out);
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };
const L = "2026-12-03T00:00:00Z";

// So nội dung
ok(T.soSanhQuyTac({ noi_dung: "Gửi bảng kê trước ngày 5", gia_tri: "5" }, { noi_dung: "gửi  bảng kê trước ngày 5.", gia_tri: " 5 " }) === "trung", "khác dấu câu, hoa thường, khoảng trắng: trùng");
ok(T.soSanhQuyTac({ noi_dung: "Gửi bảng kê trước ngày 5 hằng tháng", gia_tri: "5" }, { noi_dung: "Gửi bảng kê trước ngày 5 mỗi tháng", gia_tri: "5" }) === "gan", "chữ gần giống, cùng giá trị: gần giống");
ok(T.soSanhQuyTac({ noi_dung: "Gửi bảng kê trước ngày 5", gia_tri: "5" }, { noi_dung: "Gửi bảng kê trước ngày 5", gia_tri: "10" }) === "khac", "khác giá trị: khác");
ok(T.soSanhQuyTac({ noi_dung: "Kiểm MST bên mua", gia_tri: null }, { noi_dung: "Phí vé nội địa", gia_tri: "" }) === "khac", "nội dung khác hẳn: khác");
ok(T.chuanHoa("Đơn giá ĐÃ gồm VAT") === "don gia da gom vat", "chuẩn hoá bỏ dấu và đ");

// Hợp đồng mới kế thừa
const chung = [
  { id: "c1", ma: "KT-01", phong_ban: "ke_toan", noi_dung: "Gửi bảng kê trước ngày 5", gia_tri: "5", phien_ban: 2 },
  { id: "c2", ma: "KT-02", phong_ban: "ke_toan", noi_dung: "Kiểm MST bên mua", gia_tri: null, phien_ban: 1 },
  { id: "c3", ma: "DM-01", phong_ban: "demand", noi_dung: "Hạn mức tháng", gia_tri: "100.000.000", phien_ban: 1 },
];
const agent = [
  { ma: "KT-01", phong_ban: "ke_toan", noi_dung: "gửi bảng kê trước ngày 5", gia_tri: "5", can_cu: "Điều 4" },
  { ma: "DM-01", phong_ban: "demand", noi_dung: "Hạn mức tháng", gia_tri: "200.000.000" },
  { ma: "SP-09", phong_ban: "supply", noi_dung: "Riêng khách này", gia_tri: null },
];
const k = T.keThuaChung(agent, chung, L);
const r = (ma) => k.rows.find((x) => x.ma === ma);
ok(r("KT-01").chung_id === "c1" && r("KT-01").chung_phien_ban === 2 && r("KT-01").chot === "dong_y", "trùng bản chung: kế thừa, chốt sẵn");
ok(r("KT-01").noi_dung === "Gửi bảng kê trước ngày 5" && r("KT-01").can_cu === "Điều 4", "kế thừa lấy nội dung bản chung, giữ căn cứ của hợp đồng");
ok(r("DM-01").chung_id === null && r("DM-01").canh_bao_chung.loai === "khac" && r("DM-01").gia_tri === "200.000.000", "khác bản chung: giữ riêng, cảnh báo");
ok(r("DM-01").chot === undefined, "quy tắc riêng vẫn chờ phòng chốt");
ok(r("SP-09").chung_id === null && r("SP-09").canh_bao_chung === null, "mã không có bản chung: riêng, không cảnh báo");
ok(r("KT-02") && r("KT-02").chung_id === "c2" && r("KT-02").chot === "dong_y", "mã chung agent không rút ra: thêm dạng kế thừa");
ok(k.keThua === 1 && k.them === 1 && k.canhBao === 1 && k.rows.length === 4, "đếm kế thừa / thêm / cảnh báo");

// Áp bản chung mới
const c1v3 = { ...chung[0], noi_dung: "Gửi bảng kê trước ngày 6", gia_tri: "6", phien_ban: 3 };
const qt = [
  { id: "q1", hop_dong_id: "h1", ma: "KT-01", phong_ban: "ke_toan", noi_dung: "Gửi bảng kê trước ngày 5", gia_tri: "5", chung_id: "c1" },
  { id: "q2", hop_dong_id: "h2", ma: "KT-01", phong_ban: "ke_toan", noi_dung: "Gửi bảng kê trước ngày 6", gia_tri: "6", chung_id: null },
  { id: "q3", hop_dong_id: "h3", ma: "KT-01", phong_ban: "ke_toan", noi_dung: "Gửi trước ngày 10", gia_tri: "10", chung_id: null },
  { id: "q4", hop_dong_id: "h4", ma: "KT-01", phong_ban: "ke_toan", noi_dung: "x", gia_tri: "1", chung_id: null, canh_bao_chung: { loai: "khac", chung_id: "c1", phien_ban: 3, luc: L, da_xu_ly: "giu_rieng" } },
];
let v = T.viecKhiApChung(c1v3, "sua", ["h1", "h2", "h3", "h4", "h5"], qt, L);
const vv = (hd) => v.find((x) => x.hop_dong_id === hd);
ok(vv("h1").kieu === "cap_nhat_ke_thua", "đang kế thừa: theo bản mới");
ok(vv("h2").kieu === "canh_bao" && vv("h2").canh_bao.loai === "trung", "bản riêng trùng bản chung mới: giữ riêng, cảnh báo trùng");
ok(vv("h3").kieu === "canh_bao" && vv("h3").canh_bao.loai === "khac", "bản riêng khác: cảnh báo khác");
ok(!vv("h4"), "đã chọn giữ riêng ở phiên bản này: không cảnh báo lại");
ok(!vv("h5"), "sửa: khách không có mã này thì không thêm");
v = T.viecKhiApChung({ ...c1v3, phien_ban: 4 }, "sua", ["h4"], qt, L);
ok(v.length === 1 && v[0].kieu === "canh_bao", "phiên bản chung mới hơn: cảnh báo lại khách đã giữ riêng");
v = T.viecKhiApChung({ id: "c9", ma: "KT-09", phong_ban: "ke_toan", noi_dung: "Mới", phien_ban: 1 }, "them", ["h1"], qt, L);
ok(v.length === 1 && v[0].kieu === "them_ke_thua", "thêm mới: khách chưa có mã thì thêm dạng kế thừa");
v = T.viecKhiApChung(c1v3, "bo", ["h1", "h2"], qt, L);
ok(v.length === 1 && v[0].kieu === "tach_rieng" && v[0].canh_bao.loai === "bo", "bỏ bản chung: khách kế thừa được tách thành riêng và báo; bản riêng không đụng");
ok(T.canhBaoCho({ loai: "trung" }) && !T.canhBaoCho(qt[3].canh_bao_chung) && !T.canhBaoCho(null), "cảnh báo còn chờ / đã xử lý");

// Gợi ý nâng lên chung (> 3 khách)
const mk = (hd, nd, gt, extra = {}) => ({ hop_dong_id: hd, ma: "SP-05", phong_ban: "supply", noi_dung: nd, gia_tri: gt, ...extra });
const tatCa = [mk("a", "Phí đổi vé theo hãng", null), mk("b", "phí đổi vé theo hãng", null), mk("c", "Phí đổi vé theo hãng bay", null)];
let g = T.goiYNangChung(tatCa[0], tatCa, new Set());
ok(!g.goiY && g.khach.length === 3, "3 khách: chưa gợi ý (phải trên 3)");
tatCa.push(mk("d", "Phí đổi vé theo hãng", null));
g = T.goiYNangChung(tatCa[0], tatCa, new Set());
ok(g.goiY && g.khach.length === 4, "4 khách: gợi ý nâng lên chung");
tatCa.push(mk("e", "Phí đổi vé theo hãng", "50.000"), mk("f", "Phí đổi vé theo hãng", null, { phong_ban: "demand" }), mk("g", "Phí đổi vé theo hãng", null, { chung_id: "c" }));
g = T.goiYNangChung(tatCa[0], tatCa, new Set());
ok(g.khach.length === 4, "không đếm khách khác giá trị, khác phòng, hoặc đã kế thừa");
ok(!T.goiYNangChung(tatCa[0], tatCa, new Set(["SP-05"])).goiY, "mã đã có bản chung: không gợi ý");
ok(!T.goiYNangChung(tatCa[6], tatCa, new Set()).goiY, "quy tắc đang kế thừa: không gợi ý");

// Ai được đề xuất
ok(T.duocDeXuatChung({ phong_ban: "supply" }, "supply") && !T.duocDeXuatChung({ phong_ban: "demand" }, "supply"), "chỉ đề xuất trong phòng của mình");
ok(T.duocDeXuatChung({ laAdmin: true, phong_ban: null }, "supply"), "admin đề xuất cho mọi phòng");

// Người được sửa trực tiếp
const dsTT = [{ loai: "nguoi", gia_tri: "u1" }, { loai: "phong", gia_tri: "ke_toan" }];
ok(T.duocSuaTrucTiep({ id: "u1", phong_ban: "supply" }, dsTT), "người cụ thể trong danh sách: sửa trực tiếp");
ok(T.duocSuaTrucTiep({ id: "u9", phong_ban: "ke_toan" }, dsTT), "thuộc phòng trong danh sách: sửa trực tiếp");
ok(!T.duocSuaTrucTiep({ id: "u9", phong_ban: "demand" }, dsTT), "không trong danh sách: qua duyệt");
ok(!T.duocSuaTrucTiep({ id: "u1", phong_ban: null }, []) && !T.duocSuaTrucTiep({ id: "u1" }, null), "danh sách trống / chưa chạy SQL 89: qua duyệt");
ok(!T.duocSuaTrucTiep({ id: "u9", phong_ban: null }, [{ loai: "phong", gia_tri: "" }]), "dòng chưa chọn không khớp ai");

// Trả về + không duyệt hai cấp liên tiếp (SQL 93)
const ch = [{ so: 1, can: true }, { so: 2, can: false }, { so: 3, can: true }];
ok(T.capCanDuyetTruoc(ch, 3).so === 1, "cấp trước của cấp 3 bỏ cấp chỉ nhận thông tin → cấp 1");
ok(T.capCanDuyetTruoc(ch, 1) === null, "cấp đầu: không có cấp trước (chỉ trả về người đề xuất)");
ok(T.quyetCuaVong([{ vong: 1 }, { vong: 2 }, {}], 1).length === 2, "dòng cũ chưa có vòng tính là vòng 1");
let x = T.xetCapLienTiep(["a", "b"], "p", ["a"], "a", false);
ok(!x.choPhep && x.lyDo, "người đã đồng ý cấp trước không duyệt cấp liền sau khi còn người khác");
ok(x.duoc.length === 1 && x.duoc[0] === "b", "người được tính ở cấp này bỏ người duyệt cấp trước");
x = T.xetCapLienTiep(["a", "b"], "p", ["a"], "a", true);
ok(!x.choPhep, "admin cũng không duyệt liên tiếp khi còn người khác");
x = T.xetCapLienTiep(["a"], "p", ["a"], "a", false);
ok(!x.choPhep, "cấp không còn ai khác: người thường không duyệt liên tiếp");
x = T.xetCapLienTiep(["a"], "p", ["a"], "a", true);
ok(x.choPhep && x.ngoaiLe, "cấp không còn ai khác: admin duyệt thay, ghi ngoại lệ");
x = T.xetCapLienTiep(["a", "p"], "p", [], "c", false);
ok(!x.choPhep && x.duoc.join() === "a", "không thuộc cấp: không duyệt; người đề xuất không được tính");
ok(T.xetCapLienTiep(["a"], "p", [], "z", true).choPhep, "admin duyệt được mọi cấp");

console.log(fail ? `${fail} FAIL` : "ALL PASS");
process.exit(fail ? 1 : 0);
