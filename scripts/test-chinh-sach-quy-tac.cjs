const ts=(() => { try { return require("typescript"); } catch { return require("/tmp/node_modules/typescript"); } })(),fs=require("fs"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../src/lib/tuan-thu/chinh-sach-quy-tac.ts"),"utf8");
const M=new Function("exports",ts.transpileModule(src,{compilerOptions:{module:1,target:99}}).outputText+"; return {chonChinhSach, chinhSachKhop, canhBaoChinhSach, chuoiChinhSach};")({});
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
// Thử nghiệm: mọi chính sách khớp, chính sách thắng đứng đầu
const k=M.chinhSachKhop(cs,{id:'lan',phong:'demand'},y);
ok(k.map(x=>x.id).join()==='C,B,A','chinhSachKhop: C thắng, rồi B, A');
// Cảnh báo khi lưu
const tv={demand:['lan','minh'],ceo:['sep']};
const w1=M.canhBaoChinhSach({id:'N',nguoi_loai:'nguoi',nguoi_gia_tri:'sep',phong_quy_tac:'demand',hanh_dong:['sua'],hop_dong_id:null,so_cap:1,cap:[{so:1,loai:'nguoi',gia_tri:'sep'}]},[],tv);
ok(w1.length===1&&/về admin/.test(w1[0]),'cấp chỉ gồm người được sửa → cảnh báo tự duyệt');
const w2=M.canhBaoChinhSach({id:'N',nguoi_loai:'phong',nguoi_gia_tri:'demand',phong_quy_tac:'demand',hanh_dong:['sua'],hop_dong_id:null,so_cap:1,cap:[{so:1,loai:'phong',gia_tri:'ceo'}]},[],tv);
ok(w2.length===0,'cấp là phòng khác → không cảnh báo');
const w3=M.canhBaoChinhSach({id:'N',nguoi_loai:'phong',nguoi_gia_tri:'demand',phong_quy_tac:'demand',hanh_dong:['sua'],hop_dong_id:null,so_cap:1,cap:[{so:1,loai:'phong',gia_tri:'ceo'}],created_at:'2026-02-01'},[{...cs[1],ten:'Lan'}],tv);
ok(w3.length===1&&/Trùng phạm vi/.test(w3[0])&&/"Lan" được áp/.test(w3[0]),'trùng phạm vi, kết quả khác → cảnh báo, người cụ thể thắng');
const w4=M.canhBaoChinhSach({id:'N',nguoi_loai:'phong',nguoi_gia_tri:'demand',phong_quy_tac:'demand',hanh_dong:['xoa'],hop_dong_id:null,so_cap:0,cap:[]},[{...cs[1],ten:'Lan'}],tv);
ok(w4.length===0,'khác hành động → không trùng');
const w5=M.canhBaoChinhSach({id:'N',nguoi_loai:'phong',nguoi_gia_tri:'demand',phong_quy_tac:'demand',hanh_dong:['sua'],hop_dong_id:null,so_cap:1,cap:[{so:1,loai:'phong',gia_tri:'supply'}]},[],tv);
ok(w5.length===1&&/không có ai/.test(w5[0]),'cấp không còn ai hoạt động → cảnh báo');
// Chuỗi chính sách → dạng chung: cấp "chỉ nhận thông tin" thành can:false, chỉ lấy so_cap cấp đầu
const ch=M.chuoiChinhSach([{so:2,loai:'phong',gia_tri:'ceo',che_do:'can_duyet'},{so:1,loai:'phong',gia_tri:'demand',che_do:'nhan_thong_tin'},{so:3,loai:'nguoi',gia_tri:'x'}],2);
ok(ch.length===2&&ch[0].so===1&&ch[0].can===false&&ch[1].can===true&&ch[1].cach==='any','chuoiChinhSach: sắp theo số, cắt so_cap, che_do → can');
console.log(f?`${f} FAIL`:"ALL PASS"); process.exitCode=f?1:0;
