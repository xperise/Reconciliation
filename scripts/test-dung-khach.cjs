// Kiểm thử quy tắc KT-08 "đúng khách hàng" (kiem.ts → dungKhach)
const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/kiem.ts"),"utf8");
const m=src.match(/const khoaTen = [\s\S]*?;\n/)[0]+src.match(/export function dungKhach[\s\S]*?\n}\n/)[0];
const mod=new Function("exports",ts.transpileModule(m,{compilerOptions:{module:1,target:99}}).outputText+"; return {dungKhach};")({});
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};
const d=(v)=>({loai:'khach_san',dong:1,v});
const hd={ten_cong_ty:'NGÂN HÀNG TMCP NGOẠI THƯƠNG VIỆT NAM',ten_khac:['VIETCOMBANK'],corporate_id:'C-VCB'};
ok(mod.dungKhach(d({'Tên công ty':'VIETCOMBANK',corporate_id:'C-VCB'}),hd),"dữ liệu API: cùng corporate_id → đúng khách dù tên hiển thị khác tên pháp nhân");
ok(!mod.dungKhach(d({'Tên công ty':'VIETCOMBANK',corporate_id:'C-KHAC'}),hd),"khác corporate_id → sai khách dù trùng tên");
ok(mod.dungKhach(d({'Tên công ty':'Ngân hàng TMCP Ngoại thương Việt Nam'}),hd),"file upload: tên khác chữ hoa / dấu vẫn đúng khách");
ok(mod.dungKhach(d({'Tên công ty':'VIETCOMBANK'}),hd),"file upload: tên hiển thị được chấp nhận");
ok(!mod.dungKhach(d({'Tên công ty':'TOSHIBA'}),hd),"file upload: tên công ty khác → sai khách");
ok(mod.dungKhach(d({'Tên công ty':'VIETCOMBANK',corporate_id:'C-VCB'}),{ten_cong_ty:'X',corporate_id:null})===false,"hợp đồng chưa có corporate_id → quay về so tên");
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
