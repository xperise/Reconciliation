# Thiết kế lại sản phẩm: Workflow Hợp đồng & Bảng kê (người + agent)

_Bản nháp 07/12/2026 · nguồn: sheet "AI workfow" (Lego approach, Rule 1–8, Step 1–12), ảnh chụp nền tảng tham chiếu "người + agent" (mục 2b) và hiện trạng scope Tuân thủ._

---

## 0. Tóm tắt một trang

**Vấn đề:** công ty **thất thoát tiền** khi thu tiền khách hàng ít hơn hợp đồng. Nguyên nhân là chiết khấu và phí đặt sai trên hệ thống, bảng kê tính sai, không ai đối chiếu với hợp đồng. Quy mô hiện tại khoảng 800 khách và 800 yêu cầu mỗi kỳ, nên không thể kiểm tay.

**Giải pháp:** một nền tảng **workflow lắp ghép kiểu Lego**:
- Workflow mẫu có sẵn trong **marketplace**, do chuyên gia soạn.
- Mỗi bước có **người và agent** cùng làm việc.
- Mỗi agent dùng một **mô hình AI** chọn được và tính được chi phí.
- **Quy tắc và kiến thức của agent thuộc về công ty**, không thuộc về cá nhân.
- Mọi hồ sơ nằm trong **Dataroom** có cấu trúc.

**Workflow đầu tiên:** "Hợp đồng → Cấu hình hệ thống → Bảng kê", gồm ba chặng:

1. **Up hợp đồng:** AI đọc hợp đồng, trích tham số, các phòng duyệt rồi kích hoạt.
2. **Set Beautiful / Admin:** so sánh cấu hình hiện tại với tham số hợp đồng, sửa, rồi đặt từng công ty một.
3. **Gửi bảng kê:** app tự sửa và kiểm, các agent rà soát, người duyệt theo chuỗi, rồi gửi khách.

**Ba hành trình người dùng:**
- **A. Admin/CEO khởi tạo:** mô tả vấn đề → chọn workflow trong marketplace → mời người, agent và gán vai trò → kích hoạt.
- **B. Người được mời (vd. Kế toán) nhận việc:** email mời → đăng nhập → xem quy trình → mời hoặc tạo agent → chọn mô hình → đặt quy tắc.
- **C. Vận hành:** up hợp đồng → set Beautiful → gửi bảng kê, lặp lại mỗi kỳ.

---

## 1. Nguyên tắc sản phẩm (từ sheet, Rule 1–8)

| # | Nguyên tắc | Hệ quả thiết kế |
|---|---|---|
| R1 | Từ 1 → 10 → 1.000 workflow | Workflow là **dữ liệu** (mẫu + phiên bản), không viết cứng trong mã. Một công ty chạy nhiều bản của cùng một mẫu, vd. "trip HN" và "trip HCM". |
| R2 | Ba chế độ: chỉ người · chỉ agent · lai | Mỗi bước khai `che_do`: `nguoi`, `agent`, `nguoi_va_agent` (bắt buộc cả hai), hoặc `nguoi_hoac_agent`. Mẫu mặc định của workflow này: **mỗi bước duyệt bắt buộc có cả người và agent**. |
| R3 | Bắt đầu với một người, sau đó mời thêm người và bot | Một mình admin cũng chạy được: admin giữ mọi vai trò trống. Mời dần, vai trò chưa có người thì rơi về admin. |
| R4 | Chuyên gia gợi ý mẫu, người dùng tuỳ biến | Mẫu có `tac_gia` (chuyên gia / xperise / công ty). Khi tuỳ biến, công ty có một **bản riêng** và giữ liên kết tới mẫu gốc để nhận bản cập nhật. |
| R5 | Đổi được mô hình AI; đo chi phí từng lần xử lý | Agent ≠ mô hình. Agent chọn mô hình từ **marketplace mô hình**. Mỗi lần gọi AI ghi token và chi phí. Trước khi kích hoạt có **ước tính chi phí mỗi tháng** cho mỗi workflow. |
| R6 | Người tạo hoặc mời agent của mình; huấn luyện agent; **agent và kiến thức thuộc về công ty** | Agent có `nguoi_phu_trach` nhưng `so_huu = to_chuc`. Người nghỉ việc thì agent ở lại và chuyển người phụ trách (đã có "chuyển việc" — SQL 92). |
| R7 | Người và agent trong mỗi bước nói chuyện được với nhau | Mỗi bước của mỗi yêu cầu có một **luồng trao đổi**. Agent hỏi lại người, người hỏi agent, agent bước sau hỏi bước trước. |
| R8 | Kho lưu trữ: dữ liệu workflow, tài liệu huấn luyện, văn bản đã ký; dữ liệu trích theo mẫu | Có **Dataroom** theo cấu trúc: hợp đồng, phụ lục, thoả thuận NCC, bảng kê. Dữ liệu trích được lưu thành **bản ghi có cấu trúc**, vd. "VCB: nội dung chính". Có **mẫu tài liệu huấn luyện** gợi ý cho từng loại agent. |

Thêm hai nguyên tắc vận hành đã đúc kết từ Tuân thủ:
- **Không làm hàng loạt những việc chạm hệ thống ngoài.** Mỗi lần bấm chỉ đặt cho một công ty, và có nhật ký giá trị cũ.
- **AI đề xuất, người quyết định.** Duyệt khác AI thì phải ghi lý do. Cảnh báo chặn thì không bỏ qua được.

---

## 2. Khái niệm (ngôn ngữ chung của sản phẩm)

| Khái niệm | Định nghĩa | Ví dụ |
|---|---|---|
| **Tổ chức** | Công ty dùng sản phẩm. Mọi dữ liệu nằm trong tổ chức. | UTS |
| **Vấn đề** | Câu mô tả nỗi đau do admin nhập. Dùng để gợi ý workflow. | "Thu khách hàng thiếu so với hợp đồng" |
| **Mẫu workflow** | Thiết kế workflow trong marketplace: các chặng, các bước, vai trò, chế độ người/agent, quy tắc gợi ý, agent gợi ý. | "Hợp đồng & Bảng kê" (tác giả: HNH, CFO) |
| **Workflow của công ty** | Bản cài một mẫu, có phiên bản. Có thể tuỳ biến. | "Bảng kê Travel" |
| **Chặng** | Nhóm bước lớn trong journey. | Up hợp đồng · Set Beautiful · Gửi bảng kê |
| **Bước** | Một điểm cần làm hoặc duyệt. Khai vai trò, chế độ, điều kiện chạy (`luon` / `canh_bao_chan` / `vuot_nguong` / `ngoai_le`), kiểu duyệt (any / all / quorum). | "CAO duyệt bảng kê" |
| **Vai trò** | Vị trí trong workflow, không phải người cụ thể. | Kế toán, CAO, Head of Demand, CEO |
| **Thành viên** | Người hoặc agent được gán vào vai trò. | Trinh (kế toán), "CAO agent" |
| **Agent** | Trợ lý AI thuộc công ty. Có vai trò, kỹ năng (skill có phiên bản), quy tắc, tài liệu huấn luyện, mô hình và người phụ trách. | "Head of Demand agent" |
| **Mô hình** | LLM cụ thể, có giá theo token. | Opus 4.6, GPT‑5 mini |
| **Quy tắc** | Điều kiện máy kiểm được. Có ba cấp: chung của công ty, riêng của phòng/vai trò, riêng của khách. | "Margin VCB 10%", "không cộng VAT thêm" |
| **Nguyên tắc** | Hướng dẫn mềm cho agent: giá trị, đạo đức, ưu tiên. | "Ưu tiên dòng tiền, không nới phí nền tảng" |
| **Yêu cầu** | Một lần chạy workflow cho một khách và một kỳ. | "Bảng kê VCB T11.2026" |
| **Dataroom** | Kho tài liệu và dữ liệu có cấu trúc của tổ chức. | Hợp đồng VCB (PDF) + bản ghi tham số |

---

## 2b. Mô hình tham chiếu: nền tảng làm việc "người + agent" (theo ảnh chụp màn hình 07/12/2026)

Sản phẩm tham chiếu là một nền tảng chat doanh nghiệp, trong đó **agent là thành viên ngang hàng với người**. Thiết kế này **mượn cách tổ chức** của nó; giao diện, tên gọi và nhận diện là của mình.

### 2b.1 Các khối của nền tảng tham chiếu → áp dụng vào sản phẩm

| Khối tham chiếu | Nó làm gì | Áp dụng vào workflow Hợp đồng & Bảng kê |
|---|---|---|
| **Home** (lời chào, bảng tin, lịch hôm nay, việc được giao, nhắc tên, widget tuỳ chọn) | Trang đầu theo người | **Trang chủ theo vai trò** (mục 6) làm bằng widget: _Việc chờ tôi · Yêu cầu bị trả về · Hợp đồng sắp hết hạn · Tiền chặn được tháng này · Chi phí AI · Nhắc tên tôi_. Người dùng tự thêm/bớt widget. Bảng tin nội bộ đăng các sự kiện workflow: "Đã kích hoạt hợp đồng VCB", "Agent CAO lên phiên bản v4". |
| **Org chart** (sơ đồ tổ chức dạng quỹ đạo / cây, lọc theo khối, phóng to theo nhóm) | Ai thuộc nhóm nào | Dùng ở **bước A4 (gán vai trò)**: kéo người hoặc agent từ sơ đồ tổ chức vào vai trò. Agent hiện trên sơ đồ **cạnh người phụ trách**. Có lớp phủ "ai đang giữ vai trò nào trong workflow nào" (sheet: _members board — click Khải — 10 workflows_). |
| **Chat** (kênh / nhóm / tin nhắn, chủ đề trong kênh, tin ghim, `@everyone`) | Nơi người và agent trao đổi | **Mỗi workflow có một kênh**, mỗi **yêu cầu** (vd. "Bảng kê VCB T11") là một **chủ đề** trong kênh. Luồng trao đổi người ↔ agent ở mục 7.3 chính là chủ đề này. Sự kiện hệ thống (nộp, duyệt, trả về, gửi khách) hiện thành **thẻ có nút** trong chủ đề. |
| **Agent là thành viên chat** (có tài khoản, `@mention` được, cùng mô hình quyền như người; dòng "Requested by …"; "personal agent" của một người) | Agent tham gia hội thoại | Gọi agent của bước bằng `@CAO-agent` trong chủ đề. Mỗi câu trả lời của agent ghi **ai yêu cầu** và **thuộc agent của ai**. Agent "cá nhân" của một người được mời vào bước của người đó (R6). |
| **"Show working"** (trạng thái hoàn tất, mô hình, thời gian; token vào / ra / cache, số vòng, số lần gọi công cụ, thời gian ra token đầu) | Minh bạch từng lần chạy | Mỗi kết luận của agent (rà soát bảng kê, đọc hợp đồng, kế hoạch cấu hình) có nút **"Xem cách làm"**. Bấm vào thấy các bước suy luận, công cụ đã gọi và **thẻ token và chi phí** (R5). Dữ liệu lấy từ `ai_chi_phi`. |
| **Lệnh gạch chéo** (`/remind`, `/poll`, `/ai @agent`, `/schedule`, `/daily`…) | Thao tác nhanh trong ô chat | Lệnh nghiệp vụ trong chủ đề yêu cầu: `/duyet [ý kiến]`, `/tra-ve [lý do]`, `/hoi @agent [câu hỏi]`, `/nhac @người [khi nào]`, `/bang-ke [khách] [kỳ]` (tạo yêu cầu), `/hop-dong [khách]` (mở hợp đồng trong Dataroom). |
| **Chi tiết chủ đề** (ứng dụng nghiệp vụ gắn vào kênh, thao tác nhanh: tệp, tài liệu, Tài liệu nội bộ / KB) | Ngữ cảnh của kênh | Bảng bên phải của chủ đề yêu cầu gồm: **hợp đồng và tham số hiệu lực**, **kế hoạch cấu hình** (Hiện tại / Sẽ đặt), **tệp bảng kê**, **chuỗi duyệt và bước hiện tại**. Ứng dụng gắn vào kênh workflow: _Dataroom_, _Quy tắc_, _Chi phí_. Agent đề nghị **"lưu vào Tài liệu nội bộ của kênh"** khi có người gửi quy trình hoặc hợp đồng, như agent trong ảnh tham chiếu hỏi lưu quy trình cấp tài khoản vào KB. |
| **Agents** (danh bạ agent, đã cài / bot của tôi, "Create bot 1/10", mỗi thẻ ghi nhà cung cấp + mô hình) | Quản lý agent | **Marketplace agent + agent của công ty** (mục 7). Có hạn mức số agent mỗi người được tạo. |
| **Trang agent** (loại cá nhân/chung, trạng thái, workspace, **chủ sở hữu**, cách kích hoạt; kênh ngoài Telegram / Zalo / Teams; danh sách skill; quyền "admin workspace đã duyệt"; **chọn nhà cung cấp → mô hình** kèm khả năng và giá mỗi triệu token; tiêu đề, thẻ; **mức dùng 24h / 7 ngày / 30 ngày**: chi phí, token, số lần chạy, lỗi, độ trễ; **persona SOUL.md** với các persona nhanh) | Cấu hình một agent | Trang agent của mình có đủ các khối này, thêm 3 khối riêng cho nghiệp vụ: **Quy tắc cứng** (máy kiểm), **Ví dụ huấn luyện** (mục 7.4) và **Độ chính xác** (tỷ lệ người đồng ý theo bước). Persona được lưu thành tệp `SOUL.md` có phiên bản; đây là chỗ đặt **nguyên tắc mềm và giá trị công ty**. |
| **Kết nối kênh ngoài** (Telegram bot token, danh sách người / nhóm được phép, mặc định chặn hết, giới hạn tin nhắn mỗi phút) | Agent chat ngoài nền tảng | Giai đoạn 3: cho người duyệt nhận thẻ duyệt và trả lời qua **Zalo / Teams**. Mặc định **chặn tất cả**, chỉ mở theo danh sách. Thao tác ghi (duyệt, đặt cấu hình) vẫn bắt buộc mở web. |
| **Skills** (marketplace skill: tất cả / đã cài / của tôi / được chia sẻ / công khai; Import, Create; mỗi skill có phiên bản, tác giả, số công cụ) | Kỹ năng tách khỏi agent | **Skill là đối tượng riêng, cài lên agent.** Một agent có nhiều skill, một skill cài lên nhiều agent. Skill nghiệp vụ có sẵn: _Đọc hợp đồng_, _Trích tham số_, _Ghép cột bảng kê_, _Rà soát bảng kê theo quy tắc_, _Kế hoạch cấu hình Beautiful/Admin_, _Phân loại phản hồi khách_, _Đối chiếu sao kê_. |
| **Trang skill** (`SKILL.md` hướng dẫn; danh sách **công cụ gắn nhãn Read-only / Writes data / Unknown risk**; tham số như `#focusProject`; tệp kèm; lịch sử phiên bản; **Remix**; **Cài lên bot khác**; "Your installations", với cài đặt đã chỉnh hiện nhãn _modified_ so với bản phát hành) | Cấu hình một skill | Giữ nguyên mô hình này: `SKILL.md` + công cụ + tham số + tệp + phiên bản. **Nhãn rủi ro công cụ** là quy tắc cốt lõi: công cụ _Writes data_ (đặt Beautiful, đặt Admin, gửi email khách, kích hoạt hợp đồng) **luôn chờ người xác nhận**; agent không tự chạy. Tham số skill dùng cho thứ riêng theo khách, vd. `#khach`, `#nguong_tu_gui`. |
| **Connectors** (Gmail, Calendar, Drive, ERP; OAuth hoặc token cá nhân; "mỗi người tự kết nối"; danh sách công cụ đọc / ghi; admin bật cho workspace) | Hệ thống ngoài | Các connector của sản phẩm: **Beautiful Ledger API**, **Admin system (Corporate API)**, **Gmail** (gửi bảng kê, đọc phản hồi), **Google Drive** (lấy raw), **Master Data**. Mỗi connector liệt kê công cụ kèm nhãn đọc / ghi. Admin bật connector cho tổ chức. Connector ghi ra ngoài (Beautiful / Admin) **dùng khoá của tổ chức**, không dùng khoá cá nhân, và chịu chính sách "ai được bấm" (SQL 101). |
| **Remote Control** (bot làm việc trong một thư mục trên máy người dùng) | Truy cập dữ liệu cục bộ | Không cần ở giai đoạn đầu. Có thể dùng cho kế toán lấy raw từ thư mục máy hoặc ổ mạng nội bộ. Để ở mục câu hỏi mở. |
| **Workflows** ("trigger → skill → condition → output", nhiều bot phối hợp trong một luồng; tổng số lần chạy / token / chi phí; mặc định riêng tư) | Tự động hoá | Đây là **lõi của sản phẩm**. Định nghĩa workflow (mục 8, `wf_*`) được biểu diễn đúng theo khung **Kích hoạt → Bước (skill của agent + người duyệt) → Điều kiện → Đầu ra**, xem 2b.2. Khác nền tảng tham chiếu ở hai điểm: workflow **thuộc tổ chức, không riêng tư**; và có **bước người duyệt** là khối hạng nhất. |
| **Nút trợ lý nổi** (góc phải dưới, mọi trang) | Hỏi AI ở bất cứ đâu | Trợ lý của sản phẩm: "vì sao bảng kê này bị chặn?", "khách nào chưa có cấu hình Beautiful khớp?". Nó trả lời theo dữ liệu người hỏi được xem. |

### 2b.2 Workflow theo khung Kích hoạt → Bước → Điều kiện → Đầu ra

```
KÍCH HOẠT                    BƯỚC                                   ĐIỀU KIỆN                      ĐẦU RA
────────────────────────     ───────────────────────────────────    ───────────────────────────    ─────────────────────────
Tải hợp đồng lên Dataroom →  @agent-đọc-hợp-đồng [skill Trích      → độ tin cậy < 0,8 ở trường     → bản nháp tham số
                             tham số] + Kế toán xem lại                nào → hỏi người                 + thẻ trong chủ đề
Bản nháp tham số          →  @agent-Demand / Supply [skill Rà       → vượt trần của phòng → chặn    → tham số đã duyệt
                             soát tham số] + Trưởng phòng duyệt
Hợp đồng kích hoạt        →  @agent-cấu-hình [skill Kế hoạch        → có dòng Xung đột → giao người → kế hoạch cấu hình
                             cấu hình] (chỉ đọc connector)
Người bấm "Đặt lên…"      →  Công cụ ghi Beautiful / Admin          → theo chính sách ai được bấm   → nhật ký + đọc lại
                             (Writes data, chờ xác nhận)
Lịch hằng tháng / tải raw →  App sửa + kiểm → @CAO-agent → CAO      → tổng > ngưỡng / có ngoại lệ   → bảng kê đã duyệt
                             → @HoD-agent → HoD → (@CEO-agent → CEO)  → thêm bước CEO
Bảng kê đã duyệt          →  Công cụ gửi Gmail (Writes data)        → khách bật tự gửi + đủ điều   → email khách
                                                                       kiện → bỏ bước CEO
Email phản hồi của khách  →  @agent-phân-loại [skill Phân loại]     → khiếu nại → mở yêu cầu sửa   → đóng kỳ / sửa đổi
```

Mỗi ô "Bước" là một cặp **skill của agent + vai trò người**, khớp với cột chế độ ở R2. Trình sửa workflow (mục 3, bước A3) dùng đúng các ô này để kéo thả.

### 2b.3 Những điểm **không** mượn
- **Workflow riêng tư theo người tạo:** ở sản phẩm này workflow, agent và skill **thuộc tổ chức** (R6).
- **Agent ghi dữ liệu trực tiếp khi có quyền workspace:** ở đây mọi công cụ _Writes data_ chạm tiền hoặc khách đều cần **người bấm**, và chạy **từng công ty một**.
- **Mỗi người tự kết nối connector bằng khoá cá nhân** cho Beautiful / Admin: các hệ thống này dùng khoá tổ chức, kèm nhật ký ai bấm.

---

## 3. Hành trình A — Admin khởi tạo workflow

Persona: CEO hoặc admin công ty, vào website lần đầu.

### A1. Đăng nhập lần đầu → màn "Bạn đang gặp vấn đề gì?"
- Một ô nhập tự do và các **gợi ý chip**: "Thu thiếu tiền so với hợp đồng" · "Bảng kê gửi chậm" · "Cấu hình giá sai trên hệ thống" · "Duyệt chi phí công tác".
- Có lối tắt **"Vào thẳng marketplace"** (sheet: _Jump directly_).
- AI đọc mô tả và trả về:
  - tóm tắt vấn đề;
  - ước lượng mức thiệt hại, nếu người dùng nhập số khách và doanh thu;
  - **1 workflow đề xuất** và 2 phương án khác, kèm lý do.
- Có thể **so với công ty cùng ngành, cùng quy mô**, vd. "các công ty travel 500–1.000 khách thường dùng mẫu này". Giai đoạn đầu dùng số liệu do xperise soạn, chưa lấy từ khách thật.

### A2. Marketplace workflow
Mỗi thẻ mẫu hiển thị:
- tên, tác giả (chuyên gia / xperise), số công ty đang dùng;
- **sơ đồ chặng → bước**;
- chế độ mỗi bước (người / agent / cả hai);
- các vai trò cần có;
- agent gợi ý cho từng vai trò;
- **chi phí AI ước tính mỗi tháng**, theo số khách × số kỳ × mô hình;
- thời gian thiết lập ước tính.

Mở chi tiết mẫu "Hợp đồng & Bảng kê":

```
Chặng 1 · Up hợp đồng
  1.1 Kế toán tải hợp đồng           [người]           agent: Đọc hợp đồng (trích tham số)
  1.2 Phòng nghiệp vụ duyệt tham số   [người + agent]   agent: Demand / Supply
  1.3 Kích hoạt                       [người]           quyền kích hoạt
Chặng 2 · Set Beautiful / Admin
  2.1 So sánh hiện tại ↔ tham số      [agent]           agent: Cấu hình
  2.2 Sửa và duyệt cột "Sẽ đặt"       [người + agent]
  2.3 Đặt lên Beautiful / Admin       [người]           từng công ty, có nhật ký
Chặng 3 · Gửi bảng kê (mỗi kỳ)
  3.1 Kế toán nộp bảng kê             [người]           app tự sửa + kiểm
  3.2 CAO agent → CAO                 [người + agent]
  3.3 Head of Demand agent → HoD      [người + agent]
  3.4 CEO agent → CEO                 [người + agent]   (bỏ qua khi khách đủ điều kiện tự gửi)
  3.5 Gửi khách                       [hệ thống]
```

Nút: **Dùng mẫu này** · **Tuỳ biến trước khi dùng**.

### A3. Tuỳ biến (tuỳ chọn)
- Kéo thả bước; đổi chế độ người/agent; thêm hoặc bỏ bước duyệt; đặt điều kiện chạy (vd. chỉ khi tổng > 500 triệu).
- Bộ kiểm hợp lệ báo lỗi:
  - bước duyệt không có ai;
  - chặng cuối không có bước gửi;
  - bước bắt buộc "người + agent" mà thiếu một bên.
- Lưu thành **workflow của công ty, phiên bản 1**.

### A4. Mời người và agent, gán vai trò
Màn có một bảng: **Vai trò → Người → Agent**.

| Vai trò | Người | Agent | Ghi chú |
|---|---|---|---|
| Kế toán | Trinh (email) | Agent đọc hợp đồng (marketplace) | |
| CAO | _chưa có → admin giữ_ | CAO agent (tạo mới) | |
| Head of Demand | Khải (email) | _để Khải tự chọn_ | |
| CEO | Nhật Hạnh (email) | CEO agent | |

- Mời **người**:
  - nhập email và vai trò;
  - chọn _"có quyền duyệt"_ hoặc _"chỉ theo dõi"_ (sheet: _approval or not_).
- Hỏi **"Bạn có muốn chọn agent cho vai trò này không?"** với ba lựa chọn:
  - **Chọn từ marketplace agent** (lọc theo vai trò);
  - **Để người được mời tự chọn** (mặc định khi đã mời người);
  - **Không dùng agent**. Lựa chọn này không có với bước bắt buộc "người + agent".
- Mời **agent**: agent từ marketplace được **cài vào công ty** thành một bản sao thuộc công ty, rồi gán vai trò. Admin là người phụ trách tạm thời.

### A5. Thiết lập quy tắc chung (tuỳ chọn, làm sau được)
- Thông tin chung của bên bán: tên, mã số thuế, tài khoản ngân hàng (đã có: Thông tin chung, SQL 94).
- Quy tắc chung áp cho mọi agent (đã có: `tt_quy_tac_chung`, SQL 88).
- Chọn **mô hình mặc định** của công ty và đặt **trần chi phí AI mỗi tháng**.

### A6. Kích hoạt workflow
Màn **kiểm tra trước khi chạy**:
- Vai trò nào chưa có người, sẽ do admin giữ.
- Bước nào chế độ "người + agent" mà thiếu agent.
- Đã kết nối hệ thống ngoài chưa: Gmail gửi khách, Beautiful API, Admin API.
- **Ước tính chi phí AI mỗi tháng** theo mô hình đã chọn.

Bấm **Kích hoạt** thì:
1. workflow chuyển `dang_chay`;
2. hệ thống **gửi email mời từng người**;
3. tạo việc "Hoàn tất thiết lập vai trò" cho mỗi người được mời.

Admin thấy **bảng tiến độ thiết lập**, ghi rõ ai đã nhận lời và vai trò nào đã sẵn sàng.

---

## 4. Hành trình B — Người được mời (vd. Kế toán) thiết lập vai trò

### B1. Email mời
- Tiêu đề: _"[UTS] Mời bạn tham gia workflow Hợp đồng & Bảng kê — vai trò Kế toán"_.
- Nội dung:
  - ai mời;
  - workflow làm gì, tóm tắt 3 chặng;
  - **việc của bạn ở đâu trong quy trình**;
  - thời gian thiết lập khoảng 10 phút;
  - nút **Nhận lời**.
- Liên kết có hạn và chỉ dùng một lần (đã có `tt_loi_moi`). Hết hạn thì admin gửi lại.

### B2. Đăng nhập theo vai trò
- Đăng nhập bằng Google hoặc email, với tài khoản đúng email được mời.
- Vào thẳng **"Thiết lập vai trò Kế toán"**: một wizard 4 bước, lưu dở được.

### B3. Wizard bước 1 — Hiểu quy trình
- Sơ đồ workflow, **tô đậm các bước của mình**, với nhãn "bạn làm gì · nhận gì từ ai · giao gì cho ai".
- Với từng bước của mình: đầu vào, đầu ra, SLA, ví dụ đã làm xong.
- Ô **"Mô tả quy trình bạn đang làm thực tế"**, cho nhập tự do hoặc dán checklist. AI so với mẫu rồi **đề xuất chỉnh sửa**. Đề xuất gửi admin duyệt, không tự đổi workflow.

### B4. Wizard bước 2 — Agent của bạn
Chọn một trong ba cách:
1. **Dùng agent bạn đã có.** Agent này đã thuộc công ty, thường do bạn phụ trách từ workflow khác.
2. **Chọn từ marketplace, cùng vai trò.** Danh sách các **agent nghiệp vụ** của vai trò Kế toán, vd. "Đọc hợp đồng", "Ghép cột bảng kê", "Kiểm VAT", "Đối chiếu sao kê". Mỗi agent có mô tả, kỹ năng, độ chính xác trên bộ thử, chi phí mỗi lần chạy và đánh giá.
3. **Tạo agent mới** từ mẫu vai trò. Bạn đặt tên, chọn kỹ năng, tải tài liệu huấn luyện (xem B6).

Với mỗi **bước** của vai trò, hệ thống gợi ý:
- **Có cần agent không:**
  - bắt buộc với bước "người + agent";
  - "nên có" khi bước có nhiều thao tác lặp, vd. kiểm 800 bảng kê;
  - "không cần" với bước thuần thao tác, vd. bấm gửi.
- **Mô hình phù hợp**, kèm lý do và chi phí:
  - đọc PDF hợp đồng dài → mô hình mạnh;
  - phân loại email → mô hình nhỏ, rẻ;
  - rà soát bảng kê → mô hình vừa, có công cụ tính toán.

| Bước | Agent gợi ý | Mô hình gợi ý | Chi phí ước tính/tháng |
|---|---|---|---|
| 1.1 Tải hợp đồng | Đọc hợp đồng | Mô hình mạnh (đọc PDF) | ~X đ (40 hợp đồng mới/tháng) |
| 3.1 Nộp bảng kê | Ghép cột + Kiểm VAT | Mô hình vừa | ~Y đ (800 bảng kê) |

### B5. Wizard bước 3 — Đặt quy tắc
Hệ thống gợi ý quy tắc cho vai trò theo ba nguồn:
- mẫu workflow;
- quy tắc chung của công ty;
- **lịch sử cảnh báo** của 40 lần chạy gần nhất (đã có: `goiYQuyTacChung`).

Quy tắc chia hai loại:
- **Cứng** (máy kiểm, chặn được), vd. "Tổng bảng kê lệch quá 0,5% so với raw → chặn gửi".
- **Mềm** (nguyên tắc cho agent), vd. "Khi phí dịch vụ khác hợp đồng, luôn hỏi Demand trước khi tự sửa".

Ví dụ theo sheet:
- **Khải (Head of Demand):** quy tắc dòng tiền, phí nền tảng, nguyên tắc bán hàng.
- **CEO agent:** "margin khách VCB 10%", "không cộng thêm VAT".

Quy tắc riêng một khách gắn vào hợp đồng của khách đó. Quy tắc của phòng gắn vào vai trò.

Mỗi quy tắc có:
- phạm vi (công ty / vai trò / khách);
- hiệu lực từ ngày;
- người đặt;
- phiên bản.

Quy tắc **thuộc về công ty**: người nghỉ thì quy tắc vẫn còn (R6, ô G33 của sheet).

### B6. Wizard bước 4 — Huấn luyện agent (tuỳ chọn)
- Tải tài liệu: quy trình nội bộ, hợp đồng mẫu, bảng kê đã duyệt, email xử lý khiếu nại.
- Hệ thống đưa **mẫu tài liệu huấn luyện** cho vai trò (R8). Ví dụ với CAO: "các tình huống bạn từ chối bảng kê + lý do".
- **Thử agent** trên 3 bảng kê cũ. Người dùng xem kết luận của agent, sửa, và lưu phần sửa thành ví dụ huấn luyện.
- Mỗi lần huấn luyện tạo **phiên bản skill mới** (đã có `tt_skill`). Lần chạy ghim phiên bản skill để truy vết.

Hoàn tất thì vai trò chuyển **Sẵn sàng**, và admin được báo.

---

## 5. Hành trình C — Vận hành (start journey)

### C1. Chặng 1: Up hợp đồng
**Người:** Kế toán. **Agent:** Đọc hợp đồng, agent phòng nghiệp vụ.

1. Kế toán vào **Dataroom → Hợp đồng → Thêm**, kéo thả PDF (kèm phụ lục).
2. **Agent đọc hợp đồng:**
   - trích thông tin khách: tên, mã số thuế, địa chỉ;
   - trích ngày ký, hiệu lực, hạn mức công nợ, kỳ hoá đơn;
   - trích **tham số máy**: chiết khấu khách sạn / vé theo bậc, phí vé theo nhóm hành trình, rebate, phạt chậm trả.
   - Mỗi giá trị kèm **trích dẫn trang/đoạn** và độ tin cậy.
3. Hệ thống:
   - khớp khách với Master Data (`billing_groups` / `customers`). Chưa có thì đề xuất tạo;
   - đối chiếu với **Thông tin chung** của bên bán. Lệch thì cho chọn giá trị chung hoặc giữ giá trị trên hợp đồng.
4. Bản nháp vào trạng thái **Chờ duyệt tham số**. Phòng Demand / Supply (người + agent) xem từng tham số:
   - agent so với hợp đồng cùng ngành và quy tắc của phòng, rồi gắn cờ, vd. "chiết khấu 12% vượt trần 10% của Demand";
   - người duyệt, sửa (ghi lý do) hoặc trả về.
   - Trao đổi ngay trên tham số: người hỏi agent "vì sao bạn đọc là 12%?", agent trả lời kèm trích dẫn (R7).
5. Người có quyền kích hoạt bấm **Kích hoạt**. Tham số có phiên bản và **hiệu lực từ** ngày cụ thể.
6. Kết quả: hợp đồng ở Dataroom có **bản ghi có cấu trúc** (R8), sẵn sàng cho chặng 2.

> Ngoại lệ (sheet Step 6): khi kế toán nộp bảng kê mà khách **chưa có hợp đồng** trong Dataroom, hệ thống **yêu cầu tải hợp đồng đã ký** trước khi đi tiếp.

### C2. Chặng 2: Set Beautiful / Admin
**Người:** người được chính sách cho phép đặt cấu hình. **Agent:** Cấu hình.

1. Ngay khi hợp đồng kích hoạt, agent tạo **kế hoạch cấu hình**. Kế hoạch là một bảng 3 cột:
   - **Hiện tại:** đọc từ Admin system và Beautiful;
   - **Tham số:** lấy từ hợp đồng;
   - **Sẽ đặt:** mặc định bằng Tham số, sửa tay được và có log ai sửa.
2. Mỗi dòng mang một nhãn: _Thêm mới / Đã khớp / Cập nhật / Xung đột / Mặc định / Giữ nguyên / Điền tay_. Agent giải thích các dòng **Xung đột**, vd. số hợp đồng trên Admin khác số trên hợp đồng.
3. Người duyệt cột "Sẽ đặt" rồi bấm **Đặt lên Beautiful** hoặc **Đặt lên Admin**:
   - **mỗi lần chỉ một công ty**, không đặt hàng loạt;
   - chỉ đẩy các dòng đang khác;
   - có hộp xác nhận liệt kê từng thay đổi;
   - nhật ký lưu giá trị cũ, lệnh đã gửi và kết quả từng bước.
4. Sau khi đặt, agent **đọc lại** hệ thống để xác nhận đã khớp và đánh dấu dòng **Đã khớp**.
5. Việc định kỳ (agent): mỗi tuần quét các hợp đồng đã kích hoạt, phát hiện **lệch cấu hình** (ai đó sửa tay trên Admin) rồi tạo việc cho người phụ trách. Agent chỉ báo, không tự sửa.

> Đã có trong mã: `ke-hoach-cau-hinh.ts`, `ke-hoach-server.ts`, `datLenBeautiful`, `datLenAdmin`, chính sách `tt_chinh_sach_dat_cau_hinh` (SQL 100–101).

### C3. Chặng 3: Gửi bảng kê (mỗi kỳ)
Theo sheet Step 6–12, ví dụ khách VCB.

1. **Kế toán (Trinh) nộp bảng kê VCB T11.** Có hai cách: tải raw, hoặc kéo từ nguồn dữ liệu đã kết nối.
2. **Hệ thống kiểm:**
   - có hợp đồng VCB đã kích hoạt chưa (chưa có → yêu cầu tải, xem C1);
   - có tham số hiệu lực cho kỳ này chưa;
   - **tự sửa** chiết khấu, phí, tổng theo hợp đồng, ghi nhật ký từng ô;
   - **cảnh báo** kèm số dòng raw;
   - dựng bảng kê theo mẫu khách.
3. Kế toán **xem lại lần cuối** rồi **nộp sang bước duyệt** (Step 6, _Final review and submit_).
4. **CAO agent nhận yêu cầu** (Step 7):
   - kiểm theo **quy tắc do CAO huấn luyện**;
   - kết luận **Đồng ý / Từ chối / Cần thêm thông tin**, kèm lý do và trích dẫn;
   - "Cần thêm thông tin" mở luồng trao đổi với kế toán.
5. **CAO (người)** (Step 8) xem kết luận của agent đặt cạnh kết luận theo luật cứng, rồi quyết định. Duyệt khác agent thì bắt buộc ghi ý kiến; ý kiến này thành dữ liệu huấn luyện.
6. **Head of Demand agent → Head of Demand** (Step 9): làm tương tự, theo quy tắc dòng tiền và phí nền tảng.
7. **CEO agent → CEO**, chỉ chạy khi điều kiện bước thoả, vd. vượt ngưỡng hoặc có ngoại lệ. Khách bật **tự gửi** và đủ điều kiện thì bỏ qua bước CEO (đã có: `duocTuGui`).
8. **Gửi khách** (Step 12): email kèm bảng kê qua Gmail. Theo dõi phản hồi (WF2) và nhắc leo thang (WF4).
9. Phản hồi của khách:
   - **khiếu nại** → tạo yêu cầu sửa đổi, đi lại chuỗi duyệt rút gọn;
   - **đồng ý** → đóng kỳ.

**Quy mô 800 khách:** chặng 3 chạy **song song từng khách**. Hộp việc của mỗi người gom theo khách hoặc theo kỳ, sắp theo mức rủi ro:
- yêu cầu agent đã "Đồng ý" và không có cảnh báo → nằm ở **làn nhanh**, duyệt theo lô được;
- yêu cầu có cảnh báo hoặc xung đột → mở từng cái.

Việc duyệt bảng kê vẫn là quyết định nội bộ nên cho duyệt theo lô. Việc chạm hệ thống ngoài (chặng 2) thì không làm theo lô.

---

## 6. Kiến trúc thông tin (màn hình)

Thanh điều hướng dọc bên trái giống nền tảng tham chiếu, gồm **Home · Chat · Workflows · Agents · Skills · Connectors · Dataroom · Thêm · Thông báo**. Nút trợ lý nổi có ở mọi trang.

```
Home (Trang chủ theo vai trò, widget)
├─ Bảng tin                — sự kiện workflow, thông báo nội bộ
├─ Sơ đồ tổ chức           — người + agent; bấm một người → workflow, vai trò, agent họ phụ trách
├─ Việc của tôi            — việc chờ tôi và chờ agent của tôi, theo rủi ro / SLA
└─ Yêu cầu                 — đang chạy và đã xong (sheet: Current and past approval requests)

Chat
├─ Kênh theo workflow      — mỗi yêu cầu là một chủ đề
│   └─ Chủ đề yêu cầu      — dòng thời gian, thẻ duyệt, kết luận người/agent ("Xem cách làm" + token/chi phí),
│                             bảng bên phải: hợp đồng, kế hoạch cấu hình, tệp, chuỗi duyệt
├─ Nhóm                    — trao đổi theo phòng
└─ Tin nhắn                — nhắn trực tiếp người hoặc agent

Workflows
├─ Marketplace             — mẫu workflow
├─ Của công ty             — đã cài, phiên bản, trạng thái thiết lập; tổng lần chạy / token / chi phí
└─ Trình sửa               — Kích hoạt → Bước (skill + vai trò) → Điều kiện → Đầu ra

Agents
├─ Danh bạ                 — tất cả / của tôi / marketplace; mỗi thẻ: vai trò, nhà cung cấp, mô hình
└─ Trang agent             — chủ sở hữu (tổ chức) + người phụ trách, skill, mô hình, persona SOUL.md,
                              quy tắc cứng, ví dụ huấn luyện, độ chính xác, mức dùng 24h/7/30 ngày, kênh ngoài

Skills
├─ Thư viện                — tất cả / đã cài / của tôi / được chia sẻ / marketplace
└─ Trang skill             — SKILL.md, công cụ (Chỉ đọc / Ghi dữ liệu / Chưa rõ rủi ro), tham số, tệp, phiên bản,
                              nơi đã cài (đánh dấu bản đã chỉnh), Remix, Cài lên agent khác

Connectors                 — Beautiful, Admin system, Gmail, Drive, Master Data; công cụ đọc/ghi; admin bật

Dataroom
├─ Hợp đồng · Phụ lục · Thoả thuận NCC · Bảng kê · Tài liệu huấn luyện · Văn bản đã ký
└─ Dữ liệu có cấu trúc     — bản ghi trích từ tài liệu (vd. VCB: nội dung chính)

Thêm
├─ Quy tắc                 — chung / theo vai trò / theo khách; lịch sử
├─ Mô hình                 — nhà cung cấp → mô hình, khả năng, giá mỗi triệu token, mô hình mặc định
├─ Chi phí                 — token và tiền theo workflow / agent / mô hình / tháng; trần chi phí
└─ Cài đặt                 — tổ chức, chính sách quyền (ai được bấm đặt cấu hình…), hạn mức tạo agent
```

**Trang chủ theo vai trò:**
- **Admin/CEO:** tiền thất thoát đã chặn được trong tháng, yêu cầu chờ mình, tiến độ thiết lập, chi phí AI.
- **Kế toán:** bảng kê đến hạn, yêu cầu bị trả về, hợp đồng thiếu.
- **CAO / HoD:** hàng đợi duyệt theo rủi ro, tỷ lệ đồng ý với agent.

---

## 7. Agent — thiết kế chi tiết

### 7.1 Cấu tạo một agent
```
Agent (@ten, thành viên chat như người)
├─ Định danh: tên, @handle, vai trò, loại (cá nhân / chung), người phụ trách, sở hữu = tổ chức, trạng thái
├─ Persona SOUL.md (có phiên bản): giọng, vai trò, nguyên tắc mềm, giá trị công ty; persona nhanh làm điểm xuất phát
├─ Mô hình: nhà cung cấp → mô hình (khả năng: công cụ, suy nghĩ mở rộng, đọc ảnh/PDF; giá mỗi triệu token) + mô hình dự phòng
├─ Skills đã cài (mỗi skill: SKILL.md + công cụ + tham số + tệp, có phiên bản; bản cài có thể chỉnh → "đã chỉnh")
├─ Quy tắc cứng (máy kiểm) — không nằm trong lời dặn, chạy ngoài mô hình
├─ Kiến thức: tài liệu huấn luyện, ví dụ đã sửa, Tài liệu nội bộ (KB) của kênh
├─ Công cụ (đến từ skill + connector): Chỉ đọc (chạy ngay) / Ghi dữ liệu (chờ người xác nhận) / Chưa rõ rủi ro (coi như ghi)
├─ Cách gọi: @mention trong chủ đề, nhắn trực tiếp, hoặc bước workflow tự gọi
├─ Quyền: admin tổ chức duyệt agent trước khi dùng trong workflow
└─ Đo lường: mức dùng 24h / 7 / 30 ngày — chi phí, token vào/ra, số lần chạy, lỗi, độ trễ; tỷ lệ người đồng ý theo bước
```

### 7.2 Nguồn gốc agent
| Nguồn | Sở hữu | Cập nhật |
|---|---|---|
| Marketplace (xperise / chuyên gia) | Bản sao thuộc công ty | Có bản mới từ marketplace → báo, người phụ trách chọn nâng cấp hay không |
| Tạo mới từ mẫu vai trò | Công ty | Người phụ trách huấn luyện |
| Agent của người dùng mang từ workflow khác | Công ty | Dùng chung giữa các workflow, ghim phiên bản theo lần chạy |

### 7.3 Người ↔ agent trao đổi (R7)
- Mỗi bước của mỗi yêu cầu có một **luồng tin nhắn**. Thành viên của luồng gồm người và agent của bước đó, cộng người và agent của bước trước khi được nhắc tên.
- Agent được **hỏi lại** khi thiếu dữ liệu ("Cần thêm thông tin"). Yêu cầu ở trạng thái `cho_bo_sung` cho tới khi người trả lời.
- Người hỏi agent thì agent trả lời dựa trên dữ liệu yêu cầu, quy tắc và trích dẫn. Agent không tự đổi quyết định.

### 7.4 Huấn luyện từ thực tế
- Mỗi lần người duyệt khác agent, hệ thống lưu thành một **ví dụ** gồm đầu vào, kết luận của agent, quyết định của người và lý do.
- Mỗi tháng gợi ý: "10 ví dụ mới, đề xuất cập nhật skill". Người phụ trách xem bản khác biệt rồi bấm nâng phiên bản.
- **Bộ thử hồi quy:** trước khi nâng phiên bản, chạy skill mới trên các ví dụ cũ và báo tỷ lệ khớp.

### 7.5 Chi phí (R5)
- Mỗi lần gọi mô hình ghi lại tổ chức, workflow, yêu cầu, bước, agent, mô hình, token vào/ra và tiền.
- **Ước tính trước:** (số yêu cầu mỗi tháng) × (số bước có agent) × (token trung bình của skill) × (giá mô hình).
- Trần chi phí tháng: đạt 80% thì báo admin. Đạt 100% thì tuỳ cài đặt: chuyển sang mô hình rẻ hơn, hoặc chỉ chạy bước bắt buộc.

---

## 8. Mô hình dữ liệu (đề xuất)

Giữ các bảng `tt_*` hiện có và thêm một lớp **workflow tổng quát** bên trên.

| Bảng mới | Nội dung | Liên hệ bảng hiện có |
|---|---|---|
| `wf_mau` | Mẫu workflow trong marketplace: tên, tác giả, mô tả vấn đề, định nghĩa JSON chặng/bước/vai trò, phiên bản | — |
| `wf_cua_to_chuc` | Workflow đã cài: org, `mau_id`, phiên bản, định nghĩa đã tuỳ biến, trạng thái `thiet_lap / dang_chay / tam_dung` | Thay `tt_buoc_quy_trinh` (giữ để tương thích, đọc qua lớp chuyển đổi) |
| `wf_vai_tro_gan` | (workflow, vai trò) → người (`user_id`) / agent (`agent_id`), quyền duyệt hay chỉ theo dõi, trạng thái sẵn sàng | Mở rộng `tt_thanh_vien.phong_ban`, `tt_role` |
| `wf_loi_moi` | Mời người theo vai trò trong một workflow | Mở rộng `tt_loi_moi` |
| `ag_agent` | Agent của tổ chức: tên, vai trò, người phụ trách, nguồn (marketplace / mới), mô hình | Gộp agent phòng (`agent.ts`) + `tt_agent_chung` |
| `ag_mau` | Agent trong marketplace | — |
| `ag_persona` | Persona `SOUL.md` có phiên bản theo agent | Phần nguyên tắc trong `agent.ts` `heThong` |
| `sk_skill` · `sk_phien_ban` | Skill là đối tượng riêng: `SKILL.md`, danh sách công cụ, tham số, tệp, tác giả, phạm vi (tổ chức / marketplace), phiên bản | `tt_skill`, `tt_agent_chung` (ghep_cot, trich_hop_dong, doc_hop_dong) thành skill |
| `sk_cai_dat` | Skill cài lên agent: phiên bản, tham số riêng, cờ "đã chỉnh" | Thay quan hệ agent ↔ skill cứng hiện nay |
| `cn_connector` · `cn_cong_cu` | Connector của tổ chức (Beautiful, Admin, Gmail, Drive, Master Data); công cụ kèm nhãn `chi_doc / ghi / chua_ro` | `beautiful-api.ts`, `corporate-api.ts`, `gmail` thành connector; `cong-cu.ts` đọc nhãn từ đây |
| `ch_kenh` · `ch_chu_de` · `ch_tin_nhan` | Kênh theo workflow, chủ đề theo yêu cầu, tin nhắn của người, agent và hệ thống (thẻ) | Thay `wf_trao_doi`; thông báo chuông (`thong-bao.ts`) dẫn về chủ đề |
| `ag_vi_du` | Ví dụ huấn luyện (từ duyệt khác agent, từ tài liệu) | `tt_duyet.de_xuat_agent` là nguồn |
| `ai_mo_hinh` | Danh mục mô hình, giá token, khả năng (PDF, công cụ) | `ai-provider.ts` đọc từ bảng thay vì biến môi trường |
| `ai_chi_phi` | Từng lần gọi mô hình: token, tiền, ngữ cảnh | Gắn vào `tt_ai_ket_qua` |
| `wf_yeu_cau` | Một lần chạy workflow (khách × kỳ) ở mức tổng quát | `tt_lan_chay` là yêu cầu của chặng 3; hợp đồng và cấu hình gắn `yeu_cau_id` |
| `wf_trao_doi` | Tin nhắn người ↔ agent theo bước của yêu cầu | — |
| `dr_tai_lieu` | Dataroom: tệp, loại, khách, hợp đồng, trạng thái ký | Tệp hiện ở `tuan-thu/<org>/…` |
| `dr_ban_ghi` | Dữ liệu có cấu trúc trích từ tài liệu theo mẫu | `tt_bo_quy_tac.tham_so` là một loại bản ghi |

Quy tắc chuyển đổi:
- Migration mới đánh số từ **102**.
- Code chạy được khi chưa chạy migration: nếu chưa có `wf_*` thì dùng cấu hình `tt_*` như hiện tại.

---

## 9. Phân quyền

| Hành động | Ai |
|---|---|
| Cài / tuỳ biến / kích hoạt workflow | Admin tổ chức (`quan_tri`) |
| Mời người, gán vai trò | Admin tổ chức |
| Chọn / tạo agent cho vai trò | Người giữ vai trò đó + admin |
| Sửa skill, huấn luyện agent | Người phụ trách agent + admin |
| Đặt quy tắc vai trò | Người giữ vai trò (theo chuỗi duyệt đổi tham số nếu đã cấu hình) |
| Đặt quy tắc chung | Admin |
| Kích hoạt hợp đồng | Quyền `kich_hoat` |
| Đặt lên Beautiful / Admin | Theo chính sách `tt_chinh_sach_dat_cau_hinh` (mặc định admin + quản trị) |
| Duyệt bước | Người được gán vai trò của bước; vai trò trống hoặc người đã nghỉ → admin |
| Xem chi phí AI | Admin + `xem_bao_cao` |

Agent **không bao giờ** có quyền ghi ra hệ thống ngoài hoặc gửi email cho khách. Agent chỉ đề xuất, và người bấm.

---

## 10. Thông báo

| Sự kiện | Kênh | Người nhận |
|---|---|---|
| Được mời vào workflow | Email | Người được mời |
| Vai trò đã sẵn sàng / còn thiếu sau 3 ngày | Chuông + email | Admin |
| Có yêu cầu chờ mình (người) | Chuông, gom email mỗi ngày | Người của bước |
| Agent cần thêm thông tin | Chuông | Người của bước trước |
| Lệch cấu hình Beautiful / Admin | Chuông | Người phụ trách cấu hình |
| Chi phí AI đạt 80% / 100% trần | Email | Admin |
| Có phiên bản agent / mẫu mới trên marketplace | Chuông | Người phụ trách |

---

## 11. Chỉ số thành công

- **Tiền chặn được:** tổng chênh lệch app tự sửa hoặc agent phát hiện mà người xác nhận, theo tháng. Đây là chỉ số chính, trả lời trực tiếp vấn đề "thu thiếu".
- Tỷ lệ hợp đồng có cấu hình Beautiful / Admin **đã khớp**.
- Thời gian từ khi nộp bảng kê đến khi gửi khách (trung vị, p90).
- Tỷ lệ người đồng ý với agent theo từng bước. Tỷ lệ tăng dần chứng tỏ agent học được.
- Tỷ lệ bảng kê bị khách khiếu nại.
- Chi phí AI mỗi yêu cầu.
- Thời gian thiết lập: từ lúc admin vào tới lúc workflow chạy yêu cầu đầu tiên.

---

## 12. Hiện trạng → thiết kế mới (tận dụng gì)

| Thành phần mới | Đã có trong Tuân thủ | Việc cần làm |
|---|---|---|
| Đọc hợp đồng, trích tham số | `trich-hop-dong.ts`, `doc-hop-dong.ts`, tham số có phiên bản | Thêm trích dẫn trang, độ tin cậy; lưu vào Dataroom |
| Duyệt tham số theo phòng | `tt_sua_doi`, quorum, chuỗi cấp theo khách | Đưa vào chặng 1 như các bước workflow |
| Kế hoạch cấu hình, đặt Beautiful / Admin | `ke-hoach-cau-hinh.ts`, `datLenBeautiful`, `datLenAdmin`, chính sách | Thêm "đọc lại để xác nhận", quét lệch hằng tuần |
| Xử lý bảng kê | `xu-ly.ts`, `tinh.ts`, `kiem.ts`, `bang-ke.ts` | Giữ nguyên |
| Chuỗi duyệt người + agent | `may-trang-thai.ts`, `de-xuat.ts`, rà soát tự động (SQL 91) | Định nghĩa từ `wf_cua_to_chuc`; thêm `cho_bo_sung` |
| Agent phòng, skill phiên bản | `agent.ts`, `tt_skill`, `tt_agent_chung` | Gộp thành `ag_agent`; có người phụ trách, mô hình riêng |
| Mời thành viên | `tt_loi_moi`, `loi-moi.ts` | Mời theo vai trò trong workflow; wizard thiết lập |
| Quy tắc chung | `tt_quy_tac_chung`, `goiYQuyTacChung` | Thêm cấp vai trò; nguyên tắc mềm |
| Người nghỉ, chuyển việc | SQL 92, `chuyen-viec.ts` | Chuyển cả người phụ trách agent |
| Gửi khách, theo dõi phản hồi | WF1–WF4 (scope xperise), `sendMail` | Cần thống nhất với scope xperise (xem mục 14) |
| Chọn mô hình | `ai-provider.ts` (biến môi trường) | Danh mục mô hình, chọn theo agent, đo chi phí |
| Marketplace, chi phí, Dataroom, trao đổi | — | Mới hoàn toàn |

---

## 13. Lộ trình

**Giai đoạn 1 — "Một workflow chạy trọn, người + agent" (4–6 tuần)**
- Lớp `wf_*` tối thiểu, gồm **một mẫu duy nhất** là "Hợp đồng & Bảng kê", nạp từ mã.
- Hành trình A rút gọn: màn mô tả vấn đề, gợi ý mẫu, mời người theo vai trò, kích hoạt.
- Hành trình B rút gọn: email mời, wizard 3 bước (hiểu quy trình · chọn agent từ danh sách có sẵn · quy tắc gợi ý).
- Hành trình C: nối 3 chặng hiện có thành một dòng thời gian trên trang **Chi tiết yêu cầu**. Thêm trạng thái "Cần thêm thông tin" và luồng trao đổi.
- Luồng trao đổi làm dạng **chủ đề chat** của yêu cầu, gồm:
  - `@agent` trong chủ đề;
  - thẻ duyệt;
  - lệnh `/duyet`, `/tra-ve`, `/hoi`.
- Ghi chi phí AI mỗi lần gọi; nút **"Xem cách làm"** có thẻ token và chi phí; báo cáo chi phí đơn giản.
- Nhãn **Chỉ đọc / Ghi dữ liệu** cho công cụ hiện có trong `cong-cu.ts`, Beautiful và Admin.

**Giai đoạn 2 — "Agent của công ty" (4 tuần)**
- `ag_agent`, người phụ trách, chọn mô hình theo agent (nhà cung cấp → mô hình, giá mỗi triệu token).
- Trang agent đầy đủ: persona SOUL.md, skills, mức dùng 24h / 7 / 30 ngày.
- **Skills** thành đối tượng riêng, cài lên agent, có phiên bản, Remix. **Connectors** cho Beautiful, Admin, Gmail và Drive.
- Home theo widget, sơ đồ tổ chức có cả agent.
- Huấn luyện từ ví dụ duyệt khác agent và bộ thử hồi quy.
- Dataroom với dữ liệu có cấu trúc; quét lệch cấu hình hằng tuần.

**Giai đoạn 3 — "Marketplace" (6 tuần+)**
- Marketplace workflow (nhiều mẫu, chuyên gia đóng góp), marketplace agent, marketplace mô hình.
- Trình sửa workflow kéo thả theo khung Kích hoạt → Bước → Điều kiện → Đầu ra; ước tính chi phí trước khi kích hoạt; so sánh cùng ngành.
- Kênh ngoài: nhận thẻ duyệt qua Zalo / Teams, mặc định chặn, mở theo danh sách.

---

## 14. Câu hỏi mở

1. **Ranh giới scope:** lớp workflow tổng quát (`wf_*`, marketplace, Dataroom) nằm ở scope nào? Có ba lựa chọn: thuộc Tuân thủ, thuộc xperise (`src/workflows/` đang là WF1–4 theo lịch), hay **một scope mới**. Cần quyết trước khi viết mã.
2. **Gửi khách:** chặng 3 dùng đường gửi của Tuân thủ (không ghi `tracking` / `send_log`) hay hợp nhất với WF1/WF3 của xperise?
3. **Marketplace ngoài công ty:** mẫu và agent có chia sẻ **giữa các tổ chức** không? Nếu có thì cần cơ chế xuất bản, kiểm duyệt và **không để lộ dữ liệu khách** trong tài liệu huấn luyện.
4. **Duyệt theo lô ở chặng 3:** có cho duyệt theo lô các yêu cầu "làn nhanh" không, hay luôn duyệt từng cái?
5. **Agent tự quyết:** có bước nào được để agent tự duyệt hoàn toàn (chế độ "chỉ agent") với bảng kê nhỏ, không cảnh báo không?
6. **Dữ liệu so sánh cùng ngành** ở bước A1 lấy từ đâu?
7. **Tác giả mẫu "Hợp đồng & Bảng kê":** sheet ghi "created by HNH CFO". Mẫu có ghi tên tác giả công khai trên marketplace không?
8. **Có xây lớp chat riêng hay không:** sản phẩm có tự làm kênh / chủ đề / tin nhắn, hay **cắm vào nền tảng chat công ty đang dùng** (nền tảng tham chiếu) dưới dạng ứng dụng nghiệp vụ gắn vào kênh, cộng các agent và skill cài trên nền tảng đó?
   - Cắm vào thì nhanh hơn và người dùng không phải đổi chỗ làm việc. Đổi lại, thẻ duyệt, quyền và nhật ký phụ thuộc vào API của nền tảng đó.
   - Đây là quyết định kiến trúc lớn nhất sau khi có ảnh tham chiếu.
9. **Remote Control** (agent làm việc trong thư mục trên máy người dùng): có cần cho kế toán lấy raw từ máy hoặc ổ nội bộ không?
