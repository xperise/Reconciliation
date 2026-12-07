# Kiểm thử tay — Tuân thủ, SQL 90–101

Chạy SQL 90 → 101 theo thứ tự trên Supabase trước. Mỗi mục: **làm gì → mong đợi**. Ghi ✅ / ❌ và ảnh chụp khi lệch.

## Chuẩn bị
- 4 tài khoản trong cùng tổ chức (Cấu hình → Người dùng):
  - **A** — admin;
  - **K1**, **K2** — phòng Kế toán;
  - **D1** — phòng Demand.
- Một hợp đồng **đã hiệu lực** (gọi là HĐ-X), có quy tắc của phòng Demand và Kế toán, **không còn lần chạy chưa gửi**.
- Mỗi bước nhớ kiểm tra chuông thông báo của người liên quan.

## 90 · Lần chạy ghim chuỗi duyệt
1. Tạo lần chạy mới cho HĐ-X → xong thì Admin đổi chuỗi duyệt bảng kê riêng của khách (Chính sách → Duyệt bảng kê).
   → Lần chạy vừa tạo vẫn đi theo chuỗi cũ; lần chạy tạo sau mới theo chuỗi mới.

## 91 · Agent tự rà soát mỗi vòng
1. Kế toán tạo lần chạy → được chuyển ngay tới trang lần chạy.
   → Agent tự rà soát các phòng có bước trong chuỗi (không cần bấm). Mở lại trang không gọi trùng.
2. Tải lại raw → vòng mới → agent rà soát lại.

## 92 · Người đã nghỉ
1. Đặt D1 là người duyệt đích danh ở một cấp (vd. chuỗi đổi tham số). A bấm **Ngưng** D1 ở Cấu hình → Người dùng.
   → A được báo số chỗ đang chỉ định D1. D1 đăng nhập không vào được Tuân thủ.
2. Tạo đề xuất cần cấp có D1.
   → Việc về admin, chuông của A ghi "người duyệt đã ngưng… chuyển cho admin".
3. A bấm **Chuyển việc** D1 → K2.
   → Các chỗ chỉ định D1 đổi sang K2; K2 được báo. **Kích hoạt lại** D1 hoạt động bình thường.

## 93 · Quy tắc chung: trả về
1. Đặt chính sách quy tắc chung loại "sửa" 2 cấp: cấp 1 Kế toán, cấp 2 Demand. K1 đề xuất sửa một quy tắc chung.
2. K2 đồng ý cấp 1 → D1 bấm **Trả về cấp 1** (có lý do).
   → Đề xuất về cấp 1, vòng 2; K2 được báo và duyệt lại.
3. D1 bấm **Trả về người đề xuất** → K1 thấy "bị trả về" ở Việc của tôi, sửa và **Gửi lại** → duyệt lại từ cấp 1.
4. Trả về không ghi lý do → bị chặn.

## 94 · Thông tin chung + đối chiếu
1. A đặt Thông tin chung (Cấu hình → Quy tắc chung → Thông tin chung): tên / MST bên bán, số TK, ngân hàng.
2. Mở một hợp đồng **nháp** có số TK khác → tab Tổng quan có bảng đối chiếu.
   → Trường khớp ghi "kế thừa"; trường khác có 3 lựa chọn. Chưa chọn → nhãn "Chưa xử lý xung đột", **không** chặn kích hoạt.
3. Chọn "Dùng giá trị chung" → tham số nháp đổi, có dòng trong nhật ký tham số (nguồn `doi_chieu_chung`).
4. Hợp đồng đã hiệu lực → chỉ có "Giữ giá trị hợp đồng".

## 95 · Trả về + không duyệt hai cấp liên tiếp (3 luồng)
Dùng chung kịch bản cho từng luồng bên dưới: chuỗi 2 cấp, **cấp 1 = phòng Kế toán, cấp 2 = phòng Kế toán**.
- K1 đồng ý cấp 1 → ở cấp 2 K1 **không** thấy nút / bị báo "không duyệt hai cấp liên tiếp"; K2 duyệt được.
- Nếu cấp 2 chỉ còn K1 (K2 đã ngưng) → chỉ A duyệt thay, quyết định ghi "[admin duyệt thay…]".
- Trả về cấp trước / người đề xuất / gửi lại như mục 93.

### a. Đề xuất sửa quy tắc của khách
- Chính sách (Chính sách → Quy tắc): D1 được **sửa** quy tắc Kế toán, 2 cấp như trên.
- D1 mở HĐ-X → quy tắc Kế toán có nút **Đề xuất sửa** → gửi. Duyệt ở **Việc của tôi → tab Đề xuất sửa / xoá quy tắc** (tab Việc cần làm cũng có dòng nhắc, lọc được theo nhóm).
- Đủ cấp → quy tắc đổi nội dung.

### b. Agent dùng chung
- Chính sách → Agent dùng chung: đặt chuỗi 2 cấp cho một agent; cho phòng Demand đề xuất.
- D1 gửi đề xuất ở Quản lý Agent → Agent chung.
  → K1, K2 (không phải admin) **thấy tab Agent chung** và nút Đồng ý / Từ chối / Trả về.
- Đủ cấp → agent có phiên bản mới. Trả về người đề xuất → D1 thấy "Sửa và gửi lại".

### c. Đổi tham số
- Chính sách → Đổi tham số: đặt chuỗi 2 cấp cho một loại.
- D1 đề xuất đổi tham số ở tab Sửa đổi quy tắc của HĐ-X → khối từng cấp có nút **Trả về cấp N** / **Trả về người đề xuất**.
- Bị trả về → D1 thấy khối **Sửa và gửi lại** ngay dưới đề xuất; gửi lại → vòng 2, quyết định vòng cũ vẫn ở tab Lịch sử thay đổi.
- Loại **không có chuỗi** (duyệt theo phòng): chỉ có Trả về người đề xuất.

## 96 · Xoá quy tắc theo chính sách
1. Chính sách: D1 được **xoá** quy tắc Kế toán, 1 cấp (Kế toán).
   → D1 thấy nút **Đề xuất xoá** ở quy tắc Kế toán của HĐ-X (trước đây người ngoài phòng không thấy nút).
2. D1 đề xuất xoá → K1 duyệt → quy tắc biến mất; đề xuất vẫn xem được (có mã quy tắc) ở Việc của tôi → tab Đề xuất và tab Lịch sử của hợp đồng.
3. HĐ-X còn lần chạy chưa gửi → đề xuất xoá bị chặn với thông báo rõ.
4. Không có chính sách: K1 (phòng sở hữu) bấm **Xoá** → xoá ngay. D1 không có nút.

## 97 · Lần chạy ghim phiên bản quy tắc chung
1. Khách có quy tắc kế thừa bộ chung (nhãn "Chung vX"). Tạo lần chạy → trang lần chạy có dòng "Quy tắc chung đã ghim…" liệt kê mã + phiên bản.
2. Sửa một quy tắc chung đó lên bản mới → mở lại lần chạy cũ.
   → Ghi "(nay vY)" cạnh mã đó và "1 quy tắc chung đã có bản mới sau khi tạo".
3. Lần chạy tự động từ Beautiful (đồng bộ bảng kê) cũng có dòng này, và eyebrow có "chuỗi duyệt ghim lúc tạo".

## Cấp "Chỉ nhận thông tin" (sửa 03/12, không cần SQL)
1. Chính sách: **K1** được sửa quy tắc **Demand**, 2 cấp: **cấp 1 = Demand, chỉ nhận thông tin**; cấp 2 = Kế toán, cần duyệt. K1 gửi đề xuất sửa một quy tắc Demand của HĐ-X.
   → Đề xuất bắt đầu ở **cấp 2** (K2 duyệt, K1 không tự duyệt); D1 nhận chuông "Thông tin…", không có nút quyết định.
2. Mọi cấp đều "chỉ nhận thông tin" → sửa / xoá áp dụng ngay, các cấp được báo tin.

## Chính sách sửa quy tắc: cảnh báo + thử nghiệm
1. Tạo chính sách: người được sửa = K1, cấp 1 = người cụ thể K1 → bấm **Kiểm tra**.
   → Cảnh báo "Cấp 1 chỉ có K1, cũng là người được sửa…". Lưu vẫn được (có hộp xác nhận).
2. Tạo hai chính sách cùng phòng Demand sửa quy tắc Kế toán, số cấp khác nhau → cảnh báo "Trùng phạm vi…" và nói chính sách nào được áp.
3. Khối **Thử nghiệm chính sách**: chọn HĐ-X → một quy tắc Kế toán → D1 → **Thử**.
   → Kết luận cho Sửa và Xoá, chính sách thắng, chính sách bị lấn, bảng cấp + ai duyệt được. Không có gì bị ghi (kiểm tra audit).
4. Ô "Thêm quy tắc" không còn trong form; chính sách cũ có "Thêm" hiện nhãn "(chưa áp dụng)".

## Việc của tôi (gộp trang Đề xuất quy tắc, 03/12)
1. Thanh menu Tuân thủ không còn mục "Đề xuất quy tắc". Mở Việc của tôi → hai tab **Việc cần làm** và **Đề xuất sửa / xoá quy tắc** (số trong ngoặc = việc đang chờ bạn).
2. Tab Việc cần làm có nút lọc Bảng kê / Quy tắc / Đổi tham số / Agent (chỉ hiện nhóm đang có việc).
3. Mở liên kết cũ `/tuan-thu/de-xuat-quy-tac` (trong chuông / email cũ) → tự chuyển sang tab Đề xuất.
4. Admin: đề xuất agent chung có chuỗi cấp không còn hiện hai lần.

## Việc của tôi: duyệt tại chỗ (04/12, không cần SQL)
1. Có đề xuất quy tắc chung / agent chung / đổi tham số chờ K2 (dùng kịch bản mục 93, 95b, 95c) → K2 mở Việc của tôi: có tab **Quy tắc chung**, **Agent chung**, **Đổi tham số** với số việc chờ; tab không có đề xuất liên quan thì ẩn.
2. Trong tab: Đồng ý / Không đồng ý / Trả về cấp N / Trả về người đề xuất chạy như ở trang gốc; trang tự tải lại, việc biến mất khỏi danh sách.
3. D1 bị trả về → tab tương ứng có **Sửa và gửi lại**.
4. Tab Việc cần làm: dòng đề xuất có nút **Duyệt** dẫn tới đúng tab; đổi tham số không chuỗi (duyệt theo phòng) cũng hiện và duyệt được.
5. Thanh menu không còn mục "Quy tắc chung": nằm ở **Cấu hình → Quy tắc chung**. K1 (không phải admin) mở Cấu hình → chỉ thấy tab Quy tắc chung và đề xuất được; liên kết cũ `/tuan-thu/quy-tac-chung` tự chuyển sang tab này.
6. Tốc độ: với ~20 đề xuất đang chờ, trang mở nhanh hơn rõ (trước đây mỗi đề xuất vài truy vấn).

## 98 · Chuỗi duyệt tối đa 4 cấp
1. Chính sách → Duyệt bảng kê: thêm được 4 cấp (Kế toán → Demand → Supply → CEO), nút Thêm cấp tắt ở cấp 4. Tạo lần chạy → duyệt lần lượt 4 cấp → gửi được.
2. Chính sách → Quy tắc: chọn được "4 cấp". Đổi tham số, Agent chung, Quy tắc chung: thêm được tới cấp 4.
3. Chưa chạy SQL 98: lưu chính sách quy tắc 4 cấp / chuyển bảng kê sang cấp 3–4 → báo "Cần chạy SQL 98".

## Đổi tham số: loại thay đổi (04/12, không cần SQL)
1. Tổ chức chưa từng có loại thay đổi → mở Cấu hình → Chính sách: khung "Ai duyệt đổi tham số sau kích hoạt" có 4 loại (Điều khoản tiền, Định mức, Kỳ thanh toán, Mô tả). Đặt 2 cấp cho Điều khoản tiền → Lưu được.
2. Khung "chuỗi duyệt riêng theo khách": ô loại thay đổi có 4 loại.
3. Trang hợp đồng → Đề xuất sửa đổi: chọn được loại; gửi không còn báo "Loại thay đổi không có trong cấu hình".

## 99 · Agent chung: sửa trực tiếp không cần duyệt
1. Chính sách → Ai được sửa agent dùng chung → "Sửa trực tiếp, không cần duyệt": thêm phòng Demand (hoặc người D1) → Lưu.
2. D1 mở Quản lý Agent → Agent chung: nhãn "Được sửa trực tiếp, không cần duyệt", có nút Sửa trực tiếp; lưu (bắt buộc lý do) → phiên bản mới ngay; A nhận chuông "vừa được sửa trực tiếp".
3. Bỏ D1 khỏi danh sách → D1 chỉ còn đề xuất (nếu phòng được đề xuất).

## Bỏ quy tắc 4 phòng, quy tắc chung do admin đặt (07/12, không cần SQL)
1. Thêm / đọc lại hợp đồng: xong chỉ có tóm tắt điều khoản + tham số, trạng thái "Chờ kích hoạt"; trang hợp đồng không còn tab Quy tắc 4 phòng. Người kích hoạt (theo Chính sách kích hoạt) nhận chuông "đã đọc xong".
2. Kích hoạt: bấm được ngay khi đã có tham số (không còn báo "còn N quy tắc chưa đồng ý").
3. Danh sách khách: không còn cột "đã chốt"; Việc của tôi không còn việc "Chốt quy tắc" và tab Đề xuất quy tắc / Quy tắc chung. Chính sách phê duyệt không còn mục sửa / xoá quy tắc.
4. Cấu hình → Quy tắc chung (admin): + Thêm quy tắc chung → lưu → có trong bảng v1; Sửa → v2 + dòng lịch sử; Xoá → mất khỏi bảng, lịch sử ghi "bỏ". Người không phải admin: chỉ xem, không có nút.
5. Agent gợi ý → "Các lần chạy gần đây" (cần đã có lần chạy) và "Skill của phòng": hiện danh sách gợi ý kèm lý do, không nhắc tên khách; Thêm → mở form điền sẵn → Lưu; Bỏ qua → ẩn.
6. Tạo lần chạy → agent rà soát: kết luận dựa trên điều khoản + tham số + quy tắc chung của phòng (hỏi agent "quy tắc chung nào áp cho phòng tôi?" → liệt kê đúng bộ chung).
7. Hợp đồng đã kích hoạt → Sửa đổi: ô "Mục cần sửa" có Chiết khấu, Phí dịch vụ, Tài khoản, Hạn mức, Kỳ, Định mức, Điều khoản khác, hiện "Đang áp dụng" theo tham số; gửi đề xuất được.
8. Chính sách kích hoạt mặc định = người K (không phải CEO) → đọc lại một hợp đồng → K nhận chuông + email "đã đọc xong — chờ kích hoạt", CEO không nhận. Xoá chính sách và không phòng / người nào có quyền kích hoạt → không ai nhận (không tự gửi CEO).

## 100 · Cấu hình Admin và Beautiful
Cần: biến `UTS_BEAUTIFUL_API_URL` (thử staging trước, vd. `https://gw-staging.uts.network/chat-bot`), tài khoản dịch vụ admin là `is_admin` trên Beautiful. Dùng công ty thử (vd. "TEST Level" `2ohFSKFQQoEWuhtdYDRgEFr86Bx`), không thử trên khách thật.
1. Hợp đồng có corporate_id → tab "Cấu hình Admin & Beautiful": dòng Admin và Beautiful có cột Hiện tại; không còn chữ Sheet, không còn nút tải Excel. Đặt sai `UTS_BEAUTIFUL_API_URL` → báo "Không đọc được Beautiful", dòng Admin vẫn hiện.
2. Đối chiếu cột Hiện tại với màn Điều khoản DN trên Beautiful: phí 6 dòng (đã gồm VAT phí), nhóm chiết khấu, ngày bắt đầu kỳ / số ngày hoá đơn / hạn trả / ngày tính kỳ.
3. Cột Sẽ đặt: phí vé nội địa = tham số × 1,08 (vd. 18.519 → 20.000đ mỗi vé); bậc chiết khấu đúng tham số; dòng hợp đồng không quy định ghi "Theo mặc định" (trống) hoặc "Giữ nguyên" (đang có).
4. Bấm Sửa một dòng phí → đổi số, ghi lý do → Lưu: dòng hiện giá trị mới, ghi "Sửa tay: <email>, <giờ> — theo hợp đồng: …"; Nhật ký có dòng Sửa tay (cũ → mới). Bỏ sửa → về giá trị theo hợp đồng, nhật ký có dòng Bỏ sửa tay. Nhập sai (vd. phí % ≥ 100, một dịch vụ ở hai nhóm chiết khấu) → báo lỗi, không lưu.
5. Người Demand (không quản trị / kích hoạt / Kế toán): không thấy nút Sửa.
6. Hợp đồng chưa kích hoạt: nút "Đặt lên Beautiful" khoá, ghi "kích hoạt rồi mới đặt được".
7. Hợp đồng đã kích hoạt, có dòng "Thêm mới / Cập nhật": ô trên bảng ghi "Sẽ thêm lên Beautiful: phí…, chiết khấu…, kỳ & hoá đơn, áp dụng từ dd/mm/yyyy". Sửa "Áp dụng từ ngày" về trước phiên bản mới nhất → nút khoá, báo lý do.
8. Bấm Đặt lên Beautiful → xác nhận → báo "Đã đặt lên Beautiful: …". Màn Điều khoản DN có phiên bản mới đúng ngày, `created_by` = email người bấm. Tải lại trang: các dòng thành "Đã đúng", ô ghi "không có gì cần đặt". Nhật ký có dòng Đặt lên Beautiful · Thành công.
9. Làm Beautiful trả lỗi (vd. sửa tay ngày áp dụng trùng phiên bản đã có trên màn Beautiful sau khi mở trang) → báo lỗi nguyên văn, nhật ký ghi "Lỗi: …", không có phiên bản nửa vời.

## 101 · Đặt lên Admin + ai được đặt
Cần: thử với Corporate API **staging** (`UTS_CORPORATE_API_URL` staging), công ty "TEST Level", đặt `TT_CHO_GHI_ADMIN=1`.
1. Cấu hình → Chính sách phê duyệt → "Ai được đặt cấu hình lên Beautiful / Admin": chưa có dòng → K1 (Kế toán, không quản trị) thấy cả hai nút khoá kèm "Bạn không có quyền…". Thêm "Đặt lên Admin · Mặc định · phòng Kế toán" → K1 bấm được nút Admin, nút Beautiful vẫn khoá. Thêm riêng khách khác cho D1 → D1 chỉ bấm được ở khách đó.
2. Không đặt `TT_CHO_GHI_ADMIN` → nút Admin khoá, ghi "Chưa bật ghi lên Admin".
3. Hợp đồng đã kích hoạt, admin trống: ô Admin ghi "Sẽ ghi lên Admin: hợp đồng, công nợ, gói đối soát riêng, ngày xuất bảng kê". Bấm → xác nhận → "Đã đặt lên Admin: …". Trên admin staging: hợp đồng đúng số / tháng / hạn mức, công nợ, gói riêng mới (tên "<khách> - D30") đã gán, ngày xuất bảng kê. Tải lại: dòng Admin "Đã đúng".
4. Đổi hạn mức trên admin bằng tay → trang báo "Cập nhật" → Đặt lên Admin → chỉ sửa hợp đồng / công nợ, file hợp đồng trên admin còn nguyên.
5. Hợp đồng có số khác admin → dòng "Khác: đặt tay", nút Admin khoá với lý do. Sửa dòng đó bằng số đang có trên admin → hết khoá.
6. Nhật ký: dòng "Đặt lên Admin" có ✓ / ✗ từng bước; bước lỗi hiện thông báo của admin, các bước sau không chạy.
7. Mỗi lần bấm chỉ ghi công ty đang mở (kiểm một công ty khác trên admin không đổi).

