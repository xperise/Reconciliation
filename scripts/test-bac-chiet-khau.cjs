// Kiểm thử chiết khấu theo bậc và phí vé theo nhóm hành trình (tinh.ts)
const ts = (() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(), fs = require("fs");
const dir = process.env.TMPDIR || "/tmp";
const out = `${dir}/tinh-test.js`;
const src = fs.readFileSync(__dirname + "/../src/lib/tuan-thu/tinh.ts", "utf8");
fs.writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 1, target: 99 } }).outputText);
const T = require(out);
let fail = 0; const ok = (c, n) => { console.log(c ? "OK  " : "FAIL", n); if (!c) fail++; };

const bac = [
  { tu: 10e6, den: 100e6, ty: 0.005 }, { tu: 100e6, den: 200e6, ty: 0.01 },
  { tu: 200e6, den: 300e6, ty: 0.015 }, { tu: 300e6, den: 500e6, ty: 0.02 }, { tu: 500e6, den: null, ty: 0.025 },
];
const ts0 = { ma_khach: "T", so_hop_dong: "X", ty_le_chiet_khau: { khach_san: 0, ve_may_bay: 0 }, phi_dich_vu: { khach_san: 0, ve_may_bay: 0 },
  ky: { kieu: "thang" }, bac_chiet_khau: { khach_san: bac }, phi_ve_theo_nhom: [
    { ten: "Nội địa", noi_dia: true, phi: 10000 },
    { ten: "Quốc tế Đông Nam Á, Đông Bắc Á", tu_khoa: ["Thái Lan", "Singapore", "Nhật Bản", "Hàn Quốc"], phi: 50000 },
    { ten: "Quốc tế khác", phi: 150000 },
  ] };
const hotel = (base, dong = 1) => ({ loai: "khach_san", dong, v: { "Thành tiền chưa VAT": base, "VAT": 0, "Thành tiền (đã VAT)": base, "Chiết khấu trước VAT": 0, "VAT chiết khấu": 0, "Tổng tiền chiết khấu": 0, "Tổng thành tiền": base, "Tổng phí dịch vụ": 0, "Phí dịch vụ chưa VAT": 0, "VAT phí dịch vụ": 0 } });
const flight = (base, hanh, quoc, dong = 1) => ({ loai: "ve_may_bay", dong, v: { "Thành tiền chưa VAT": base, "VAT": 0, "Thành tiền": base, "Tên dịch vụ (Hành trình)": hanh, "Nội địa/Quốc tế": quoc, "Chiết khấu trước VAT": 0, "VAT chiết khấu": 0, "Tổng tiền chiết khấu": 0, "Tổng thành tiền": base, "Tổng phí dịch vụ": 0, "Phí dịch vụ chưa VAT": 0, "VAT phí dịch vụ": 0 } });

// Bậc theo tổng tháng
ok(T.tyLeChietKhau(ts0, "khach_san", 8e6) === 0, "dưới 10 triệu: 0%");
ok(T.tyLeChietKhau(ts0, "khach_san", 10e6) === 0.005, "đúng 10 triệu: 0,5% (từ 10)");
ok(T.tyLeChietKhau(ts0, "khach_san", 99e6) === 0.005, "99 triệu: vẫn 0,5%");
ok(T.tyLeChietKhau(ts0, "khach_san", 100e6) === 0.01, "đúng 100 triệu: 1%");
ok(T.tyLeChietKhau(ts0, "khach_san", 250e6) === 0.015, "250 triệu: 1,5%");
ok(T.tyLeChietKhau(ts0, "khach_san", 600e6) === 0.025, "trên 500 triệu: 2,5%");
ok(T.tyLeChietKhau({ ...ts0, bac_chiet_khau: undefined, ty_le_chiet_khau: { khach_san: 0.02, ve_may_bay: 0 } }, "khach_san", 1e6) === 0.02, "không có bậc: dùng tỷ lệ phẳng");

// Áp vào dòng khách sạn: 250 triệu → 1,5% cho tất cả dòng khách sạn
{ const dong = [hotel(150e6, 1), hotel(100e6, 2)]; T.tuSua(dong, ts0);
  ok(dong[0].v["Chiết khấu trước VAT"] === 2250000 && dong[1].v["Chiết khấu trước VAT"] === 1500000, "khách sạn 250tr: chiết khấu 1,5% trên từng dòng"); }

// Phí vé theo nhóm hành trình
ok(T.phiVeTheoNhom(flight(1, "Hà Nội - Đà Nẵng", "Nội địa"), ts0) === 10000, "vé nội địa: 10.000 đ");
ok(T.phiVeTheoNhom(flight(1, "Hà Nội - Bangkok (Thái Lan)", "Quốc tế"), ts0) === 50000, "quốc tế Đông Nam Á: 50.000 đ");
ok(T.phiVeTheoNhom(flight(1, "Hà Nội - Paris", "Quốc tế"), ts0) === 150000, "quốc tế khác: 150.000 đ");
ok(T.phiVeTheoNhom(flight(1, "Đà Nẵng - Thái Lan", "Quốc tế"), { ...ts0, phi_ve_theo_nhom: undefined, phi_dich_vu: { khach_san: 0, ve_may_bay: 7000 } }) === 7000, "không có bảng nhóm: phí phẳng");

// Vé: không có chiết khấu, phí theo nhóm được ghi vào dòng
{ const dong = [flight(1000000, "Hà Nội - Đà Nẵng", "Nội địa", 1), flight(2000000, "Hà Nội - Paris", "Quốc tế", 2)];
  T.tuSua(dong, ts0);
  ok(dong[0].v["Phí dịch vụ chưa VAT"] === 10000 && dong[1].v["Phí dịch vụ chưa VAT"] === 150000, "vé: phí 10.000 và 150.000 ghi đúng từng dòng");
  ok(dong[0].v["Chiết khấu trước VAT"] === 0, "vé không có chiết khấu theo bậc khách sạn"); }


// Mốc ghi "đến" bao gồm, bậc sau bắt đầu từ +1 (kiểu admin / sheet): đúng mốc không rơi vào khoảng hở thành 0%
{ const bacGom = [{ tu: 20e6, den: 100e6, ty: 0.005 }, { tu: 100e6 + 1, den: 200e6, ty: 0.01 }, { tu: 200e6 + 1, den: null, ty: 0.015 }];
  const t2 = { ...ts0, bac_chiet_khau: { khach_san: bacGom } };
  ok(T.tyLeChietKhau(t2, "khach_san", 100e6) === 0.005, "mốc bao gồm: đúng 100.000.000 vẫn 0,5% (không thành 0%)");
  ok(T.tyLeChietKhau(t2, "khach_san", 100e6 + 0.5) === 0.005, "mốc bao gồm: 100.000.000,5 (khoảng hở) vẫn 0,5%");
  ok(T.tyLeChietKhau(t2, "khach_san", 100e6 + 1) === 0.01, "mốc bao gồm: 100.000.001 sang 1%");
  ok(T.tyLeChietKhau(t2, "khach_san", 19e6) === 0, "dưới mốc đầu: 0%"); }

// Phí khách sạn dạng tỷ lệ (0 < phí < 1) tính trên thành tiền chưa VAT; số ≥ 1 là đồng/dòng
{ const dong = [hotel(1000000, 1)]; T.tuSua(dong, { ...ts0, bac_chiet_khau: undefined, phi_dich_vu: { khach_san: 0.01, ve_may_bay: 0 } });
  ok(dong[0].v["Phí dịch vụ chưa VAT"] === 10000, "phí khách sạn 1% của 1.000.000 = 10.000"); }
{ const dong = [hotel(1000000, 1)]; T.tuSua(dong, { ...ts0, bac_chiet_khau: undefined, phi_dich_vu: { khach_san: 30000, ve_may_bay: 0 } });
  ok(dong[0].v["Phí dịch vụ chưa VAT"] === 30000, "phí khách sạn 30.000 đ/dòng giữ nguyên"); }

// Huỷ toàn bộ: hệ thống ghi thêm dòng âm → hai dòng triệt tiêu, không tính vào chi tiêu xét bậc
{ const dong = [hotel(150e6, 1), hotel(60e6, 2), hotel(-60e6, 3)];
  T.tuSua(dong, { ...ts0, bac_chiet_khau: { khach_san: [{ tu: 0, den: null, ty: 0 }, { tu: 200e6, den: null, ty: 0.01 }] } });
  ok(dong[0].v["Chiết khấu trước VAT"] === 0, "huỷ 60tr (dòng âm) → tổng 150tr, chưa tới bậc 200tr");
  ok(dong[2].v["Chiết khấu trước VAT"] === 0, "dòng âm không tạo chiết khấu khi chưa tới bậc"); }
{ const dong = [hotel(250e6, 1), hotel(-20e6, 2)];
  T.tuSua(dong, { ...ts0, bac_chiet_khau: { khach_san: [{ tu: 200e6, den: null, ty: 0.01 }] } });
  ok(dong[0].v["Chiết khấu trước VAT"] === 2500000 && dong[1].v["Chiết khấu trước VAT"] === -200000, "huỷ một phần: dòng âm có chiết khấu âm, tổng chiết khấu = 1% của 230tr thực chi"); }

// Hợp đồng ghi chung: xét bậc trên tổng mọi dịch vụ; một bộ bậc áp cho cả khách sạn và vé
{ const tsChung = { ...ts0, co_so_bac_chiet_khau: "tong", bac_chiet_khau: { khach_san: [{ tu: 100e6, den: null, ty: 0.01 }] }, phi_ve_theo_nhom: undefined };
  const dong = [hotel(60e6, 1), flight(50e6, "Hà Nội - TP HCM", "Nội địa", 2)];
  T.tuSua(dong, tsChung);
  ok(dong[0].v["Chiết khấu trước VAT"] === 600000, "tổng chung 110tr ≥ 100tr → khách sạn được 1%");
  ok(dong[1].v["Chiết khấu trước VAT"] === 500000, "vé dùng chung bộ bậc → 1%"); }
{ const dong = [hotel(60e6, 1), flight(50e6, "Hà Nội - TP HCM", "Nội địa", 2)];
  T.tuSua(dong, { ...ts0, bac_chiet_khau: { khach_san: [{ tu: 100e6, den: null, ty: 0.01 }] }, phi_ve_theo_nhom: undefined });
  ok(dong[0].v["Chiết khấu trước VAT"] === 0, "mặc định tính riêng: khách sạn 60tr chưa tới bậc 100tr"); }

// Phí khách sạn đồng/dòng trên dòng âm: đảo dấu (hoàn phí) như hệ thống booking ghi
{ const dong = [hotel(1000000, 1), hotel(-1000000, 2)];
  T.tuSua(dong, { ...ts0, bac_chiet_khau: undefined, phi_dich_vu: { khach_san: 30000, ve_may_bay: 0 } });
  ok(dong[0].v["Phí dịch vụ chưa VAT"] === 30000 && dong[1].v["Phí dịch vụ chưa VAT"] === -30000, "huỷ booking: phí 30.000 và −30.000, thu 0"); }
console.log(fail ? `\n${fail} FAIL` : "\nALL PASS");
process.exitCode = fail ? 1 : 0;
