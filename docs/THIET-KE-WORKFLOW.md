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

> **Chỉ tham khảo cấu trúc giao diện** (điều hướng, cách sắp các khối). Không phải phạm vi làm ngay; thứ tự làm bắt đầu từ mục 3.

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

## 3. Hành trình A — Admin khởi tạo workflow (đặc tả chi tiết)

> Mục đang làm trước. Bố cục màn hình dùng khung ở mục 6: thanh điều hướng dọc bên trái, nội dung giữa, bảng phụ bên phải khi cần. Mục 2b chỉ để tham khảo cấu trúc giao diện.

### 3.0 Phạm vi và kết quả

| | |
|---|---|
| **Persona** | Admin tổ chức: CEO, CFO hoặc người đầu tiên đăng ký. Biết nghiệp vụ, không rành kỹ thuật. Có khoảng 15–30 phút. |
| **Đầu vào** | Một tài khoản đăng nhập được. Có thể đã có hoặc chưa có tổ chức. |
| **Kết quả khi xong** | Tổ chức có workflow "Hợp đồng & Bảng kê" ở trạng thái `dang_chay`. Mọi vai trò đều có người giữ: người được mời, hoặc admin giữ tạm. Email mời đã gửi. Admin thấy bảng tiến độ thiết lập. |
| **Không thuộc mục 3** | Người được mời tự thiết lập vai trò (mục 4). Chạy hợp đồng / bảng kê (mục 5). |
| **Thời gian mục tiêu** | ≤ 10 phút với đường ngắn nhất: dùng mẫu, không tuỳ biến, bỏ qua quy tắc. |

### 3.1 Sơ đồ luồng

```
            ┌──────────────┐
 Đăng nhập →│ A0 Tổ chức   │ (chỉ khi chưa có tổ chức)
            └──────┬───────┘
                   ▼
            ┌──────────────┐   "Vào thẳng marketplace"
            │ A1 Vấn đề    │──────────────────────────┐
            └──────┬───────┘                          │
                   ▼ (AI gợi ý 1 + 2 phương án)       ▼
            ┌──────────────┐                   ┌──────────────┐
            │ A2 Chi tiết  │◄──────────────────│ A2 Marketplace│
            │    mẫu       │                   └──────────────┘
            └──┬────────┬──┘
     Dùng mẫu  │        │ Tuỳ biến trước
               │        ▼
               │  ┌──────────────┐
               │  │ A3 Tuỳ biến  │
               │  └──────┬───────┘
               ▼         ▼
            ┌──────────────┐
            │ A4 Vai trò   │  mời người · chọn agent · "để người được mời tự chọn"
            └──────┬───────┘
                   ▼
            ┌──────────────┐
            │ A5 Thiết lập │  thông tin chung · kết nối · mô hình & trần chi phí   (Bỏ qua được)
            └──────┬───────┘
                   ▼
            ┌──────────────┐
            │ A6 Kiểm tra  │── lỗi chặn ──► quay lại bước tương ứng
            │  & kích hoạt │
            └──────┬───────┘
                   ▼ gửi email mời · tạo việc · đăng bảng tin
            ┌──────────────┐
            │ A7 Tiến độ   │  theo dõi ai đã nhận lời / sẵn sàng
            └──────────────┘
```

**Thanh tiến trình.** Mọi màn A1–A6 có thanh bước ở đầu trang: _Vấn đề › Chọn workflow › (Tuỳ biến) › Vai trò › Thiết lập › Kích hoạt_.
- Bấm quay lại bước trước được, không mất dữ liệu.
- **Lưu nháp tự động** sau mỗi thay đổi.
- Thoát ra rồi vào lại thì trang chủ hiện thẻ **"Tiếp tục thiết lập workflow (bước 3/5)"**.

### 3.2 Trạng thái của một workflow đang thiết lập

```
nhap ──chọn mẫu──► da_chon_mau ──lưu vai trò──► da_gan_vai_tro ──qua kiểm tra──► san_sang
  ▲                                                                                │ Kích hoạt
  └──────────────── Huỷ bản nháp (xoá) ◄──────────── bất kỳ trạng thái trước kích hoạt
                                                                                   ▼
                                     tam_dung ◄──Tạm dừng / Tiếp tục──► dang_chay
```

- Mỗi tổ chức có **tối đa 1 bản nháp cho mỗi mẫu** để tránh tạo trùng. Có thể có nhiều workflow `dang_chay` từ cùng một mẫu (R1, vd. "trip HN" và "trip HCM"); mỗi bản cần một **tên riêng**.
- `tam_dung`: không tạo yêu cầu mới. Yêu cầu đang chạy vẫn đi tiếp.

### 3.3 A0 — Tạo tổ chức (chỉ khi người đăng nhập chưa thuộc tổ chức nào)

```
┌─────────────────────────────────────────────────────────┐
│  Thiết lập công ty của bạn                                │
│  Tên công ty*        [ UTS                             ]  │
│  Ngành*              [ Du lịch doanh nghiệp ▾ ]           │
│  Quy mô nhân sự      ( ) <50  (•) 50–200  ( ) 200–1000 … │
│  Số khách hàng B2B   [ 800 ]   Doanh thu / tháng [ … ]    │
│  Logo                [ Tải lên ]                          │
│                                     [ Tiếp tục → ]        │
└─────────────────────────────────────────────────────────┘
```

- Ghi `tt_to_chuc` (đã có, SQL 50) và thêm cột hồ sơ: `nganh`, `quy_mo`, `so_khach`, `doanh_thu_thang`. Người tạo được gán `quan_tri` trong `tt_nguoi_to_chuc`.
- Ngành, quy mô và số khách dùng cho gợi ý ở A1 và ước tính chi phí ở A2.
- **Đã có tổ chức** thì bỏ qua A0. Người không phải `quan_tri` vào `/bat-dau` thì thấy thông báo "Chỉ quản trị tổ chức khởi tạo workflow. Liên hệ: <tên admin>".

### 3.4 A1 — "Bạn đang gặp vấn đề gì?"

```
┌───────────────────────────────────────────────────────────────────────┐
│  Chào Minh 👋  Hãy mô tả vấn đề, chúng tôi gợi ý workflow phù hợp.      │
│  ┌───────────────────────────────────────────────────────────────┐    │
│  │ Mỗi tháng thu tiền khách ít hơn hợp đồng, bảng kê sai chiết    │    │
│  │ khấu, không ai kiểm kịp 800 khách…                             │    │
│  └───────────────────────────────────────────────────────────────┘    │
│  Gợi ý: [Thu thiếu so với hợp đồng] [Bảng kê gửi chậm]                 │
│         [Cấu hình giá sai trên hệ thống] [Duyệt chi phí công tác]      │
│                                                                        │
│  [ Phân tích → ]                          hoặc  Vào thẳng marketplace › │
└───────────────────────────────────────────────────────────────────────┘
                              ▼ sau khi phân tích
┌───────────────────────────────────────────────────────────────────────┐
│  Chúng tôi hiểu vấn đề là:                                             │
│  "Thất thoát doanh thu do bảng kê và cấu hình không khớp hợp đồng."    │
│  Nhóm: Doanh thu · Đối soát      Mức ảnh hưởng ước tính: ~0,5–2% DT     │
│                                                                        │
│  ★ Đề xuất: Hợp đồng & Bảng kê        Phù hợp 92%                      │
│    Vì sao: chặn sai lệch tại 3 điểm — hợp đồng, cấu hình, bảng kê…      │
│    3 chặng · 9 bước · 4 vai trò · ~X đ AI/tháng    [ Xem chi tiết ]     │
│  Phương án khác:                                                       │
│    · Chỉ duyệt bảng kê (không cấu hình)   Phù hợp 70%   [ Xem ]          │
│    · Đối chiếu sao kê ngân hàng           Phù hợp 55%   [ Xem ]          │
│  Công ty du lịch 500–1.000 khách thường chọn: Hợp đồng & Bảng kê        │
└───────────────────────────────────────────────────────────────────────┘
```

**Cách gợi ý:**
- AI nhận: mô tả, hồ sơ tổ chức (A0) và **danh mục mẫu đang phát hành** (tên, mô tả vấn đề, thẻ).
- AI trả JSON: `{ tom_tat, nhom: string[], muc_anh_huong?: {tu, den, don_vi}, de_xuat: [{ mau_id, phu_hop: 0..1, ly_do }] }`.
- AI chỉ được chọn `mau_id` có trong danh mục. Mã trả sai thì bỏ dòng đó.
- Bấm chip gợi ý thì điền sẵn câu mẫu, người dùng sửa được.
- "Mức ảnh hưởng" chỉ hiện khi có số doanh thu (A0), và ghi rõ là **ước tính**.
- "Công ty cùng ngành thường chọn": giai đoạn 1 dùng bảng tĩnh do xperise soạn (`wf_mau.goi_y_nganh`), chưa lấy từ dữ liệu khách thật (câu hỏi mở 6).

**Lưu:**
- `wf_van_de` ghi mô tả, kết quả AI và mẫu được chọn, để biết người dùng hay gặp vấn đề gì và gợi ý có trúng không.
- Lần gọi AI ghi vào `ai_chi_phi`.

**Lỗi và trường hợp biên:**
- AI lỗi hoặc quá 20 giây: hiện "Chưa phân tích được" và **3 mẫu phổ biến nhất**. Người dùng không bị chặn.
- Mô tả quá ngắn (< 10 ký tự): nút Phân tích bị khoá, kèm gợi ý chọn chip.
- Chỉ có 1 mẫu phát hành (giai đoạn 1): vẫn hiện tóm tắt vấn đề, đề xuất luôn là mẫu đó, không có "phương án khác".

**Tiêu chí chấp nhận:**
- [ ] Từ trang chủ lần đầu đến khi thấy đề xuất mất ≤ 3 lần bấm.
- [ ] "Vào thẳng marketplace" luôn hiện, không cần nhập gì.
- [ ] Mã mẫu AI bịa ra không bao giờ hiện lên màn.

### 3.5 A2 — Marketplace và chi tiết mẫu

**Danh sách** (`/workflows/marketplace`):
- Lọc theo: vấn đề · phòng ban (Kế toán, Kinh doanh, Vận hành…) · chế độ (người / agent / lai) · tác giả.
- Sắp theo: phù hợp (khi đến từ A1) · phổ biến · mới.
- Thẻ mẫu gồm: tên, tác giả, mô tả 2 dòng, số chặng / bước / vai trò, thẻ chế độ, "N công ty đang dùng", chi phí AI ước tính mỗi tháng, nhãn **"Đề xuất cho bạn"** nếu đến từ A1.

**Chi tiết mẫu** (`/workflows/marketplace/<mau>`), chia 5 tab:

| Tab | Nội dung |
|---|---|
| **Tổng quan** | Vấn đề giải quyết; kết quả mong đợi (vd. "chặn sai lệch trước khi gửi khách"); yêu cầu kết nối (Gmail bắt buộc; Beautiful / Admin tuỳ chọn); thời gian thiết lập. |
| **Sơ đồ** | Chặng → bước (như mục 3 cũ). Mỗi bước có biểu tượng người / agent / cả hai, điều kiện chạy, kiểu duyệt. Bấm một bước thì xem mô tả, đầu vào, đầu ra, SLA. |
| **Vai trò** | Danh sách vai trò: mô tả, các bước tham gia, quyền (duyệt / theo dõi), **bắt buộc hay tuỳ chọn**. |
| **Agent & skill** | Agent gợi ý cho mỗi vai trò kèm skill. Mỗi agent có mô hình gợi ý và **mô hình rẻ thay thế**. |
| **Chi phí** | Bộ ước tính (xem dưới) và **Phiên bản**: lịch sử thay đổi của mẫu. |

**Bộ ước tính chi phí:**
- Nhập: số khách (điền sẵn từ A0), số kỳ mỗi tháng (1), hợp đồng mới mỗi tháng (5% số khách), mô hình theo agent.
- Công thức: `Σ_bước có agent (số lần chạy/tháng × token TB vào × giá vào + token TB ra × giá ra)`.
- Token trung bình lấy từ `wf_mau.dinh_nghia.buoc[].token_tb`, do xperise đo trên dữ liệu mẫu.
- Kết quả hiện **khoảng** (thấp – cao, ±30%) và bảng chia theo bước. Ghi rõ "chưa gồm phí hệ thống".

**Nút:**
- **Dùng mẫu này**: tạo bản nháp (`da_chon_mau`), đi A4.
- **Tuỳ biến trước khi dùng**: tạo bản nháp, đi A3.
- Đã có bản nháp từ mẫu này thì nút đổi thành **"Tiếp tục bản nháp"**.

**Giai đoạn 1:** marketplace chỉ có **1 mẫu** "Hợp đồng & Bảng kê", nạp từ mã (`wf_mau` dòng có `tac_gia = 'xperise'`). Trang danh sách vẫn làm để sẵn chỗ cho mẫu sau.

### 3.6 A3 — Tuỳ biến (tuỳ chọn)

Bố cục 3 cột: **danh sách chặng/bước** (trái) · **sơ đồ** (giữa) · **thuộc tính bước đang chọn** (phải).

**Thuộc tính một bước:**

| Trường | Giá trị | Ràng buộc |
|---|---|---|
| Tên bước | chữ | bắt buộc, không trùng trong chặng |
| Vai trò | chọn từ danh sách vai trò của workflow, hoặc **+ Vai trò mới** | bắt buộc với bước có người |
| Chế độ | `nguoi` · `agent` · `nguoi_va_agent` · `nguoi_hoac_agent` | mẫu có thể **khoá** chế độ (vd. bước duyệt bảng kê khoá `nguoi_va_agent`) |
| Skill của agent | chọn từ skill của mẫu | bắt buộc nếu chế độ có agent |
| Kiểu duyệt | any · all · quorum (n) | chỉ với bước duyệt |
| Điều kiện chạy | `luon` · `canh_bao_chan` · `vuot_nguong` (nhập ngưỡng) · `ngoai_le` | |
| Được bỏ qua khi | (chặng 3) khách bật tự gửi và đủ điều kiện | chỉ bước CEO trong mẫu |
| SLA | số giờ làm việc | mặc định theo mẫu |
| Hành động khi từ chối | trả về bước trước · trả về người nộp · kết thúc | |

**Thao tác:** thêm / xoá / kéo đổi thứ tự **bước trong một chặng**; thêm / xoá vai trò. Giai đoạn 1 **không** cho thêm chặng hay đổi thứ tự chặng, vì 3 chặng gắn với mã xử lý hiện có.

**Kiểm hợp lệ** (chạy khi lưu; lỗi hiện đỏ ngay trên bước):
- Chặng có bước duyệt mà không có bước cuối dẫn tới **đầu ra** (kích hoạt hợp đồng / đặt cấu hình / gửi khách) → lỗi.
- Bước chế độ có agent mà chưa chọn skill → lỗi.
- Vai trò không gắn với bước nào → cảnh báo ("vai trò thừa").
- Xoá bước **bị mẫu khoá** (vd. "App tự sửa + kiểm") → không cho, hiện lý do.
- Hai bước duyệt liên tiếp cùng vai trò → cảnh báo, vì quy tắc "không duyệt 2 cấp liên tiếp" đã có.

**Lưu:** bản tuỳ biến lưu trong `wf_cua_to_chuc.dinh_nghia` (JSON). Có nút **"So với mẫu gốc"** để thấy chỗ đã đổi, và nút **"Khôi phục mẫu"**.

### 3.7 A4 — Vai trò: mời người và chọn agent

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Vai trò trong "Hợp đồng & Bảng kê"                  [ Xem sơ đồ tổ chức ]     │
├───────────────┬───────────────────────────┬───────────────────────────┬──────┤
│ Vai trò       │ Người                     │ Agent                     │      │
├───────────────┼───────────────────────────┼───────────────────────────┼──────┤
│ Kế toán *     │ trinh@… (duyệt) [×]       │ ◉ Để người được mời chọn   │      │
│ Bước 1.1, 3.1 │ [+ Mời người]             │ ○ Chọn ngay [Đọc hợp đồng▾]│      │
│               │                           │ ○ Không dùng agent         │      │
├───────────────┼───────────────────────────┼───────────────────────────┼──────┤
│ CAO *         │ — Bạn giữ tạm             │ CAO agent (tạo mới) [Đổi]  │  ⚠   │
│ Bước 3.2      │ [+ Mời người]             │ bắt buộc: bước người+agent │      │
├───────────────┼───────────────────────────┼───────────────────────────┼──────┤
│ Head of Demand│ khai@… (duyệt)            │ ◉ Để người được mời chọn   │      │
│ CEO           │ nhathanh@… (duyệt)        │ CEO agent [Đổi]            │      │
└───────────────┴───────────────────────────┴───────────────────────────┴──────┘
  * vai trò bắt buộc                              [ ← Quay lại ]  [ Tiếp tục → ]
```

**Mời người** (hộp thoại):
- Email* (nhiều email, ngăn bằng dấu phẩy), tên hiển thị.
- Quyền trong vai trò: **Duyệt** · **Chỉ theo dõi** (sheet: _approval or not_).
- Lời nhắn riêng, chèn vào email mời.
- Người **đã thuộc tổ chức** thì gợi ý theo tên khi gõ, và gán thẳng, không cần mời.
- Email trùng một lời mời đang chờ của cùng workflow → báo, không tạo trùng.

**Chọn agent** (hộp thoại 3 tab):
1. **Agent của công ty**: lọc theo vai trò. Hiện người phụ trách, mô hình, tỷ lệ đồng ý gần đây.
2. **Marketplace**: agent gợi ý của mẫu cho vai trò này. Chọn thì **cài vào công ty** (bản sao, sở hữu = tổ chức, người phụ trách tạm = admin).
3. **Tạo mới**: tên, @handle, chọn skill của vai trò, chọn mô hình (gợi ý theo skill). Persona và quy tắc để người phụ trách làm ở mục 4.

Lựa chọn mặc định của cột Agent:
- vai trò **có người được mời** → "Để người được mời chọn";
- vai trò **chưa có người** → "Chọn ngay" với agent gợi ý của mẫu.

**Sơ đồ tổ chức** (tuỳ chọn): mở bảng bên phải hiện sơ đồ tổ chức (người + agent đã có). Kéo một người hoặc agent thả vào ô vai trò.

**Quy tắc:**
- Một vai trò có **nhiều người**; kiểu duyệt của bước (any / all / quorum) quyết định cần mấy người.
- Vai trò bắt buộc chưa có ai → **admin giữ tạm** (ghi rõ "Bạn giữ tạm") và hiện ⚠. Không chặn kích hoạt (R3: bắt đầu với một người).
- Bước `nguoi_va_agent` mà vai trò chọn "Không dùng agent" → không cho chọn (ô bị khoá, kèm lý do).
- **Chưa gửi email ở bước này.** Lời mời lưu dạng `nhap`, chỉ gửi khi kích hoạt (A6), để admin sửa thoải mái mà người nhận không bị làm phiền. Có tuỳ chọn **"Gửi lời mời ngay"** cho trường hợp muốn người khác thiết lập song song.

### 3.8 A5 — Thiết lập chung (Bỏ qua được, làm sau ở Cài đặt)

Bốn thẻ, mỗi thẻ có trạng thái ✓ / ⚠ / ○:

| Thẻ | Nội dung | Bắt buộc để kích hoạt? |
|---|---|---|
| **Kết nối** | Gmail (gửi bảng kê, đọc phản hồi): nút Kết nối OAuth. Beautiful: kiểm `UTS_BEAUTIFUL_API_URL` + khoá tổ chức, nút "Thử kết nối". Admin system: kiểm đọc được; ghi chỉ khi bật `TT_CHO_GHI_ADMIN`. | Gmail: **có**. Beautiful / Admin: không, thiếu thì chặng 2 chỉ đọc hoặc tắt. |
| **Thông tin bên bán** | Tên, mã số thuế, địa chỉ, tài khoản ngân hàng (`tt_thong_tin_chung`, SQL 94). Điền sẵn nếu đã có. | Không (cảnh báo) |
| **Quy tắc chung** | Danh sách quy tắc gợi ý của mẫu, mỗi dòng có công tắc bật/tắt (`tt_quy_tac_chung`, SQL 88). | Không |
| **Mô hình & chi phí** | Mô hình mặc định cho tổ chức; trần chi phí AI mỗi tháng (mặc định = ước tính × 1,5); hành động khi chạm trần: _báo_ · _chuyển mô hình rẻ_ · _chỉ chạy bước bắt buộc_. | Không |

### 3.9 A6 — Kiểm tra và kích hoạt

```
┌──────────────────────────────────────────────────────────────────┐
│ Sẵn sàng kích hoạt "Hợp đồng & Bảng kê"                           │
│                                                                  │
│ ✓ Workflow hợp lệ (3 chặng, 9 bước)                               │
│ ✓ Gmail đã kết nối                                               │
│ ⚠ CAO: chưa có người — bạn sẽ giữ tạm               [Sửa]          │
│ ⚠ Beautiful chưa kết nối — chặng 2 chỉ xem          [Sửa]          │
│ ✓ 3 lời mời sẽ được gửi: trinh@…, khai@…, nhathanh@…              │
│ ✓ 2 agent đã sẵn sàng · 2 vai trò để người được mời chọn agent     │
│                                                                  │
│ Chi phí AI ước tính: 1,2–1,8 tr đ/tháng · trần: 2,5 tr đ           │
│                                                                  │
│ Tên workflow  [ Hợp đồng & Bảng kê ]                              │
│                                   [ ← Quay lại ]  [ Kích hoạt ]    │
└──────────────────────────────────────────────────────────────────┘
```

**Hai mức kiểm:**
- **Chặn** (✗, nút Kích hoạt bị khoá):
  - workflow không hợp lệ (A3);
  - Gmail chưa kết nối;
  - bước `nguoi_va_agent` không có agent và vai trò cũng không để "người được mời chọn";
  - tên trùng một workflow đang chạy.
- **Cảnh báo** (⚠, vẫn kích hoạt được): vai trò admin giữ tạm; Beautiful / Admin chưa kết nối; thông tin bên bán thiếu; chưa đặt trần chi phí.

**Khi bấm Kích hoạt** (một giao dịch; lỗi giữa chừng thì không đổi gì):
1. `wf_cua_to_chuc`: trạng thái `dang_chay`, `phien_ban = 1`, `kich_hoat_luc`, `kich_hoat_boi`.
2. Chép định nghĩa sang cấu hình chạy hiện có, để mã chặng 1–3 dùng ngay: `tt_role` và `tt_buoc_quy_trinh` (chuỗi duyệt bảng kê), chuỗi duyệt tham số, chính sách "ai được đặt cấu hình" (mặc định: vai trò giữ bước 2.3).
3. `wf_vai_tro_gan`: chốt người / agent của từng vai trò; người đã thuộc tổ chức được thêm vào `tt_thanh_vien` với `phong_ban` tương ứng.
4. Lời mời `nhap` → `dang_cho`, tạo `tt_loi_moi` (mã băm, hạn 7 ngày, đã có), **gửi email** (mục 4, B1). Gửi lỗi thì lời mời giữ `dang_cho`, hiện "Gửi lại" ở A7. Lỗi gửi email không làm hỏng việc kích hoạt.
5. Tạo việc **"Hoàn tất thiết lập vai trò <X>"** cho người đã thuộc tổ chức (người mới nhận việc sau khi nhận lời).
6. Đăng bảng tin: "Minh đã kích hoạt workflow Hợp đồng & Bảng kê". Ghi `audit_log`.
7. Chuyển sang A7.

### 3.10 A7 — Bảng tiến độ thiết lập (sau kích hoạt)

| Vai trò | Người | Đã mời | Nhận lời | Chọn agent | Đặt quy tắc | Trạng thái |
|---|---|---|---|---|---|---|
| Kế toán | Trinh | ✓ 07/12 | ✓ 07/12 | ✓ Đọc hợp đồng | ○ | Đang thiết lập |
| CAO | (bạn giữ tạm) | — | — | ✓ CAO agent | ○ | ⚠ Cần người |
| Head of Demand | Khải | ✓ 07/12 | ○ | ○ | ○ | Chờ nhận lời · [Nhắc] [Gửi lại] [Thu hồi] |
| CEO | Nhật Hạnh | ✓ 07/12 | ✓ | ✓ CEO agent | ✓ | ✓ Sẵn sàng |

- Mỗi dòng có thao tác: **Nhắc** (gửi lại email, tối đa 1 lần/ngày), **Gửi lại** (mã mới, hạn mới), **Thu hồi**, **Đổi người**.
- Sau 3 ngày còn vai trò chưa sẵn sàng → nhắc admin (chuông + email).
- **Workflow chạy được ngay cả khi chưa đủ vai trò.** Bước của vai trò chưa sẵn sàng rơi về admin. Vai trò có người nhưng chưa có agent: bước `nguoi_va_agent` dùng **agent gợi ý của mẫu** cho tới khi người đó chọn.
- Thẻ "Tiến độ thiết lập" ở trang chủ admin tự ẩn khi mọi vai trò ✓.

### 3.11 Dữ liệu cho hành trình A

Bảng mới, migration từ **102**. Mã phải chạy được khi chưa có bảng: báo "cần chạy SQL 102" và giữ luồng cũ.

```
wf_mau                 id, ma (unique), ten, mo_ta, van_de text[], tac_gia, phien_ban,
                       dinh_nghia jsonb, goi_y_nganh jsonb, trang_thai (nhap|phat_hanh|ngung), created_at
wf_van_de              id, org_id, user_id, mo_ta, ket_qua_ai jsonb, mau_chon_id, created_at
wf_cua_to_chuc         id, org_id, mau_id, mau_phien_ban, ten, dinh_nghia jsonb, phien_ban,
                       trang_thai (nhap|da_chon_mau|da_gan_vai_tro|san_sang|dang_chay|tam_dung),
                       buoc_thiet_lap int, thiet_lap jsonb (A5), kich_hoat_luc, kich_hoat_boi, created_by, created_at
                       unique (org_id, ten) where trang_thai in (dang_chay, tam_dung)
wf_vai_tro_gan         id, org_id, wf_id, vai_tro, loai (nguoi|agent), user_id?, email?, agent_id?,
                       quyen (duyet|theo_doi), che_do_agent (nguoi_moi_chon|chon_ngay|khong),
                       giu_tam bool, trang_thai (nhap|da_moi|da_nhan|san_sang), loi_moi_id?, created_at
to chức (bổ sung)      tt_to_chuc + nganh, quy_mo, so_khach, doanh_thu_thang
```

`dinh_nghia` (JSON) của mẫu và của bản tuỳ biến:

```json
{
  "vai_tro": [{ "ma": "ke_toan", "ten": "Kế toán", "bat_buoc": true, "agent_goi_y": ["doc_hop_dong"] }],
  "chang": [{
    "ma": "bang_ke", "ten": "Gửi bảng kê", "khoa": true,
    "buoc": [{
      "ma": "cao_duyet", "ten": "CAO duyệt", "vai_tro": "cao",
      "che_do": "nguoi_va_agent", "khoa_che_do": true, "skill": "ra_soat_bang_ke",
      "duyet": { "kieu": "any" }, "chay_khi": "luon", "sla_gio": 8,
      "khi_tu_choi": "tra_buoc_truoc", "token_tb": { "vao": 12000, "ra": 800 }
    }]
  }],
  "quy_tac_goi_y": [], "ket_noi": { "gmail": "bat_buoc", "beautiful": "tuy_chon", "admin": "tuy_chon" }
}
```

### 3.12 Quyền trong hành trình A

| Hành động | Ai |
|---|---|
| Tạo tổ chức (A0) | Mọi tài khoản đăng nhập chưa thuộc tổ chức nào (giai đoạn 1: chỉ admin ứng dụng, vì tài khoản do admin cấp) |
| A1–A6, A7 | `quan_tri` của tổ chức, hoặc admin ứng dụng |
| Xem A7 | `quan_tri` + `xem_bao_cao` |

### 3.13 Phạm vi giai đoạn 1 (MVP của mục 3)

| Có | Chưa |
|---|---|
| A1 với AI gợi ý + chip + "vào thẳng marketplace" | So sánh cùng ngành bằng dữ liệu thật |
| A2: danh sách + chi tiết **1 mẫu**, bộ ước tính chi phí | Nhiều mẫu, đánh giá, tác giả ngoài |
| A3: sửa thuộc tính bước, thêm/xoá bước trong chặng, kiểm hợp lệ | Kéo thả tự do, thêm chặng |
| A4: bảng vai trò, mời người, chọn agent (công ty / gợi ý của mẫu) | Tạo agent đầy đủ (để mục 4), sơ đồ tổ chức kéo thả |
| A5: Gmail bắt buộc, Beautiful/Admin kiểm kết nối, thông tin bên bán, mô hình + trần | Hành động tự động khi chạm trần |
| A6: kiểm chặn/cảnh báo, kích hoạt chép sang cấu hình `tt_*` | — |
| A7: bảng tiến độ, nhắc / gửi lại / thu hồi | Nhắc tự động theo lịch tuỳ chỉnh |

**Tiêu chí hoàn thành mục 3:**
- [ ] Admin mới đi từ A1 tới kích hoạt trong ≤ 10 phút trên đường ngắn nhất.
- [ ] Sau kích hoạt, chặng 1–3 chạy bằng cấu hình đã chép, không cần vào trang Cấu hình cũ.
- [ ] Email mời tới đúng người, đúng vai trò; nhận lời xong người đó vào thẳng wizard mục 4.
- [ ] Thoát giữa chừng rồi vào lại thì tiếp tục đúng bước, không mất dữ liệu.
- [ ] Không chạy SQL 102 thì trang cũ vẫn hoạt động, trang mới báo "cần chạy SQL 102".

### 3.14 Cần chốt trước khi code mục 3

1. **Vị trí trong website:** hành trình A thay trang `/tuan-thu` hiện tại cho tổ chức chưa kích hoạt workflow, hay là một khu mới (vd. `/bat-dau`, `/workflows`) đặt cạnh Tuân thủ? Khu mới nằm ngoài các thư mục của scope Tuân thủ nên cần bạn đồng ý (câu hỏi mở 1).
2. **Tổ chức đã dùng Tuân thủ** (đã có vai trò, chuỗi duyệt, thành viên): có **chuyển đổi tự động** thành một `wf_cua_to_chuc` đang chạy (đọc ngược từ `tt_*`) không? Hay cho họ đi lại hành trình A?
3. **Đăng ký tự do** (A0 mở cho mọi người) hay vẫn **chỉ admin cấp tài khoản** như hiện tại?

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
