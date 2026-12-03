const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const root=path.join(__dirname,"..");
const tr=(f,o)=>{fs.writeFileSync(o,ts.transpileModule(fs.readFileSync(path.join(root,f),"utf8"),{compilerOptions:{module:1,target:99}}).outputText);};
// statement-map không phụ thuộc module khác ngoài raw.ts (chỉ dùng hằng số cột) — dựng lại hằng số để kiểm thử độc lập
const raw=fs.readFileSync(path.join(root,"src/lib/tuan-thu/raw.ts"),"utf8");
const cotKs=raw.match(/khach_san: \[([\s\S]*?)\],\n  ve_may_bay/)[1];
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};
const dsKs=[...cotKs.matchAll(/'([^']+)'/g)].map(m=>m[1]);
ok(dsKs.includes("Trip ID")&&dsKs.includes("Ngày giao dịch")&&dsKs.length===20,"cột khách sạn đủ 20 cột bắt buộc");
// Ngày: 1700000000 = 15/11/2023 theo giờ Việt Nam
const src=fs.readFileSync(path.join(root,"src/lib/tuan-thu/statement-map.ts"),"utf8");
const m1=src.match(/export function unixSangNgay[\s\S]*?\n}\n/)[0];
const unixSangNgay=new Function("exports",ts.transpileModule(m1,{compilerOptions:{module:1,target:99}}).outputText.replace("export function","function")+"; return unixSangNgay;")({});
ok(unixSangNgay(1700000000)==="15/11/2023","1700000000 → 15/11/2023 (giờ VN)");
ok(unixSangNgay(null)==="","không có ngày → chuỗi rỗng");
// Mốc kỳ tháng theo giờ Việt Nam
const s2=fs.readFileSync(path.join(root,"src/lib/tuan-thu/statement-sync.ts"),"utf8");
const m2=s2.match(/export function khoangKy[\s\S]*?\n}\n/)[0];
const khoangKy=new Function("exports",ts.transpileModule(m2,{compilerOptions:{module:1,target:99}}).outputText.replace("export function","function")+"; return khoangKy;")({});
const k=khoangKy("2026-10");
ok(new Date((k.tu+7*3600)*1000).toISOString()==="2026-10-01T00:00:00.000Z","kỳ 10/2026 bắt đầu 00:00 giờ VN");
ok(new Date((k.den+7*3600)*1000).toISOString()==="2026-10-31T23:59:59.000Z","kỳ 10/2026 kết thúc 23:59:59 giờ VN");
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
