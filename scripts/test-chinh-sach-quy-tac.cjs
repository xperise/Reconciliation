const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/chinh-sach-quy-tac.ts"),"utf8");
const M=new Function("exports",ts.transpileModule(src,{compilerOptions:{module:1,target:99}}).outputText+"; return {chonChinhSach};")({});
const chonChinhSach=M.chonChinhSach;
let f=0; const ok=(c,n)=>{console.log(c?"OK  ":"FAIL",n); if(!c) f++;};
const H='H1';
const cs=[
 {id:'A',nguoi_loai:'phong',nguoi_gia_tri:'demand',phong_quy_tac:'demand',hanh_dong:['sua'],hop_dong_id:null,so_cap:0,created_at:'2026-01-01'},
 {id:'B',nguoi_loai:'nguoi',nguoi_gia_tri:'lan',phong_quy_tac:'demand',hanh_dong:['sua'],hop_dong_id:null,so_cap:1,created_at:'2026-01-02'},
 {id:'C',nguoi_loai:'nguoi',nguoi_gia_tri:'lan',phong_quy_tac:'demand',hanh_dong:['sua'],hop_dong_id:H,so_cap:2,created_at:'2026-01-03'},
];
const y={phongQuyTac:'demand',hopDongId:H,hanhDong:'sua'};
ok(chonChinhSach(cs,{id:'x',phong:'demand'},y).id==='A','người trong phòng Demand → chính sách phòng');
ok(chonChinhSach(cs,{id:'lan',phong:'supply'},y).id==='C','người cụ thể + khách cụ thể thắng');
ok(chonChinhSach(cs,{id:'lan',phong:'supply'},{phongQuyTac:'demand',hopDongId:'H2',hanhDong:'sua'}).id==='B','khách khác → người cụ thể mặc định');
ok(chonChinhSach(cs,{id:'x',phong:'supply'},y)===null,'không khớp → null');
ok(chonChinhSach(cs,{id:'x',phong:'demand'},{phongQuyTac:'demand',hopDongId:H,hanhDong:'xoa'})===null,'hành động không được phép → null');
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
