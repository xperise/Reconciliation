// Kiểm thử ngày xuất bảng kê theo cấu hình admin: đọc corporate_export_configs, chọn tham số API, cột "Ngày tính kỳ"
const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const tr=(code,names)=>new Function("exports",ts.transpileModule(code,{compilerOptions:{module:1,target:99}}).outputText+`; return {${names}};`)({});
const ca=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/corporate-api.ts"),"utf8");
const A=tr(ca.match(/export const NGAY_BANG_KE_MAC_DINH[\s\S]*?;\n/)[0]+ca.match(/export function loaiNgayTuAdmin[\s\S]*?\n}\n/)[0]+ca.match(/export function cheDoTuCauHinhXuat[\s\S]*?\n}\n/)[0],"loaiNgayTuAdmin, cheDoTuCauHinhXuat");
const sl=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/statement-loc.ts"),"utf8");
const L=tr(sl.match(/const NGAY_HO_TRO[\s\S]*?;\n/)[0]+sl.match(/const MAC_DINH_LOC[\s\S]*?;\n/)[0]+sl.match(/export function loaiNgayDung[\s\S]*?\n}\n/)[0],"loaiNgayDung");
const sm=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/statement-map.ts"),"utf8");
const M=tr(sm.slice(sm.indexOf("export function unixSangNgay"),sm.indexOf("/** Tạo file .xlsx")),"khachSanSangRaw, veSangRaw");
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};

ok(A.loaiNgayTuAdmin("CHECK_OUT_DATE")==="checkout" && A.loaiNgayTuAdmin("BOOKING_DATE")==="booking" && A.loaiNgayTuAdmin("CHECK_IN_DATE")==="checkin" && A.loaiNgayTuAdmin("DEPARTURE_DATE")==="departure","mã loại ngày admin → loại ngày");
ok(A.loaiNgayTuAdmin("ABC")===null,"mã lạ → null");
{ const c=A.cheDoTuCauHinhXuat([{service:"HOTEL",type:"CHECK_OUT_DATE"},{service:"FLIGHT",type:"BOOKING_DATE"}]);
  ok(c.hotel==="checkout"&&c.flight==="booking"&&c.tu_admin.hotel&&c.tu_admin.flight,"LAVICOM: KS trả phòng, vé ngày đặt (từ admin)"); }
{ const c=A.cheDoTuCauHinhXuat([{service:"HOTEL",type:"BOOKING_DATE"}]);
  ok(c.hotel==="booking"&&c.flight==="booking"&&c.tu_admin.hotel&&!c.tu_admin.flight,"KS ngày đặt từ admin; vé chưa cấu hình → mặc định"); }
{ const c=A.cheDoTuCauHinhXuat([]);
  ok(c.hotel==="checkout"&&c.flight==="booking"&&!c.tu_admin.hotel,"chưa cấu hình → mặc định KS trả phòng, vé ngày đặt"); }

ok(L.loaiNgayDung("hotel","checkout")==="checkout" && L.loaiNgayDung("hotel","booking")==="booking","khách sạn: dùng đúng loại ngày cấu hình");
ok(L.loaiNgayDung("flight","departure")==="departure","vé: ngày bay");
ok(L.loaiNgayDung("flight","checkout")==="booking","vé không có ngày trả phòng → mặc định ngày đặt");
ok(L.loaiNgayDung("hotel",null)==="checkout","khách sạn không truyền → ngày trả phòng");

// 1/11/2026 00:00 VN = 1793466000; 2/11 = +86400
const d1=1793466000, d2=d1+86400*30;
{ const r=M.khachSanSangRaw([{booking_code:"B",total_amount_vat_excluded:1,booking_date:d1,booking_check_out_date:d2}],1,"checkout");
  ok(r[0]["Ngày tính kỳ"]==="01/12/2026" && r[0]["Ngày giao dịch"]==="01/11/2026" && r[0]["Cách tính kỳ"]==="ngày trả phòng","KS theo trả phòng: Ngày tính kỳ = ngày checkout, ngày giao dịch vẫn là ngày đặt"); }
{ const r=M.khachSanSangRaw([{booking_code:"B",total_amount_vat_excluded:1,booking_date:d1,booking_check_out_date:d2}]);
  ok(r[0]["Ngày tính kỳ"]==="01/11/2026","KS không truyền loại ngày → ngày đặt"); }
{ const r=M.veSangRaw([{booking_date:d1,booking_departure_departure_date:d2}],1,"departure");
  ok(r[0]["Ngày tính kỳ"]==="01/12/2026" && r[0]["Cách tính kỳ"]==="ngày bay","vé theo ngày bay"); }
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
