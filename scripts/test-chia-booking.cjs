const ts=require("/tmp/node_modules/typescript"),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/statement-map.ts"),"utf8");
const m=src.match(/export function unixSangNgay[\s\S]*?\n}\n/)[0]+src.match(/const so = [^\n]+\n/)[0]+src.match(/const chu = [^\n]+\n/)[0]+src.match(/export function khachSanSangRaw[\s\S]*?\n}\n/)[0];
const mod=new Function("exports",ts.transpileModule(m,{compilerOptions:{module:1,target:99}}).outputText+"; return {khachSanSangRaw};")({});
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};
const rows=[
 {booking_code:'B1',unit_price_vat_excluded:1000,quantity:1,booking_total_room_nights:2},
 {booking_code:'B1',unit_price_vat_excluded:1000,quantity:1,booking_total_room_nights:2},
 {booking_code:'B2',unit_price_vat_excluded:500,quantity:1,booking_total_room_nights:1},
];
const out=mod.khachSanSangRaw(rows);
const tong=out.reduce((a,r)=>a+r['Thành tiền chưa VAT'],0);
ok(tong===1500,`tổng đúng bằng tiền thực tế: booking B1 1000 (2 khách chia đôi) + B2 500 = 1500, được ${tong}`);
ok(out[0]['Thành tiền chưa VAT']===500 && out[1]['Thành tiền chưa VAT']===500,"booking nhiều khách: mỗi dòng nhận phần chia đều");
ok(out[2]['Thành tiền chưa VAT']===500,"booking một khách: giữ nguyên");
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
