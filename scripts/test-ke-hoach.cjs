// Kiểm thử kế hoạch cấu hình Admin + Beautiful (ke-hoach-cau-hinh.ts): thêm mới chỗ trống, phiên bản mới khi khác, sửa tay, payload đẩy
const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/ke-hoach-cau-hinh.ts"),"utf8");
const out=ts.transpileModule(src,{compilerOptions:{module:1,target:99}}).outputText;
const m={exports:{}}; new Function("module","exports","require",out)(m,m.exports,require); const K=m.exports;
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};
const tim=(kh,khoa)=>kh.muc.find(x=>x.khoa===khoa);
const TS={so_hop_dong:"TEST/2026",han_muc_thang:300e6,ky:{kieu:"thang"},phi_dich_vu:{khach_san:0,ve_may_bay:18519},ty_le_chiet_khau:{khach_san:0,ve_may_bay:0},
  bac_chiet_khau:{khach_san:[{tu:20e6,den:100e6,ty:0.005},{tu:100e6,den:null,ty:0.01}]},phi_ve_theo_nhom:[{ten:"Nội địa",noi_dia:true,phi:18519},{ten:"Đông Nam Á",tu_khoa:["thai"],phi:70000},{ten:"Âu Úc Mỹ",tu_khoa:["paris"],phi:150000}]};
const HD={ngay_ky:"2026-12-05",hieu_luc_tu:"2027-01",ten_khach:"Khách mới",so_hop_dong:"TEST/2026",corporate_id:"C1"};
const BT_TRONG={ky:null,ky_moi_nhat:null,phi:null,phi_moi_nhat:null,chiet_khau:null,chiet_khau_moi_nhat:null,van_ban:[]};
const adminMoi={so_hop_dong:null,hieu_luc_tu:null,han_muc_thang:null,ten_hien_thi:"KHACH MOI",cong_no:null,goi:{ten:"DIAMOND PACKAGE",ma:"D1530",dung_chung:true},rebate:[],
  ngay_bang_ke:{hotel:"checkout",flight:"booking",tu_admin:{hotel:false,flight:false}}};

// 1) Doanh nghiệp mới: admin gói dùng chung, Beautiful chưa có gì
const k1=K.lapKeHoach(TS,HD,adminMoi,BT_TRONG,{},"2026-12-07");
ok(k1.dem.xung_dot===0,"DN mới: không có xung đột");
ok(tim(k1,"admin.so_hop_dong").hanh_dong==="them_moi","admin: số hợp đồng thêm mới");
ok(tim(k1,"admin.ky").hanh_dong==="them_moi" && /gói riêng/.test(tim(k1,"admin.ky").ghi_chu),"admin: gói dùng chung → tạo gói riêng, không sửa gói chung");
ok(tim(k1,"bt.phi.flight.domestic").gia_tri.amount===20000 && tim(k1,"bt.phi.flight.domestic").gia_tri.charge_basis==="per_ticket","Beautiful: phí vé nội địa 18.519 chưa VAT → 20.000 đã VAT, mỗi vé");
ok(tim(k1,"bt.phi.flight.sea_nea").gia_tri.amount===70000 && tim(k1,"bt.phi.flight.euro_aus_us_ca").gia_tri.amount===150000,"Beautiful: phí vé quốc tế theo nhóm (VAT 0%)");
ok(tim(k1,"bt.phi.hotel.domestic").gia_tri.unit==="percent" && tim(k1,"bt.phi.hotel.domestic").gia_tri.amount===0,"Beautiful: phí khách sạn 0 → 0%");
ok(tim(k1,"bt.phi.transport.all").hanh_dong==="mac_dinh","xe: hợp đồng không quy định → theo mặc định");
const g1=tim(k1,"bt.chiet_khau").gia_tri;
ok(g1.length===3 && g1[0].services.join()==="hotel" && g1[0].tiers.length===3 && g1[0].tiers[1].from===20e6 && g1[0].tiers[2].rates.hotel===0.01,"chiết khấu: khách sạn 3 bậc (0, 20tr 0,5%, 100tr 1%)");
ok(g1[1].services.join()==="flight" && g1[1].tiers.length===0 && g1[2].services.join()==="transport" && g1[2].tiers.length===0,"chiết khấu: vé và xe không chiết khấu (tiers rỗng)");
ok(tim(k1,"bt.ky.statement_day").gia_tri===1 && tim(k1,"bt.ky.invoice_days").gia_tri===7 && tim(k1,"bt.ky.due_days").gia_tri===15,"kỳ & hoá đơn: mặc định ngày 1, 7 ngày, 15 ngày");
ok(tim(k1,"bt.hieu_luc_tu").gia_tri==="2027-01-01","ngày áp dụng = đầu tháng hiệu lực của phiên bản tham số");
ok(k1.day.loi.length===0 && k1.day.gia_phi.fees.length===6 && k1.day.gia_phi.rebate_groups.length===3 && k1.day.ky.statement_day===1,"payload: đủ 6 dòng phí, 3 nhóm chiết khấu, kỳ & hoá đơn");
ok(k1.day.gia_phi.fees.every(x=>x.unit!=="percent"||x.charge_basis===null),"payload: phí % gửi charge_basis null");

// 2) Beautiful đã có đúng → không gửi gì
const fees=k1.day.gia_phi.fees, groups=k1.day.gia_phi.rebate_groups;
const btDung={ky:{statementDay:1,invoiceDays:7,dueDays:15,hotelDateBasis:"check_out_date",flightDateBasis:"booking_date",effectiveFrom:"2024-12-01"},ky_moi_nhat:"2024-12-01",
  phi:{effectiveFrom:"2024-12-01",fees},phi_moi_nhat:"2024-12-01",chiet_khau:{effectiveFrom:"2024-12-01",groups:[...groups.slice(0,2),{services:["transport"],vat_domestic:0.08,vat_international:0,tiers:[{from:0,rates:{transport:0}}]}]},chiet_khau_moi_nhat:"2024-12-01",van_ban:[]};
const k2=K.lapKeHoach(TS,HD,adminMoi,btDung,{},"2026-12-07");
ok(!k2.day.ky && !k2.day.gia_phi,"Beautiful đã đúng → không có payload");
ok(tim(k2,"bt.chiet_khau").hanh_dong==="da_khop","nhóm xe một bậc 0% coi như không chiết khấu → đã đúng");
ok(tim(k2,"bt.ky.due_days").hanh_dong==="giu_nguyen","mục hợp đồng không quy định mà Beautiful đã có → giữ nguyên");

// 3) Beautiful có phí khác → cập nhật (phiên bản mới), chỉ gửi phí
const btKhac={...btDung,phi:{effectiveFrom:"2024-12-01",fees:fees.map(x=>x.scope==="domestic"&&x.service==="flight"?{...x,amount:10000}:x)}};
const k3=K.lapKeHoach(TS,HD,adminMoi,btKhac,{},"2026-12-07");
ok(tim(k3,"bt.phi.flight.domestic").hanh_dong==="cap_nhat","phí khác → cập nhật (phiên bản mới)");
ok(k3.day.gia_phi && k3.day.gia_phi.fees.length===6 && !k3.day.gia_phi.rebate_groups && !k3.day.ky,"chỉ gửi phí (đủ bộ 6 dòng)");

// 4) Sửa tay: dùng giá trị sửa tay, ghi người sửa; ngày áp dụng phải sau phiên bản mới nhất
const sua={"bt.phi.flight.domestic":{gia_tri:{unit:"vnd",amount:10000,charge_basis:"per_ticket",vat_rate:0.08},nguoi_email:"a@x",luc:"2026-12-07T01:00:00Z"}};
const k4=K.lapKeHoach(TS,HD,adminMoi,btKhac,sua,"2026-12-07");
ok(tim(k4,"bt.phi.flight.domestic").hanh_dong==="da_khop" && tim(k4,"bt.phi.flight.domestic").sua.nguoi_email==="a@x","sửa tay bằng giá trị hiện tại → đã đúng, giữ người sửa");
ok(tim(k4,"bt.phi.flight.domestic").theo_hop_dong.amount===20000,"vẫn giữ giá trị theo hợp đồng để hiện bên cạnh");
ok(!k4.day.gia_phi,"sau sửa tay không còn gì để gửi");
const k5=K.lapKeHoach(TS,HD,adminMoi,btKhac,{"bt.hieu_luc_tu":{gia_tri:"2024-11-01",nguoi_email:"a@x",luc:"x"}},"2026-12-07");
ok(k5.day.loi.some(x=>/sau phiên bản phí mới nhất/.test(x)),"ngày áp dụng không sau phiên bản mới nhất → lỗi, khoá nút đẩy");
const k6=K.lapKeHoach(TS,{...HD,hieu_luc_tu:"2024-06"},adminMoi,btKhac,{},"2026-12-07");
ok(tim(k6,"bt.hieu_luc_tu").gia_tri==="2027-01-01","hiệu lực hợp đồng trước phiên bản mới nhất → đề xuất ngày 1 tháng sau");

// 5) Kiểm giá trị
ok(K.kiemPhi({unit:"percent",amount:0.01,charge_basis:"per_room",vat_rate:0.08},"hotel")!==null,"phí % có cách tính → lỗi");
ok(K.kiemPhi({unit:"vnd",amount:20000,charge_basis:"per_room",vat_rate:0.08},"flight")!==null,"vé tính mỗi phòng → lỗi");
ok(K.kiemNhom([{services:["hotel"],vat_domestic:0.08,vat_international:0,tiers:[]},{services:["hotel","flight"],vat_domestic:0.08,vat_international:0,tiers:[]}])!==null,"một dịch vụ ở hai nhóm → lỗi");
ok(K.kiemNhom([{services:["hotel"],vat_domestic:0.08,vat_international:0,tiers:[{from:100,rates:{hotel:0}},{from:100,rates:{hotel:0.01}}]}])!==null,"bậc không tăng → lỗi");

// 6) Hợp đồng xét bậc trên tổng chi tiêu → khách sạn + vé chung một nhóm
const k7=K.lapKeHoach({...TS,co_so_bac_chiet_khau:"tong",bac_chiet_khau:{khach_san:[{tu:0,den:null,ty:0.01}],ve_may_bay:[{tu:500e6,den:null,ty:0.002}]}},HD,adminMoi,BT_TRONG,{},"2026-12-07");
const g7=tim(k7,"bt.chiet_khau").gia_tri[0];
ok(g7.services.join()==="hotel,flight" && g7.tiers.length===2 && g7.tiers[1].from===500e6 && g7.tiers[1].rates.hotel===0.01 && g7.tiers[1].rates.flight===0.002,"tổng chi tiêu: một nhóm KS + vé, bậc ghép");
ok(tim(k7,"admin.rebate").hanh_dong==="dien_tay","bậc KS ≠ bậc vé → admin cần chọn tay");
ok(K.cungMoc([{tu:100e6,den:200e6,ty:0.01}],[{tu:100e6+1,den:200e6,ty:0.01}]),"mốc lệch 1đ vẫn coi là cùng mốc");

// 7) Lệnh ghi Admin
ok(k1.day.admin && k1.day.admin.hop_dong.tao===true && k1.day.admin.hop_dong.id==="TEST/2026" && k1.day.admin.hop_dong.thang==="2026-12","admin chưa có hợp đồng → tạo hợp đồng (số HĐ, tháng ký)");
ok(k1.day.admin.goi && k1.day.admin.goi.ma==="D30" && k1.day.admin.goi.thay_goi_rieng===false,"admin gói dùng chung D1530, hợp đồng 1 kỳ → tạo gói riêng D30");
ok(k1.day.admin.ngay_xuat && k1.day.admin.ngay_xuat.hotel==="checkout" && k1.day.admin.ngay_xuat.flight==="booking","admin chưa cấu hình ngày xuất → đặt mặc định");
ok(k1.day.loi_admin.length===0,"DN mới: không có lỗi ghi admin");
const adminDung={...adminMoi,so_hop_dong:"TEST/2026",hieu_luc_tu:"2026-12",han_muc_thang:300e6,cong_no:{han_muc_thang:300e6,no_toi_da:300e6},phat:{ty:0,ngay:0},thuong:{ty:0,ngay:0},
  goi:{ten:"RIENG",ma:"D30",dung_chung:false},rebate:[{tu:20e6,den:100e6,ty:0.005},{tu:100e6,den:null,ty:0.01}],ngay_bang_ke:{hotel:"checkout",flight:"booking",tu_admin:{hotel:true,flight:true}},tep:[]};
const k8=K.lapKeHoach(TS,HD,adminDung,BT_TRONG,{},"2026-12-07");
ok(k8.day.admin===null,"admin đã đúng → không có lệnh ghi");
const k9=K.lapKeHoach({...TS,han_muc_thang:500e6},HD,{...adminDung,tep:[{url:"u",ten:"hd.pdf"}]},BT_TRONG,{},"2026-12-07");
ok(k9.day.admin && k9.day.admin.hop_dong.tao===false && k9.day.admin.hop_dong.han_muc===500e6 && k9.day.admin.hop_dong.tep.length===1 && !k9.day.admin.goi,"hạn mức khác → sửa hợp đồng (giữ file), không đụng gói");
ok(k9.day.admin.cong_no && k9.day.admin.cong_no.tao===false && k9.day.admin.cong_no.han_muc===500e6,"hạn mức công nợ khác → sửa công nợ");
const k10=K.lapKeHoach({...TS,so_hop_dong:"MOI/2027"},HD,adminDung,BT_TRONG,{},"2026-12-07");
ok(tim(k10,"admin.so_hop_dong").hanh_dong==="xung_dot" && k10.day.loi_admin.some(x=>/số hợp đồng khác/.test(x)),"số hợp đồng khác admin → không ghi, báo đặt tay");
const k11=K.lapKeHoach({...TS,so_hop_dong:"MOI/2027"},HD,adminDung,BT_TRONG,{"admin.so_hop_dong":{gia_tri:"TEST/2026",nguoi_email:"a",luc:"x"}},"2026-12-07");
ok(k11.day.loi_admin.length===0,"sửa tay số hợp đồng bằng số đang có → hết lỗi");
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
