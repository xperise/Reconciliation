// Tên khách khác trong nội dung quy tắc (ten-khach-khac.ts)
const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/ten-khach-khac.ts"),"utf8");
const m={exports:{}}; new Function("module","exports",ts.transpileModule(src,{compilerOptions:{module:1,target:99}}).outputText)(m,m.exports);
const {nhacKhachKhac,cheTenKhach}=m.exports;
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};
const ds=[{ma:"VCB",ten:"VIETCOMBANK"},{ma:"NAMABANK",ten:"NAM A BANK"},{ma:"BIDV",ten:"BIDV"}];
const nab={ma:"NAMABANK",ten:"NAM A BANK"};
ok(JSON.stringify(nhacKhachKhac("Chỉ dùng nguồn có thỏa thuận riêng với VCB cho khách VCB",ds,nab))==='["VCB"]',"nhắc VCB ở hợp đồng khách khác");
ok(nhacKhachKhac("Giá phòng không cao hơn giá khách sạn chào trực tiếp",ds,nab).length===0,"không nhắc ai");
ok(nhacKhachKhac("Gửi đầu mối VCB",ds,{ma:"VCB",ten:"VIETCOMBANK"}).length===0,"khách hiện tại không tính");
ok(nhacKhachKhac("mã VCBX không phải VCB? không",[{ma:"VCBX"}],nab).length===1,"VCBX khớp nguyên từ");
ok(nhacKhachKhac("VCBS chứng khoán",[{ma:"VCB"}],nab).length===0,"VCBS không khớp VCB");
ok(nhacKhachKhac("theo vietcombank",ds,nab)[0]==="VCB","tên không phân biệt hoa thường");
ok(nhacKhachKhac("phí 2% ",[{ma:"AB"}],nab).length===0,"mã quá ngắn bỏ qua");
ok(cheTenKhach("thỏa thuận riêng với VCB cho cán bộ VCB (VIETCOMBANK)",{ma:"VCB",ten:"VIETCOMBANK"})==="thỏa thuận riêng với khách cho cán bộ khách (khách)","che tên khách mẫu");
ok(cheTenKhach(null,{ma:"VCB"})==="","rỗng");
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
