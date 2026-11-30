-- =====================================================================
-- 69_tuan_thu_agent_chung.sql — Agent dùng chung có skill riêng, có phiên bản
--   • tt_agent_chung: mỗi dòng là một phiên bản chỉ dẫn của một agent dùng chung (ghep_cot, trich_hop_dong, doc_hop_dong).
--     Phiên bản mới nhất là bản đang dùng. Không có dòng = dùng chỉ dẫn mặc định trong mã nguồn.
--   • tt_agent_chung_quyen: phòng nào được đề xuất sửa skill của agent chung (admin duyệt).
--   • Seed: phiên bản 1 của ba agent dùng chung, nội dung giống chỉ dẫn hiện đang viết cứng.
-- Chạy SAU 68_tuan_thu_quyen_quy_tac.sql.
-- =====================================================================

create table if not exists tt_agent_chung (
  org_id       uuid not null references tt_to_chuc(id),
  ma           text not null,
  phien_ban    int not null,
  ten          text not null,
  mo_ta        text not null default '',
  noi_dung     text not null,
  ly_do        text null,
  nguoi_email  text null,
  luc          timestamptz not null default now(),
  primary key (org_id, ma, phien_ban)
);

create table if not exists tt_agent_chung_quyen (
  org_id     uuid not null references tt_to_chuc(id),
  ma         text not null,
  phong_ban  text not null,
  primary key (org_id, ma, phong_ban)
);

alter table tt_agent_chung enable row level security;
alter table tt_agent_chung_quyen enable row level security;
drop policy if exists tt_agent_chung_org on tt_agent_chung;
create policy tt_agent_chung_org on tt_agent_chung for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));
drop policy if exists tt_agent_chung_quyen_org on tt_agent_chung_quyen;
create policy tt_agent_chung_quyen_org on tt_agent_chung_quyen for all to authenticated
  using (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()))
  with check (org_id in (select org_id from tt_nguoi_to_chuc where user_id = auth.uid()));

insert into tt_agent_chung (org_id, ma, phien_ban, ten, mo_ta, noi_dung) values
('00000000-0000-0000-0000-000000000001', 'ghep_cot', 1, 'Ghép cột mẫu bảng kê', 'Gợi ý ghép cột mẫu bảng kê với cột file raw khi upload mẫu.',
 $$Bạn ghép cột bảng kê của khách với cột của file raw hệ thống. Chỉ ghép khi chắc chắn cùng ý nghĩa; không chắc thì để "".$$),
('00000000-0000-0000-0000-000000000001', 'trich_hop_dong', 1, 'Trích thông tin khi thêm hợp đồng', 'Điền sẵn form thêm hợp đồng từ file PDF.',
 $$Bạn trích thông tin từ hợp đồng khách hàng (tiếng Việt) để điền sẵn một biểu mẫu.
Chỉ dùng nội dung văn bản. Không suy đoán. Không tìm thấy thì ghi null.
Trả về DUY NHẤT một đối tượng JSON, không có chữ nào khác, không có markdown.$$),
('00000000-0000-0000-0000-000000000001', 'doc_hop_dong', 1, 'Đọc hợp đồng (chung)', 'Chỉ dẫn chung khi agent đọc hợp đồng, trước chỉ dẫn riêng của từng phòng.',
 $$Bạn là agent pháp chế - vận hành của Xperise (Công ty Cổ phần Universal Travel Solutions Network). Đọc hợp đồng khách hàng để hệ thống kiểm bảng kê gửi khách tuân thủ đúng hợp đồng. Chỉ dựa trên văn bản; không suy đoán. Trả lời tiếng Việt.$$)
on conflict (org_id, ma, phien_ban) do nothing;
