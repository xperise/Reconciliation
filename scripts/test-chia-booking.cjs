// Kiểm thử chuyển dữ liệu statement API → file raw (statement-map.ts): tiền theo khách, VAT, phí, chiết khấu, hoá đơn, người duyệt
const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/statement-map.ts"),"utf8");
// Lấy phần thuần (không import): từ unixSangNgay tới hết veSangRaw
const a=src.indexOf("export function unixSangNgay"), b=src.indexOf("/** Tạo file .xlsx");
const mod=new Function("exports",ts.transpileModule(src.slice(a,b),{compilerOptions:{module:1,target:99}}).outputText+"; return {khachSanSangRaw, veSangRaw, soHoaDon};")({});
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};

// 1) Dự phòng API cũ (không có tiền theo khách): chia đơn giá booking cho số dòng cùng mã
{ const out=mod.khachSanSangRaw([
    {booking_code:'B1',unit_price_vat_excluded:1000,quantity:1,booking_total_room_nights:2},
    {booking_code:'B1',unit_price_vat_excluded:1000,quantity:1,booking_total_room_nights:2},
    {booking_code:'B2',unit_price_vat_excluded:500,quantity:1,booking_total_room_nights:1}]);
  ok(out.reduce((s,r)=>s+r['Thành tiền chưa VAT'],0)===1500,"dự phòng: tổng = tiền thực tế (B1 chia đôi + B2)");
  ok(out[0]['Thành tiền chưa VAT']===500 && out[2]['Thành tiền chưa VAT']===500,"dự phòng: mỗi dòng nhận phần chia đều"); }

// 2) API thật: tiền đã chia theo khách → dùng thẳng, không chia thêm (dữ liệu thật: booking 2 khách, 4 dòng)
{ const r={booking_code:'220197',unit_price_vat_excluded:1388888.89,quantity:1,total_amount_vat_excluded:694444.44,vat_amount:55555.56,vat_amout_per_traveler:55555.56,
    service_fee_vat_excluded:8649.17,vat_service_fee_amount:691.93,rebate_vat_excluded:null,vat_rebate_amount:null,invNo:'00004064',
    trip_approver_full_names:'',approver_full_names:'Nguyễn Trung Kỷ',location_type:'Nội địa',corporate_id:'C1',booking_check_in_date:1764547200};
  const out=mod.khachSanSangRaw([r,r,r,r]);
  ok(out[0]['Thành tiền chưa VAT']===694444,"tiền theo khách lấy thẳng từ API (không chia cho 4 dòng)");
  ok(out[0]['VAT']===55556 && out[0]['Thành tiền (đã VAT)']===750000,"VAT khách sạn lấy từ API, đã VAT = chưa VAT + VAT");
  ok(out[0]['Phí dịch vụ chưa VAT']===8649 && out[0]['VAT phí dịch vụ']===692 && out[0]['Tổng phí dịch vụ']===9341,"phí dịch vụ lấy từ API");
  ok(out[0]['Tổng tiền chiết khấu']===0,"chiết khấu null → 0");
  ok(out[0]['Tổng thành tiền']===750000+9341,"tổng = đã VAT − chiết khấu + phí");
  ok(out[0]['Số hóa đơn']==='00004064',"số hoá đơn từ invNo");
  ok(out[0]['Người duyệt chuyến đi']==='Nguyễn Trung Kỷ',"không có người duyệt chuyến đi → lấy approver_full_names");
  ok(out[0]['Nội địa/Quốc tế']==='Nội địa' && out[0]['corporate_id']==='C1',"có cột Nội địa/Quốc tế và corporate_id");
  ok(/\d{2}\/\d{2}\/\d{4}/.test(out[0]['Ngày checkin/Ngày đi']),"có ngày check-in"); }

// 3) Vé: phí và chiết khấu từ API, hoá đơn "<Chưa cấp số>" coi là chưa có
{ const out=mod.veSangRaw([{total_fare_vat_excluded:2442000,fare_vat:0,service_fee_vat_excluded:40000,vat_service_fee_amount:0,rebate_vat_excluded:7326,vat_rebate_amount:0,
    invNo:'<Chưa cấp số>',domestic_or_international:'Quốc tế',trip_approver_full_names:'A, B',booking_departure_pnr:'PNR1'}]);
  ok(out[0]['Thành tiền']===2442000 && out[0]['Tổng phí dịch vụ']===40000 && out[0]['Tổng tiền chiết khấu']===7326,"vé: phí và chiết khấu từ API");
  ok(out[0]['Tổng thành tiền']===2442000-7326+40000,"vé: tổng = đã VAT − chiết khấu + phí");
  ok(out[0]['Số hóa đơn']==='',"'<Chưa cấp số>' → chưa có hoá đơn");
  ok(out[0]['Nội địa/Quốc tế']==='Quốc tế' && out[0]['Người duyệt chuyến đi']==='A, B' && out[0]['Mã giao dịch (Chiều đi)']==='PNR1',"vé: quốc tế, người duyệt, PNR"); }


// 4) VAT lấy từ vat_amount, không lấy vat_amout_per_traveler (dữ liệu thật booking 220192: per_traveler chỉ 1/3)
{ const out=mod.khachSanSangRaw([{booking_code:'220192',total_amount_vat_excluded:4166666.67,vat_amount:333333.33,vat_amout_per_traveler:111111.11,booking_uts_total_amount_per_traveler:4500000}]);
  ok(out[0]['VAT']===333333 && out[0]['Thành tiền (đã VAT)']===4500000,"VAT theo vat_amount: đã VAT = 4.500.000 đúng tổng theo khách"); }
{ const out=mod.khachSanSangRaw([{booking_code:'X',total_amount_vat_excluded:1000000,booking_uts_total_amount_per_traveler:1080000}]);
  ok(out[0]['VAT']===80000,"thiếu vat_amount: suy VAT từ tổng theo khách"); }
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
