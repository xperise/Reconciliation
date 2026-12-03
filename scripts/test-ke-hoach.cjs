// Kiểm thử kế hoạch cấu hình Admin + Sheet (ke-hoach-cau-hinh.ts): chỉ thêm vào chỗ trống, xung đột không ghi đè, gói dùng chung không sửa
const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/ke-hoach-cau-hinh.ts"),"utf8");
const out=ts.transpileModule(src,{compilerOptions:{module:1,target:99}}).outputText;
const m={exports:{}}; new Function("module","exports","require",out)(m,m.exports,require); const K=m.exports;
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};
const tim=(kh,truong)=>kh.muc.find(x=>x.truong===truong);
const TS={so_hop_dong:"TEST/2026",han_muc_thang:300e6,ky:{kieu:"thang"},phi_dich_vu:{khach_san:0,ve_may_bay:18519},ty_le_chiet_khau:{khach_san:0,ve_may_bay:0},
  bac_chiet_khau:{khach_san:[{tu:20e6,den:100e6,ty:0.005},{tu:100e6+1,den:null,ty:0.01}]},phi_ve_theo_nhom:[{ten:"Nội địa",noi_dia:true,phi:18519},{ten:"Đông Nam Á",tu_khoa:["thai"],phi:70000},{ten:"Âu Úc Mỹ",tu_khoa:["paris"],phi:150000}]};

// 1) Doanh nghiệp mới: admin chỉ có gói mặc định dùng chung, chưa có hợp đồng; sheet chưa có dòng
const adminMoi={so_hop_dong:null,hieu_luc_tu:null,han_muc_thang:null,ten_hien_thi:"KHACH MOI",cong_no:null,goi:{ten:"DIAMOND PACKAGE",ma:"D1530",dung_chung:true},rebate:[],
  ngay_bang_ke:{hotel:"checkout",flight:"booking",tu_admin:{hotel:false,flight:false}}};
const k1=K.lapKeHoach(TS,{ngay_ky:"2026-12-05",hieu_luc_tu:"2026-12",ten_khach:"Khách mới"},adminMoi,null);
ok(k1.dem.xung_dot===0,"DN mới: không có xung đột");
ok(tim(k1,"Số hợp đồng (Contract ID)").hanh_dong==="them_moi","DN mới: số hợp đồng thêm mới");
ok(tim(k1,"Kỳ đối soát").hanh_dong==="them_moi" && /gói riêng/.test(tim(k1,"Kỳ đối soát").ghi_chu),"DN mới đang ở gói dùng chung: tạo gói riêng, không sửa gói chung");
ok(tim(k1,"Bậc rebate").hanh_dong==="them_moi","DN mới: bậc rebate thêm vào gói riêng");
ok(tim(k1,"Nợ tối đa (Max debt)").hanh_dong==="mac_dinh","nợ tối đa: hợp đồng không quy định → theo mặc định");
ok(k1.dong_sheet.statement.length===1 && k1.dong_sheet.statement[0].domestic_flight_service_fee===20000,"sheet statement: phí vé nội địa 18.519 chưa VAT → 20.000 đã VAT");
ok(k1.dong_sheet.statement[0].international_flight_SEA_SNA_service_fee===70000 && k1.dong_sheet.statement[0].international_flight_EURO_AUS_US_CA_service_fee===150000,"sheet statement: phí vé quốc tế theo nhóm (VAT 0%)");
ok(k1.dong_sheet.statement[0].corporate_name==="KHACH MOI" && k1.dong_sheet.statement[0].month==="2026-12","dòng sheet: tên hiển thị admin, tháng hiệu lực");
ok(k1.dong_sheet.rebate.length===3 && k1.dong_sheet.rebate[1].hotel_rebate===0.005 && k1.dong_sheet.rebate[2].spending_to===999999999,"sheet rebate: 3 dòng (0–20tr 0%, 20–100tr 0,5%, trên 100tr 1%)");
ok(k1.dong_sheet.statement_date.length===1 && k1.dong_sheet.transportation_rebate.length===1,"sheet: tạo dòng statement_date và transportation_rebate mặc định");

// 2) Doanh nghiệp đã có cấu hình khác: xung đột, không tạo dòng sheet mới
const adminCo={...adminMoi,so_hop_dong:"OLD/2024",han_muc_thang:300e6,hieu_luc_tu:"2026-12",goi:{ten:"GOI RIENG",ma:"D30",dung_chung:false},rebate:[{tu:10e6,den:100e6,ty:0.005}],
  cong_no:{han_muc_thang:300e6,no_toi_da:500e6},ngay_bang_ke:{hotel:"booking",flight:"booking",tu_admin:{hotel:true,flight:true}}};
const sheetCo={phi:{vat_trong_nuoc:0.08,vat_quoc_te:0,ks_trong_nuoc:0,ks_quoc_te:0,ve_noi_dia:20000,ve_dna_dba:70000,ve_au_uc_my:150000,xe:0},
  rebate:{khach_san:[{tu:20e6,den:100e6,ty:0.005}],ve_may_bay:[],vat_trong_nuoc:0.08,vat_quoc_te:0},rebate_xe:{bac:[]},lich:{ngay_bang_ke:1,han_hoa_don:7,han_thanh_toan:15}};
const k2=K.lapKeHoach(TS,{ngay_ky:"2026-12-05",hieu_luc_tu:"2026-12"},adminCo,sheetCo);
ok(tim(k2,"Số hợp đồng (Contract ID)").hanh_dong==="xung_dot","đã có số hợp đồng khác → xung đột, không ghi đè");
ok(tim(k2,"Bậc rebate").hanh_dong==="xung_dot","gói riêng đã có bậc khác → xung đột");
ok(tim(k2,"Kỳ đối soát").hanh_dong==="da_khop" && tim(k2,"Hạn mức tháng (Monthly limit)").hanh_dong==="da_khop","kỳ D30 và hạn mức đã đúng");
ok(tim(k2,"Khách sạn tính kỳ theo").hanh_dong==="giu_nguyen" && tim(k2,"Nợ tối đa (Max debt)").hanh_dong==="giu_nguyen","mục hợp đồng không quy định mà admin đã có → giữ nguyên");
ok(tim(k2,"Phí vé nội địa (một chiều)").hanh_dong==="da_khop","sheet 20.000 đã VAT khớp hợp đồng 18.519 chưa VAT");
ok(tim(k2,"Chiết khấu theo mức chi tiêu").hanh_dong==="xung_dot","sheet rebate có bậc khác (thiếu bậc trên 100tr) → xung đột");
ok(Object.values(k2.dong_sheet).every(d=>d.length===0),"tab sheet đã có dòng của khách → không tạo dòng mới");

// 3) Hợp đồng tách bậc khách sạn và vé khác nhau → admin cần điền tay (admin chỉ có một bộ rebate)
const k3=K.lapKeHoach({...TS,bac_chiet_khau:{khach_san:[{tu:0,den:null,ty:0.01}],ve_may_bay:[{tu:0,den:null,ty:0.02}]}},{},adminMoi,null);
ok(tim(k3,"Bậc rebate").hanh_dong==="dien_tay","bậc KS ≠ bậc vé → admin cần chọn tay");
ok(k3.dong_sheet.rebate.length===1 && k3.dong_sheet.rebate[0].hotel_rebate===0.01 && k3.dong_sheet.rebate[0].flight_rebate===0.02,"sheet vẫn tách KS 1% và vé 2%");

// 4) Không chiết khấu → sheet ghi 0–0, 0% như cách team đang ghi
const k4=K.lapKeHoach({...TS,bac_chiet_khau:undefined},{},adminMoi,null);
ok(k4.dong_sheet.rebate.length===1 && k4.dong_sheet.rebate[0].spending_to===0 && k4.dong_sheet.rebate[0].hotel_rebate===0,"không chiết khấu → một dòng 0–0, 0%");
ok(K.cungMoc([{tu:100e6,den:200e6,ty:0.01}],[{tu:100e6+1,den:200e6,ty:0.01}]),"mốc lệch 1đ vẫn coi là cùng mốc");
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
