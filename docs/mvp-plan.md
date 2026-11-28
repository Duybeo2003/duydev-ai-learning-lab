# Kế hoạch MVP: Duy Dev — AI Learning Lab (cập nhật lần 3: quy trình Skills, kiểm chứng theo bản nội dung, lỗi lưu và nhiều tab, CSP)

## Bối cảnh

`g:\Claude_code` đang trống nên đây là dự án mới. Website cá nhân này ghi lại quá trình học AI, AI Automation và **Claude Skills**: lộ trình, sổ tay kiến thức, skills, workflow. Mở trang ra là thấy **đang học gì, đã làm được gì và bước tiếp theo là gì**.

MVP chạy hoàn toàn trong trình duyệt (localStorage). Không có backend, không kết nối AI, không chạy skill hay workflow. Các lớp được tách rõ để sau này thêm server AI hoặc đồng bộ dữ liệu.

Bản này cập nhật toàn bộ kế hoạch trước theo yêu cầu bổ sung Claude Skills:

- 5 chủ đề mới trong lộ trình;
- mục "Skills của tôi";
- liên kết giữa skill, bài học và bước workflow;
- dữ liệu, sao lưu và chuyển đổi dữ liệu cũ;
- danh sách skill được dùng khi xây website.

**Cập nhật lần 3** (theo phản hồi mới, giữ phạm vi MVP, đã rà soát cơ chế ghi nhiều tab):

- quy trình làm việc với Skills: CLAUDE.md, `docs/skill-usage.md`, 2 skill riêng của dự án, làm từng chức năng (mục 12–13);
- kiểm chứng skill gắn với bản nội dung đã thử (mục 5–6);
- sửa nhận định về CSP và rà soát an toàn nội dung (mục 7b);
- lưu có kiểm tra lỗi và xung đột nhiều tab (mục 7);
- tiến độ chủ đề tính theo tổng số chủ đề hiện có (mục 4, 6, 14);
- dự án dựng thẳng tại `g:\Claude_code` để CLAUDE.md và skill dự án có hiệu lực.

Hiện trạng đã kiểm tra: thư mục trống, chưa có mã nguồn, chưa có CLAUDE.md, chưa có skill riêng của dự án.

## 1. Cách tôi hiểu yêu cầu

- Trang chính (landing kết hợp không gian học) có 7 mục trên thanh điều hướng: **Giới thiệu · Tổng quan · Lộ trình · Sổ tay · Skills · Workflow · Dữ liệu**. Bài học, skill và workflow có trang xem/sửa riêng.
- Mọi con số đều tính từ dữ liệu thật. Nội dung minh họa có nhãn riêng và không được tính.
- Có đủ thao tác thêm, sửa, xóa cho:
  - chủ đề (sắp xếp, trạng thái);
  - bài học (tìm kiếm, lọc, ghim, Markdown và code);
  - **skill** (tìm kiếm, lọc, ví dụ, lần thử, kiểm chứng);
  - workflow (các bước, prompt AI, rẽ nhánh, người kiểm tra, xử lý lỗi, kiểm thử, bài học rút ra). Sơ đồ workflow dựng bằng HTML từ dữ liệu, không dùng ảnh.
- **Liên kết kiến thức:** skill ↔ bài học, và mỗi bước workflow có thể tham chiếu skill liên quan. Xóa skill chỉ gỡ liên kết, không đụng tới nội dung bài học hay workflow.
- Skill chỉ ở trạng thái **"Đã kiểm chứng"** khi bạn gắn nó với một lần thử Đạt mà bạn đã ghi lại.
- Ứng dụng **chỉ lưu nội dung và kết quả bạn ghi lại**. Không có nút "Chạy skill". File sao lưu JSON **không phải** gói skill để cài vào Claude.
- Workflow mẫu "Ghi bài từ tài liệu" có hai phần tách bạch:
  - bản mô tả trong thư viện, gắn nhãn "Ví dụ minh họa";
  - màn hình thực hành nhập tay, vì chưa kết nối AI. Ứng dụng không tạo phản hồi AI giả.
- Có sao lưu/khôi phục JSON, cho chọn hợp nhất hoặc thay thế, hỏi xác nhận trước khi ghi đè. Dữ liệu phiên bản cũ phải đọc được hoặc được chuyển đổi an toàn.

## 2. Giả định (tự chọn phương án đơn giản)

1. Mã nguồn đặt **trực tiếp tại `g:\Claude_code\`**, là thư mục làm việc dự kiến của phiên VS Code. Đây là lựa chọn tổ chức dự án để nhận skill ngay từ gốc. Trước khi thực hiện, kiểm tra lại thư mục và tiếp tục trên mã đã có nếu hiện trạng đã thay đổi. Skill trong thư mục con cũng có thể được Claude Code phát hiện khi làm việc với các tệp thuộc thư mục đó, tùy phiên bản và cấu hình.
2. **Không backend, chưa kết nối AI, không thực thi skill hay workflow.** Thư mục `src/ai/` có sẵn interface và trạng thái kết nối. README mô tả API mà server sau này cần cung cấp; API key sẽ nằm ở server.
3. Trạng thái bài học dùng để lọc: Nháp / Cần ôn lại / Đã hiểu.
4. "Workflow thử nghiệm thành công" là workflow thật có ít nhất 1 lần chạy được bạn ghi là *Thành công*.
5. Lộ trình khởi đầu có **12 chủ đề**, tất cả ở trạng thái *Chưa bắt đầu*:
   - 7 chủ đề cũ;
   - **5 chủ đề Claude Skills** (xem mục 9), đặt trước chủ đề cuối "Dự án thực hành phục vụ công việc cá nhân".

   Đây chỉ là khung chủ đề: tên, mô tả ngắn, gợi ý hành động đầu tiên và link tài liệu chính thức. Không tạo bài học và không ghi nhận tiến độ cho các chủ đề này.
6. Nội dung minh họa gồm **1 bài học, 1 skill, 1 workflow**, đều gắn nhãn "Ví dụ minh họa":
   - không được tính vào số liệu và hoạt động;
   - skill mẫu ở trạng thái *Đang viết*, có 0 lần thử;
   - hai bước AI của workflow mẫu tham chiếu tới skill mẫu.
7. "Đã kiểm chứng" phải gắn với **một lần thử dùng skill thật** (không phải lần thử đối chứng), được ghi là *Đạt*, và **thử trên đúng bản nội dung hướng dẫn hiện tại**.
   - Khi hướng dẫn thay đổi: bản cũ và các lần thử cũ được giữ làm lịch sử, còn nội dung hiện tại được đánh dấu "Cần kiểm chứng lại".
   - Ứng dụng không bao giờ tự chuyển skill sang "Đã kiểm chứng".
8. Liên kết chỉ được lưu ở một phía: `note.skillIds` và `step.skillIds`. Giao diện hiển thị ở cả hai phía.
9. **MVP không có chức năng xuất gói skill.** Các nguồn chính thức đang khác nhau ở chi tiết định dạng:
   - giới hạn `description` là 1.024 ký tự trong tài liệu nền tảng và đặc tả, nhưng 200 ký tự trong Help Center của claude.ai;
   - tập khóa frontmatter được chấp nhận khác nhau giữa Claude Code và khi tải lên.

   Vì vậy chức năng này sẽ làm riêng sau, khi đã chọn nơi cài skill. MVP chỉ có nút "Sao chép nội dung" cho phần hướng dẫn bạn tự viết.
10. Ứng dụng chưa từng chạy nên **chưa có dữ liệu cũ thật**. Dù vậy, cơ chế chuyển đổi theo `schemaVersion` vẫn được xây và kiểm thử:
    - v1 = mô hình trong kế hoạch trước, chưa có skills;
    - v2 = mô hình hiện tại.

    Cơ chế này phục vụ file sao lưu cũ và các lần nâng cấp sau.
11. Sắp xếp chủ đề bằng nút ↑/↓.
12. Định tuyến bằng hash (`#/...`).
13. Font tự host qua Fontsource. Bản build có CSP, nhưng CSP **chỉ là lớp phòng thủ bổ sung**: `connect-src` chỉ chặn fetch, XHR và WebSocket; không chặn ảnh, link hay form. Việc không gửi dữ liệu ra ngoài được bảo đảm bằng các biện pháp ở mục 7b.

## 3. Công nghệ

- **Nền tảng:** React 19 · TypeScript 7 · Vite 8 (theo template create-vite hiện tại).
- **Giao diện:** Tailwind CSS 4 + `@tailwindcss/typography` · `lucide-react` · font Be Vietnam Pro và JetBrains Mono.
- **Markdown:** `react-markdown` + `remark-gfm` + `rehype-highlight`. Không hiển thị HTML thô trong Markdown.
- **Kiểm tra file nhập:** `zod` 4.
- **Kiểm thử:** Vitest cho logic thuần; Playwright dùng Chrome đã cài sẵn (`channel: 'chrome'`). Lint: oxlint.

## 4. Cấu trúc trang và điều hướng

| Hash                                                                                  | Màn hình                                      |
| :------------------------------------------------------------------------------------ | :-------------------------------------------- |
| `#/` · `#/overview` · `#/roadmap` · `#/notes` · `#/skills` · `#/workflows` · `#/data` | Trang chính, cuộn tới mục tương ứng           |
| `#/notes?q=&topic=&tag=&status=&pinned=1` · `#/skills?q=&status=&platform=&topic=`    | Danh sách kèm bộ lọc, giữ nguyên khi quay lại |
| `#/notes/new?topic=…` · `#/notes/:id` · `#/notes/:id/edit`                            | Ghi, đọc và sửa bài học                       |
| `#/skills/new` · `#/skills/:id` · `#/skills/:id/edit`                                 | Thêm, xem và sửa skill                        |
| `#/workflows/new` · `#/workflows/:id` · `#/workflows/:id/edit`                        | Tạo, xem và sửa workflow                      |
| `#/capture`                                                                           | Thực hành workflow mẫu (nhập tay)             |

- **Header:** dính trên cùng, thu gọn thành nút "Menu" khi màn hình hẹp hơn 1024px, có nhãn "Lưu cục bộ · Chưa kết nối AI".
- **Footer:** nhắc dữ liệu chỉ nằm trong trình duyệt này và có nút xuất sao lưu.
- Ba thư viện (Sổ tay, Skills, Workflow) hiện 6 mục đầu, có nút "Xem thêm" để trang chính không quá dài.

**A. Giới thiệu**

- Tiêu đề "Học AI qua từng dự án thực tế" và mô tả ngắn.
- Nút *Tiếp tục học*. Dòng chú thích dưới nút nói rõ nút sẽ mở gì.
  - Có chủ đề Đang học và đã có bài: mở bài gần nhất của chủ đề đó.
  - Có chủ đề Đang học nhưng chưa có bài: tới Lộ trình và làm nổi bật chủ đề đó.
- Nút *Ghi bài học mới*: mở `#/notes/new?topic=<chủ đề đang học>`.
- Thẻ "Đang học":
  - Nếu có chủ đề Đang học: hiện chủ đề đầu tiên theo thứ tự lộ trình, hành động tiếp theo (sửa nhanh được) và bài gần nhất.
  - Nếu chưa có: gợi ý chủ đề *Chưa bắt đầu* đầu tiên kèm nút "Bắt đầu chủ đề này".

**B. Tổng quan**

- **4 ô số liệu**, mỗi ô ghi chú cách tính:
  - bài học đã ghi;
  - chủ đề hoàn thành dạng x/N kèm thanh tiến độ, với **N là tổng số chủ đề hiện có**; lộ trình trống thì hiện "Chưa có chủ đề";
  - skill đã kiểm chứng;
  - workflow thử nghiệm thành công.
- Dòng phụ "Bài cần ôn lại: n".
- 8 hoạt động gần nhất. Hoạt động gồm cả skill: tạo, sửa, đổi trạng thái, ghi lần thử, xóa.

**C. Lộ trình**

- Mỗi chủ đề hiển thị:
  - tên, mô tả, ô chọn trạng thái, hành động tiếp theo;
  - **link tài liệu tham khảo**;
  - "n bài học · m skill →";
  - nút ↑, ↓, sửa, xóa.
- Thêm và sửa chủ đề trong hộp thoại.
- Xóa chủ đề cần xác nhận. Bài học, skill và workflow gắn với chủ đề đó chuyển về "Chưa phân loại".
- Nút "**Thêm chủ đề gợi ý còn thiếu**": thêm lại các chủ đề gợi ý chưa có, chỉ khi bạn bấm.
- Khi lộ trình trống: có nút "Thêm chủ đề" và "Dùng lộ trình gợi ý".

**D. Sổ tay**

- Tìm kiếm không phân biệt dấu. Lọc theo chủ đề, thẻ, trạng thái, đã ghim. Bài đã ghim lên đầu.
- Nút "Ghi bài mới" và "Ghi từ tài liệu".
- **Trang đọc:**
  - cột chữ rộng khoảng 70 ký tự;
  - 6 phần Markdown, khối code có tô màu cú pháp và nút "Sao chép";
  - nguồn tài liệu tự thành link;
  - **chip "Skill liên quan"**.
- **Trình soạn:**
  - các trường Markdown có tab Viết/Xem trước;
  - cột phụ cho chủ đề, thẻ, ngày học, trạng thái, ghim, nguồn và **chọn nhiều skill liên quan**;
  - Ctrl+S để lưu; cảnh báo khi rời trang mà chưa lưu.

**E. Skills của tôi** (mới)

- **Danh sách:**
  - tìm kiếm không phân biệt dấu trong tên, tên định danh, mô tả, mục đích, tình huống dùng, nội dung hướng dẫn;
  - lọc theo trạng thái, nền tảng, chủ đề;
  - mỗi thẻ skill hiện trạng thái, phiên bản, nền tảng, số lần thử Đạt trên tổng, số bài học và bước workflow liên kết;
  - khi trống: có nút "Thêm skill đầu tiên".
- **Trang xem**, theo thứ tự:
  1. Banner "Trang này lưu nội dung và kết quả thử nghiệm do bạn ghi lại. Ứng dụng không chạy skill." Không có nút chạy.
  2. Khối **Kiểm chứng**:
     - nếu đã kiểm chứng: hiện lần thử dùng để kiểm chứng (ngày, bản nội dung, phiên bản, môi trường, model, kết quả);
     - nếu nội dung đã đổi sau lần kiểm chứng: nhãn **"Cần kiểm chứng lại"**, kèm lần kiểm chứng cũ và bản nội dung cũ;
     - nếu chưa kiểm chứng: hiện "Chưa kiểm chứng" và nút "Ghi lần thử";
     - **Lịch sử nội dung:** danh sách các bản r1, r2…, mỗi bản có phiên bản, ngày lưu, số lần thử, và xem được nội dung cũ (chỉ đọc).
  3. Mô tả · Mục đích · Nền tảng/môi trường · Tình huống nên dùng.
  4. Nội dung hướng dẫn: tab *Hiển thị* (Markdown) và *Nguyên văn* (khối mã), nút "Sao chép nội dung".
  5. Tài liệu, mã nguồn, đường dẫn.
  6. Ví dụ đầu vào và kết quả mong đợi.
  7. **Kết quả thử nghiệm:**
     - bảng các lần thử, có thêm/sửa/xóa trong hộp thoại;
     - nút "Dùng lần thử này để kiểm chứng" trên lần thử hợp lệ;
     - đếm riêng lần thử có dùng skill và lần thử đối chứng.
  8. Hạn chế · Việc cần cải tiến.
  9. **Liên kết:**
     - bài học liên quan, có hộp thoại "Liên kết bài học" kèm tìm kiếm;
     - workflow và các bước dùng skill này;
     - chủ đề.
- **Trình soạn:** gồm các trường ở mục 5.
  - Tên định danh được kiểm tra theo quy tắc chính thức, chỉ cảnh báo, không chặn lưu.
  - Nền tảng có gợi ý: claude.ai · Claude Code · Claude API · Claude Managed Agents, và cho tự nhập.
  - Ví dụ có thể thêm hoặc xóa.
  - Trong ô trạng thái, "Đã kiểm chứng" bị khóa cho tới khi có lần thử hợp lệ **trên bản nội dung hiện tại**; khi chọn phải chỉ ra lần thử dùng để kiểm chứng.
  - Sửa nội dung hướng dẫn của một skill đã kiểm chứng: hộp thoại báo trước rằng sẽ tạo bản nội dung mới, trạng thái chuyển sang "Đang thử" và cần kiểm chứng lại; lịch sử được giữ.

**F. Workflow**

- Lưới thẻ workflow, lọc và tìm kiếm.
- **Trang xem:**
  - banner "Đây là bản mô tả — ứng dụng không chạy workflow và không gọi API";
  - sơ đồ Trigger → Input → các bước → Output: trên máy tính xếp ngang (cuộn ngang khi dài), trên điện thoại xếp dọc; mỗi loại bước có màu, icon và chữ riêng; nhánh Đúng/Sai hiện trên bước rẽ nhánh; **bước có skill hiện chip tên skill**;
  - chi tiết từng bước kèm prompt và **link tới skill liên quan**;
  - xử lý lỗi, kiểm thử, bài học rút ra.
- **Trình soạn:**
  - bộ soạn bước: thêm theo loại, ↑/↓, xóa, **chọn skill liên quan cho từng bước**;
  - sơ đồ xem trước cập nhật ngay khi sửa.

**G. Dữ liệu**

- Nơi lưu: localStorage, chỉ trong trình duyệt này, chưa đồng bộ giữa các thiết bị.
- Dung lượng đang dùng và số lượng chủ đề, bài học, skill, workflow.
- **Xuất bản sao lưu (JSON)**, kèm dòng ghi rõ "Đây là bản sao lưu dữ liệu website, không phải gói skill để cài vào Claude".
- Nhập JSON.
- Thông báo khi dữ liệu vừa được chuyển đổi phiên bản, kèm nút tải bản gốc.
- Trạng thái AI: "Chưa kết nối AI".
- Xóa nội dung minh họa.
- Xóa toàn bộ dữ liệu, đặt trong vùng nguy hiểm.

## 5. Mô hình dữ liệu (schemaVersion 2) — `src/domain/types.ts`

```ts
type ID = string; type ISODateTime = string; type LocalDate = string;   // "2026-11-25"
type Outcome = 'success' | 'partial' | 'failed';                          // Đạt / Đạt một phần / Không đạt

type TopicStatus = 'not_started' | 'in_progress' | 'done';
interface Topic { id: ID; title: string; description: string; status: TopicStatus; nextAction: string;
  resources: string[];                                                    // MỚI: link tài liệu tham khảo
  createdAt: ISODateTime; updatedAt: ISODateTime; completedAt?: ISODateTime }  // thứ tự = thứ tự trong mảng

type NoteStatus = 'draft' | 'review' | 'understood';
interface Note { id: ID; title: string; topicId: ID | null; tags: string[]; studyDate: LocalDate; sources: string[];
  content: string; examples: string; understood: string; questions: string; practice: string; nextSteps: string;
  skillIds: ID[];                                                         // MỚI: skill liên quan
  status: NoteStatus; pinned: boolean; isSample: boolean; createdAt: ISODateTime; updatedAt: ISODateTime }

// MỚI — Skills của tôi
type SkillStatus = 'idea' | 'drafting' | 'testing' | 'verified' | 'needs_fix'; // Ý tưởng/Đang viết/Đang thử/Đã kiểm chứng/Cần sửa
interface SkillExample { id: ID; title: string; input: string; expected: string }  // đầu vào + kết quả mong đợi
interface SkillRevision { id: ID; label: string; hash: string; version: string; instructions: string;  // MỚI: bản nội dung r1, r2…
  savedAt: ISODateTime }                                                  // bản đã có lần thử thì chỉ đọc
interface SkillTestRun { id: ID; revisionId: ID;                          // MỚI: bản nội dung đã thử
  testedOn: LocalDate; skillVersion: string; environment: string; model: string;
  mode: 'with_skill' | 'baseline';                                        // có dùng skill / đối chứng không dùng skill
  exampleId: ID | null; input: string; actualResult: string; outcome: Outcome; notes: string }
interface Skill { id: ID; name: string;
  identifier: string;                                                     // tên định danh trong SKILL.md (không bắt buộc)
  description: string; purpose: string; platforms: string[]; whenToUse: string;
  instructions: string;                                                   // nội dung hướng dẫn hiện tại (Markdown / SKILL.md)
  revisions: SkillRevision[]; currentRevisionId: ID;                      // MỚI: lịch sử; bản hiện tại khớp hash(instructions)
  resources: string[]; examples: SkillExample[]; testRuns: SkillTestRun[];
  version: string;                                                        // phiên bản do bạn ghi
  limitations: string; improvements: string; status: SkillStatus;
  verifiedRunId: ID | null;                                               // bắt buộc khi status = 'verified'
  previousVerification: { runId: ID; revisionId: ID; endedAt: ISODateTime } | null; // MỚI: lần kiểm chứng cũ đã hết hiệu lực
  topicId: ID | null; isSample: boolean; createdAt: ISODateTime; updatedAt: ISODateTime }

type WorkflowStatus = 'idea' | 'building' | 'testing' | 'active' | 'needs_fix';
type StepKind = 'action' | 'ai' | 'human_review' | 'condition';
interface WorkflowStep { id: ID; kind: StepKind; title: string; tool: string; description: string;
  prompt: string; condition: string; ifTrue: string; ifFalse: string; onError: string;
  skillIds: ID[] }                                                        // MỚI: skill liên quan tới bước
interface WorkflowTestRun { id: ID; ranOn: LocalDate; environment: string; input: string; result: string;
  outcome: Outcome; notes: string }
interface Workflow { id: ID; name: string; problem: string; status: WorkflowStatus; topicId: ID | null;
  tools: string[]; trigger: string; input: string; steps: WorkflowStep[]; output: string; errorHandling: string;
  testData: string; testRuns: WorkflowTestRun[]; lessons: string; isSample: boolean;
  createdAt: ISODateTime; updatedAt: ISODateTime }

interface ActivityEvent { id: ID; at: ISODateTime; kind: ActivityKind; entityId?: ID; title: string; detail?: string }
// ActivityKind: note_*, topic_*, skill_created/updated/status_changed/test_recorded/deleted, workflow_*, data_imported, data_migrated

interface AppData { schemaVersion: 2; meta: { revision: number; savedAt: ISODateTime };  // MỚI: revision tăng mỗi lần ghi
  topics: Topic[]; notes: Note[]; skills: Skill[]; workflows: Workflow[]; activity: ActivityEvent[] }
interface BackupFile { app: 'duy-dev-ai-learning-lab'; kind: 'website-backup'; schemaVersion: 2;
  exportedAt: ISODateTime; data: AppData }

```

## 6. Quy tắc nghiệp vụ

Đây là các hàm thuần trong `src/domain/`, đều có unit test.

**Số liệu — `stats.ts`**

- **Bài học đã ghi** = số bài học có `isSample = false`.
- **Chủ đề hoàn thành** = số chủ đề có `status = 'done'` trên **tổng số chủ đề hiện có**. Mẫu số không cố định là 12; thêm hoặc xóa chủ đề thì mẫu số đổi theo.
- **Skill đã kiểm chứng** = số skill có `isSample = false` và `status = 'verified'`. Theo quy tắc kiểm chứng bên dưới, mỗi skill này luôn gắn với một lần thử Đạt.
- **Workflow thử nghiệm thành công** = số workflow có `isSample = false` và ít nhất 1 lần chạy `success`.
- **Chủ đề hiện tại** = chủ đề `in_progress` đầu tiên theo thứ tự lộ trình.
- **Hoạt động:** chỉ ghi cho dữ liệu thật; giữ 300 sự kiện mới nhất.

**Kiểm chứng skill — `skillRules.ts`**

- Quy tắc hai chiều: `status = 'verified'` **khi và chỉ khi** `verifiedRunId` trỏ tới một lần thử có `mode = 'with_skill'`, `outcome = 'success'` **và `revisionId = currentRevisionId`**. Quy tắc này được áp ở trình soạn, reducer và schema nhập file.
- **Bản nội dung:** nhận diện bằng hash của nội dung hướng dẫn, sau khi chuẩn hóa ký tự xuống dòng. Hash tính đồng bộ, không cần HTTPS. Khi lưu mà nội dung đổi:
  - bản hiện tại đã có lần thử: giữ nguyên bản đó (chỉ đọc) và tạo bản mới;
  - bản hiện tại chưa có lần thử nào: cập nhật luôn bản đó, vì bản nháp chưa thử không cần lưu lịch sử.
- Skill đang "Đã kiểm chứng" mà nội dung đổi (sau khi bạn xác nhận trong hộp thoại):
  - trạng thái chuyển sang "Đang thử";
  - lần kiểm chứng cũ được chuyển vào `previousVerification`;
  - giao diện hiện "Cần kiểm chứng lại".

  Đổi mô tả, mục đích, nền tảng… không ảnh hưởng tới kiểm chứng.
- Lần thử mới mặc định gắn với bản nội dung hiện tại. Có thể chọn bản cũ khi ghi lại lần thử đã làm trước đó; lần thử trên bản cũ chỉ là lịch sử, không dùng để kiểm chứng bản hiện tại.
- Ứng dụng không tự suy ra trạng thái. Lưu nội dung hay ghi một lần thử Đạt đều không đổi trạng thái. Chỉ có hai cách để đặt "Đã kiểm chứng":
  - chọn trạng thái này trong trình soạn, kèm chọn lần thử dùng để kiểm chứng;
  - bấm "Dùng lần thử này để kiểm chứng".
- Lần thử đang dùng để kiểm chứng **không xóa được**, và không đổi được kết quả hay loại lần thử. Muốn thay đổi, phải đổi trạng thái skill hoặc chọn lần thử khác trước.
- `version` là nhãn bạn tự ghi, chỉ để tham khảo. Việc kiểm chứng dựa trên bản nội dung, không dựa trên nhãn này.
- `identifier` được kiểm tra theo tài liệu Agent Skills: tối đa 64 ký tự; chỉ chữ thường, số, dấu gạch nối; không chứa "anthropic" hay "claude". Sai quy tắc chỉ hiện cảnh báo, không chặn lưu.

**Liên kết và xóa**

- **Xóa skill:**
  1. Hộp thoại xác nhận nêu số bài học, số bước và số workflow sẽ bị gỡ liên kết. Hộp thoại ghi rõ nội dung bài học và workflow được giữ nguyên; ví dụ và lần thử của skill bị xóa theo skill.
  2. Reducer chỉ bỏ id khỏi `note.skillIds` và `step.skillIds`, cập nhật `updatedAt`, không đổi trường nào khác.
  3. Thông báo nhanh và nhật ký hoạt động ghi số liên kết đã gỡ.
- **Xóa chủ đề:** `topicId` của bài học, skill và workflow liên quan chuyển thành `null`, hiển thị là "Chưa phân loại".
- **Xóa bài học hoặc workflow:** liên kết tới skill nằm ngay trong đối tượng nên mất theo. Sự kiện hoạt động cũ vẫn còn, nhưng chỉ dạng chữ, không còn link.
- **Xóa ví dụ của skill:** các lần thử đã dùng ví dụ đó được giữ nguyên, `exampleId` chuyển thành `null`.
- **Bản nội dung của skill** không xóa riêng được; chỉ mất khi xóa cả skill.
- Mọi hộp thoại xóa đều nêu rõ những liên kết bị ảnh hưởng trước khi bạn xác nhận.

## 7. Lưu trữ, chuyển đổi dữ liệu cũ và sao lưu

**Lớp lưu trữ — `storage/localStore.ts`**

- Interface `DataStore { load(); save(data); subscribe(onExternalChange) }`, cài đặt bằng localStorage với khóa `duydev-ai-lab:data`.
- Lần đầu chưa có dữ liệu: tạo dữ liệu khởi đầu gồm 12 chủ đề và 3 mục minh họa.
- Hết dung lượng hoặc trình duyệt chặn localStorage: báo lỗi rõ ràng.
- Sự kiện `storage` thông báo thay đổi cho các tab khác; việc ghi được điều phối theo cơ chế khóa bên dưới.

**Ghi dữ liệu an toàn: lỗi lưu và nhiều tab — `storage/commit.ts`**

- Mọi thay đổi đi qua `commit(action)` bất đồng bộ, trả về `{ ok: true }` hoặc `{ ok: false, reason }`.
- Dùng một khóa Web Locks chung có tên `duydev-ai-lab:write`, chế độ `exclusive`. Tất cả đường ghi dữ liệu chính đều dùng khóa này, gồm tạo/sửa/xóa, thao tác nhanh, khởi tạo dữ liệu, chuyển đổi phiên bản, nhập/hợp nhất/thay thế và xóa dữ liệu.
- Trong callback giữ khóa, thực hiện lần lượt:
  1. đọc và kiểm tra **bản mới nhất** trong localStorage;
  2. đối chiếu dữ liệu gốc của thao tác để phát hiện xung đột;
  3. áp thay đổi bằng reducer;
  4. ghi snapshot mới với `meta.revision` tăng từ bản vừa đọc và đọc lại để xác nhận;
  5. trả kết quả rồi giải phóng khóa.

  Các tab được ghi lần lượt. `meta.revision` dùng để nhận diện bản dữ liệu; sự kiện `storage` dùng để cập nhật thông tin ở tab khác. Việc đọc trước/đọc lại sau khi ghi chỉ hỗ trợ kiểm tra, không cung cấp khóa cho cả chuỗi thao tác.
- **Kiểm tra môi trường ghi:** MVP dùng Web Locks trong trình duyệt hỗ trợ tại localhost hoặc HTTPS. Nếu thiếu API hoặc storage bị chặn, hiển thị giới hạn cụ thể và hướng dẫn mở bằng môi trường hỗ trợ; vẫn cho đọc/xuất dữ liệu truy cập được, giữ nội dung đang soạn. Không chuyển sang cơ chế ghi không khóa rồi báo đã bảo vệ nhiều tab.
- **Xử lý xung đột:**
  - lệnh sửa/xóa giữ bản chụp đối tượng tại thời điểm bắt đầu thao tác để đối chiếu trong khóa; `updatedAt` chỉ là một tín hiệu, vì hai lần sửa có thể cùng dấu thời gian;
  - nếu đối tượng đã thay đổi, trả về xung đột và giải phóng khóa trước khi hiện lựa chọn "Xem bản mới" / "Ghi đè bằng bản của tôi" / "Tiếp tục sửa";
  - lựa chọn ghi đè tạo một lệnh mới, lấy lại khóa và kiểm tra bản mà người dùng vừa xác nhận; nếu có thay đổi tiếp thì báo xung đột mới;
  - nếu đối tượng đã bị xóa, cho chọn "Lưu thành bản mới" hoặc "Hủy"; tạo bản mới bằng ID mới trong khóa;
  - nhập hoặc thay thế toàn bộ dữ liệu gắn với `meta.revision` của bản đã xem trước. Nếu dữ liệu thay đổi trong lúc chờ xác nhận, tính lại bản xem trước trước khi ghi;
  - hộp thoại và việc chờ người dùng diễn ra ngoài vùng giữ khóa.
- **Khi lưu thất bại** (hết dung lượng, bị chặn, xung đột, dữ liệu hỏng hoặc lỗi lấy khóa):
  - trình soạn giữ nguyên nội dung đang sửa và hiện lỗi cụ thể;
  - thao tác nhanh (ghim, đổi trạng thái, sắp xếp) chỉ cập nhật sau khi ghi thành công;
  - thông báo "Đã lưu" chỉ xuất hiện sau kết quả ghi đã xác nhận; nếu chưa xác nhận được kết quả, giữ bản đang sửa và báo trạng thái đó.
- **Bản đang sửa:**
  - khi tab khác đổi dữ liệu, trình soạn giữ bản đang nhập và hiện thông báo;
  - bản nháp được lưu tạm vào `sessionStorage` của tab để khôi phục sau tải lại trong cùng phiên tab; thao tác lưu nháp cũng phải xử lý lỗi;
  - bản nháp chỉ bị xóa sau khi lưu dữ liệu chính thành công hoặc khi người dùng xác nhận bỏ bản nháp;
  - có cảnh báo khi rời trang hoặc đóng tab mà chưa lưu. `sessionStorage` hết vòng đời khi phiên tab kết thúc, vì vậy MVP chỉ cam kết khôi phục trong phạm vi phiên đó; nếu lưu nháp thất bại, thông báo ngay và giữ nội dung trong trình soạn.
- Dữ liệu hỏng trong storage được giữ nguyên để tải về khôi phục.
- Khi sao lưu trước chuyển đổi phiên bản gặp lỗi dung lượng hoặc quyền truy cập, dừng chuyển đổi, giữ bản gốc và cho tải bản gốc về.
- Id dùng `crypto.randomUUID` khi có sẵn, với phương án tạo ID dự phòng phù hợp.

Tài liệu đối chiếu: [HTML Standard về localStorage và ghi đồng thời](https://html.spec.whatwg.org/multipage/webstorage.html), [Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API), [vòng đời sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage).

**Chuyển đổi phiên bản — `storage/migrations.ts`**

- Chuyển v1 → v2 chỉ **thêm** các trường mới với giá trị rỗng: `meta`, `skills: []`, `topic.resources`, `note.skillIds`, `step.skillIds`. Mọi trường khác của bài học, workflow và chủ đề giữ nguyên.
- Trước khi ghi bản v2 vào localStorage, bản gốc được chép sang khóa `duydev-ai-lab:backup:v1:<thời điểm>`. Ứng dụng báo cho bạn và có nút tải bản gốc.
- Chuyển đổi không tự thêm chủ đề. Các chủ đề Claude Skills chỉ được thêm khi bạn bấm "Thêm chủ đề gợi ý còn thiếu".
- Dữ liệu không đọc được hoặc có `schemaVersion` mới hơn ứng dụng: **không ghi đè**. Bản gốc được chép sang khóa dự phòng và ứng dụng báo cho bạn.

**Xuất dữ liệu:** tải file `duydev-ai-lab-backup-YYYY-MM-DD.json` có `kind: 'website-backup'`. Giao diện và README ghi rõ đây không phải gói skill.

**Nhập dữ liệu:**

1. Chọn file JSON, tối đa 10 MB.
2. `JSON.parse`, rồi chuyển đổi nếu file là v1.
3. Kiểm tra bằng zod theo schema v2:
   - lỗi báo bằng tiếng Việt, kèm vị trí;
   - phát hiện id trùng;
   - áp quy tắc kiểm chứng skill.
4. Hiện tóm tắt nội dung file.
5. Chọn cách nhập:
   - **Hợp nhất**, ghép theo `id` cho từng loại: chủ đề, bài học, skill, workflow.
     - Mục có ở cả hai bên: giữ bản có `updatedAt` mới hơn; nếu bằng nhau thì giữ bản hiện tại.
     - Mục chỉ có trong file: được thêm vào; chủ đề mới nối vào cuối lộ trình.
     - Nhật ký hoạt động được gộp theo id.
     - Sau khi hợp nhất: gỡ các liên kết tới skill hoặc chủ đề không tồn tại và báo số lượng.
     - Xem trước theo từng loại: thêm X · cập nhật Y · giữ nguyên Z. Có ghi chú: hợp nhất không xóa mục nào, nên mục đã xóa ở máy này sẽ xuất hiện lại nếu file còn chứa.
   - **Thay thế:** thay toàn bộ dữ liệu hiện tại.
6. Xác nhận trong hộp thoại, nêu rõ những gì sẽ bị ghi đè, kèm nút "Xuất sao lưu hiện tại trước".

## 7b. Rà soát an toàn nội dung và CSP (sửa nhận định trước)

Nhận định cũ "CSP `connect-src 'self'` chặn mọi request ra ngoài" là **không đúng**:

- `connect-src` chỉ áp dụng cho fetch, XHR, WebSocket, EventSource và beacon; không áp dụng cho ảnh, link, form hay iframe;
- CSP đặt bằng thẻ meta không hỗ trợ một số chỉ thị, ví dụ `frame-ancestors`;
- khi chạy `npm run dev` thì không có CSP.

Vì vậy bảo vệ chính nằm ở mức component, hoạt động cả khi dev lẫn khi build. CSP chỉ là lớp bổ sung. Các phần cần rà:

- **Markdown:**
  - HTML thô không bao giờ trở thành phần tử trang; chỉ hiện thành chữ hoặc bị bỏ;
  - giữ bộ lọc URL an toàn mặc định của react-markdown, không thêm plugin cho phép HTML.
- **Ảnh và URL bên ngoài:**
  - ảnh Markdown trỏ tới URL ngoài **không được tải tự động**; thay bằng ô "Ảnh bên ngoài" kèm link để bạn tự mở;
  - chỉ hiển thị trực tiếp ảnh `data:image/` dạng png, jpeg, gif, webp;
  - mọi link (trong Markdown, nguồn tài liệu, link tham khảo của chủ đề và skill) chỉ chấp nhận `http`, `https`, `mailto`; loại khác hiện thành chữ;
  - link mở tab mới với `rel="noopener noreferrer"`; trang đặt `<meta name="referrer" content="no-referrer">`.
- **Nhập JSON:**
  - giới hạn 10 MB, schema zod chặt (giới hạn độ dài chuỗi, id hợp lệ), không dùng `eval`;
  - nội dung nhập vào đi qua đúng các lớp lọc Markdown và URL ở trên.
- **CSP khi build** (thẻ meta, chèn bằng plugin Vite): `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'`
  - E2E kiểm tra không có vi phạm CSP trong toàn bộ bài test;
  - nếu phải nới chỉ thị nào thì ghi lý do vào CLAUDE.md.
- Bài test request mạng chỉ là **một** tín hiệu bổ sung. Nó không thay thế các bài test riêng cho từng phần trên (mục 14).

## 8. Lưu trữ khác thực thi; workflow mẫu và AI

**Phân biệt lưu trữ và thực thi**

- Ứng dụng chỉ quản lý nội dung và kết quả bạn ghi lại.
- **Không có nút "Chạy skill" hay "Chạy workflow"** ở bất kỳ đâu. Mỗi lần thử hoặc lần chạy là bản ghi bạn nhập sau khi thử ở công cụ thật, có trường môi trường và model.

**Workflow mẫu** (minh họa, trạng thái *Đang xây dựng*)

- Các bước:
  1. [Xử lý] Nhập nội dung tài liệu.
  2. [AI] Đề xuất bản tóm tắt.
  3. [AI] Rút ra thuật ngữ và câu hỏi ôn tập.
  4. [Rẽ nhánh] Kết quả AI hợp lệ? Nếu sai hoặc chưa kết nối AI: chuyển sang nhập tay.
  5. [Người kiểm tra] Tôi kiểm tra, chỉnh sửa.
  6. [Xử lý] Lưu thành bài học.
  7. [Xử lý] Gắn với chủ đề trong lộ trình.
- Bước 2 và 3 tham chiếu skill mẫu.
- 0 lần chạy.

**Skill mẫu** (minh họa)

- Tên định danh `summarizing-study-materials`, đặt theo dạng gerund như tài liệu khuyến nghị.
- Nội dung hướng dẫn là một SKILL.md hợp lệ theo đặc tả, có `description` không quá 200 ký tự để đạt cả giới hạn chặt nhất.
- Có 1 ví dụ đầu vào/kết quả mong đợi, 0 lần thử, trạng thái *Đang viết*.

**Màn hình `#/capture`**

- Các khối được đánh số theo đúng 6 bước của quy trình bạn mô tả.
- Bước AI hiện nhãn "Chưa kết nối AI" và ô để bạn tự viết.
- Phải tick "Tôi đã kiểm tra" thì mới lưu được.
- Khi lưu: tạo bài học trạng thái Nháp, gắn với chủ đề đã chọn.
- Link vào màn hình này có nhãn "Thực hành quy trình này (nhập tay)", không gọi là "chạy".

**Lớp AI — `src/ai/aiClient.ts`**

- `getLearningAi()` trả về `null` trong MVP, nên không phát sinh request mạng nào.
- README mô tả API server tương lai: `GET /api/ai/status`, `POST /api/ai/summarize`, `POST /api/ai/study-aids`.

## 9. Chủ đề Claude Skills trong lộ trình

Nguồn chính thức đã đọc ngày 25/11/2026:

- tài liệu nền tảng: [Agent Skills overview](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview), [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [Skills guide (API)](https://platform.claude.com/docs/en/build-with-claude/skills-guide);
- Claude Code: [Skills trong Claude Code](https://code.claude.com/docs/en/skills);
- đặc tả mở: [Agent Skills specification](https://agentskills.io/specification);
- Help Center: ["What are Skills?"](https://support.claude.com/en/articles/12512176-what-are-skills), ["How to create custom Skills"](https://support.claude.com/en/articles/12512198-creating-custom-skills);
- bài viết của Anthropic: ["Skills explained"](https://claude.com/blog/skills-explained), ["Building effective agents"](https://www.anthropic.com/engineering/building-effective-agents);
- MCP: [What is MCP](https://modelcontextprotocol.io/docs/getting-started/intro).

| #  | Chủ đề                                               | Khung nội dung (mô tả ngắn theo tài liệu)                                                                                                                                                                                                                                           |
| :- | :--------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7  | Claude Skills là gì và khi nào cần sử dụng           | Skill là thư mục có `SKILL.md` và tài nguyên tùy chọn; Claude tự nạp skill khi phù hợp với yêu cầu. Skill được nạp theo 3 mức: metadata (\~100 token), rồi nội dung `SKILL.md`, rồi tài nguyên. Khác prompt ở chỗ dùng lại được qua nhiều cuộc trò chuyện.                          |
| 8  | Phân biệt Prompt, Skill, MCP và Workflow             | Prompt: chỉ dẫn trong một cuộc trò chuyện. Skill: quy trình hoặc kiến thức chuyên môn dùng lại được. MCP: chuẩn mở kết nối ứng dụng AI với hệ thống bên ngoài ("MCP kết nối dữ liệu, Skill dạy cách dùng dữ liệu đó"). Workflow: LLM và công cụ được điều phối theo luồng định sẵn. |
| 9  | Cấu trúc và cách viết một skill                      | Frontmatter bắt buộc có `name` và `description`; `description` viết ở ngôi thứ ba, nêu skill làm gì và khi nào dùng. Phần thân dưới 500 dòng; tham chiếu tới file khác chỉ sâu 1 cấp; có thể kèm `scripts/`, `references/`, `assets/`.                                              |
| 10 | Cách thử nghiệm, đánh giá và cải tiến skill          | Xây đánh giá trước, với ít nhất 3 tình huống. Đo kết quả khi chưa dùng skill (baseline), viết hướng dẫn tối thiểu, rồi chạy lại và so sánh. Thử với các model định dùng; quan sát cách Claude dùng skill để cải tiến.                                                               |
| 11 | Áp dụng skill vào công việc thực tế và AI Automation | Đóng gói các quy trình lặp lại thành skill; kết hợp với MCP và workflow. Về bảo mật: chỉ dùng skill từ nguồn tin cậy, kiểm tra script, không đặt API key trong skill.                                                                                                               |

- Mỗi chủ đề có `resources` trỏ tới các trang liên quan ở trên và một gợi ý hành động đầu tiên. Trạng thái: Chưa bắt đầu.
- Chủ đề 12 là "Dự án thực hành phục vụ công việc cá nhân".
- Bảng "Kết quả thử nghiệm" của mục Skills đã có trường đối chứng (baseline), model và môi trường, nên bạn ghi được kết quả theo đúng quy trình đánh giá chính thức.

## 10. Thiết kế giao diện

- **Màu sắc:** nền sáng dịu, thẻ trắng, chữ màu slate đậm, điểm nhấn xanh ngọc (nút chính teal-700 để đủ tương phản theo chuẩn AA).
- **Màu trạng thái** luôn đi kèm chữ hoặc icon:
  - chủ đề: xám = Chưa bắt đầu / xanh dương = Đang học / xanh lục = Hoàn thành;
  - bài học: xám = Nháp / hổ phách = Cần ôn lại / xanh lục = Đã hiểu;
  - workflow: xám = Ý tưởng / xanh dương = Đang xây dựng / tím = Đang thử nghiệm / xanh lục = Hoạt động / hồng đỏ = Cần sửa;
  - **skill:** Ý tưởng xám / Đang viết xanh dương / Đang thử tím / Đã kiểm chứng xanh lục kèm dấu tích / Cần sửa hồng đỏ;
  - loại bước: xám = xử lý / tím = AI / hổ phách = người kiểm tra / cam = rẽ nhánh.
- **Chữ:** trang đọc dùng `prose`, rộng khoảng 70 ký tự. Nội dung SKILL.md nguyên văn hiển thị bằng font monospace.
- **Điện thoại:** 1 cột, không tràn ngang.
- **Chuyển động:** tối thiểu, tôn trọng `prefers-reduced-motion`.
- **Khả năng truy cập:** link bỏ qua menu, viền focus rõ, `<dialog>` gốc của trình duyệt, `aria-live`.
- **Trạng thái trống** có hướng dẫn hành động ở mọi danh sách, bao gồm skill, ví dụ, lần thử, bài học liên quan.

## 11. Cấu trúc mã nguồn

```
g:\Claude_code\                (gốc dự án = thư mục làm việc của phiên)
├─ CLAUDE.md                   hướng dẫn dự án, ngắn gọn
├─ .claude/skills/ai-lab-implementation/SKILL.md · .claude/skills/ai-lab-verification/SKILL.md
├─ docs/mvp-plan.md (kế hoạch đã duyệt) · docs/skill-usage.md (kiểm kê và nhật ký dùng skill)
├─ package.json · vite.config.ts (plugin chèn CSP khi build) · tsconfig*.json · playwright.config.ts · README.md · .gitignore
├─ e2e/acceptance.spec.ts · e2e/fixtures/data-v1.json
└─ src/
   ├─ main.tsx · App.tsx · index.css
   ├─ domain/     types · labels · factories · seed (12 chủ đề + 3 mục minh họa) · stats · search · skillRules · hash · safeUrl · format
   ├─ storage/    schema (zod v2) · migrations (v1→v2) · localStore · commit (ghi an toàn, xung đột) · backup (export / parse / merge / sanitize / diff)
   ├─ state/      reducer · actions · AppDataProvider
   ├─ ai/         aiClient
   ├─ router/     hashRouter
   ├─ components/ ui/ · layout/ · markdown/ · workflow/WorkflowDiagram · links/SkillPicker
   └─ features/   hero · overview · roadmap · notes · skills · workflows · capture · data

```

## 12. Quy trình dùng Skills cho dự án

**Kiểm kê skill** (kiểm tra ngày 25/11/2026). Ba trạng thái luôn được tách riêng, không dùng thay cho nhau:

- **có sẵn:** gọi được trong phiên;
- **đã nạp/đọc:** đã nạp bằng Skill tool, hoặc đã đọc file SKILL.md;
- **đã áp dụng:** đã dùng cho một việc cụ thể và có kết quả.

| Skill                                          | Nguồn / đường dẫn                                                                                                                                                                                                     | Mục đích với dự án                                                                 | Có sẵn               | Đã nạp/đọc                            | Đã áp dụng                                                        |
| :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- | :------------------- | :------------------------------------ | :---------------------------------------------------------------- |
| `claude-api`                                   | Đi kèm Claude Code                                                                                                                                                                                                    | Tra URL tài liệu chính thức; tham chiếu cho phần API server tương lai trong README | Có                   | Đã nạp (Skill tool, lúc lập kế hoạch) | Có: dùng bảng `live-sources.md` để tìm các trang tài liệu ở mục 9 |
| `skill-creator`                                | Đồng bộ từ claude.ai: `~/.claude/skills/synced/…/skill-creator`                                                                                                                                                       | Tạo 2 skill riêng của dự án                                                        | Có                   | Chưa                                  | Chưa                                                              |
| `dataviz`                                      | Đi kèm Claude Code                                                                                                                                                                                                    | Ô số liệu và thanh tiến độ ở Tổng quan                                             | Có                   | Chưa                                  | Chưa                                                              |
| `run`                                          | Đi kèm Claude Code                                                                                                                                                                                                    | Khởi chạy app và kiểm tra trực tiếp                                                | Có                   | Chưa                                  | Chưa                                                              |
| `code-review`                                  | Đi kèm Claude Code                                                                                                                                                                                                    | Rà lỗi logic trước khi bàn giao                                                    | Có                   | Chưa                                  | Chưa                                                              |
| `init`                                         | Đi kèm Claude Code                                                                                                                                                                                                    | Rà CLAUDE.md so với mã thực tế, sau khi đã có mã                                   | Có                   | Chưa                                  | Chưa                                                              |
| `frontend-design`                              | Plugin của Anthropic trong marketplace `claude-plugins-official` (v1.1.1), **chưa cài**. File có tại `~/.claude/plugins/marketplaces/claude-plugins-official/plugins/frontend-design/skills/frontend-design/SKILL.md` | Thiết kế UI mới hoặc thay đổi UI đáng kể                                           | **Thiếu** (chưa cài) | Mới đọc 12 dòng đầu để kiểm kê        | Chưa                                                              |
| `webapp-testing`                               | Không tìm thấy trong phiên, trong thư mục skill hay trong marketplace đã cache                                                                                                                                        | Kiểm tra tương tác trình duyệt                                                     | **Thiếu**            | —                                     | —                                                                 |
| `ai-lab-implementation`, `ai-lab-verification` | Sẽ tạo tại `.claude/skills/`. Đây là skill riêng của dự án, **không phải** skill mặc định của Anthropic                                                                                                               | Quy trình triển khai và quy trình nghiệm thu                                       | Chưa có              | —                                     | —                                                                 |

**Cách xử lý skill còn thiếu** (không giả vờ đã kích hoạt):

- `frontend-design`:
  - đọc trực tiếp file SKILL.md trong cache marketplace chính thức bằng công cụ Read, rồi áp dụng trong giới hạn yêu cầu của bạn (gọn gàng, tập trung việc học, không lạm dụng hiệu ứng);
  - trong nhật ký ghi là "đã đọc file", không ghi "đã nạp";
  - muốn nạp đúng cách thì bạn chạy `/plugin install frontend-design@claude-plugins-official`.
- `webapp-testing`: thay bằng bộ test Playwright của dự án (`npm run test:e2e`, cùng công cụ nền) và skill `run`.

**Thiết lập — việc đầu tiên khi triển khai:**

- `CLAUDE.md`, ngắn gọn, gồm:
  - mục tiêu và phạm vi MVP;
  - kiến trúc và quy tắc dữ liệu (mục 5–7b);
  - khi nào dùng skill nào;
  - các lệnh kiểm tra thực tế;
  - điều kiện được báo hoàn thành: đã chạy các lệnh liên quan và ghi kết quả; mục nào không chạy được thì ghi "CHƯA CHẠY" kèm lý do.
- `docs/mvp-plan.md`: bản sao kế hoạch đã duyệt.
- `docs/skill-usage.md`: bảng kiểm kê ở trên và nhật ký. Mỗi dòng nhật ký gồm:
  - công việc;
  - skill và nguồn;
  - cách nạp hoặc đọc;
  - nội dung đã áp dụng;
  - tệp hoặc chức năng thay đổi;
  - lệnh kiểm tra và kết quả;
  - bằng chứng (đường dẫn file kết quả test hoặc ảnh chụp).
- 2 skill riêng của dự án, tạo theo hướng dẫn của `skill-creator` (nạp bằng Skill tool):
  - mỗi skill có `name` và `description` theo đặc tả chính thức;
  - mỗi skill nêu rõ: tình huống dùng · đầu vào cần đọc · các bước · đầu ra · cách kiểm tra kết quả · cách xử lý khi thiếu thông tin hoặc công cụ;
  - `ai-lab-implementation`: làm từng chức năng theo 7 bước (mục 13), kèm các quy tắc dữ liệu bắt buộc;
  - `ai-lab-verification`: chạy kiểm tra theo `package.json`, kiểm tra trình duyệt cho các luồng chính, chụp màn hình máy tính và điện thoại, ghi "CHƯA CHẠY" kèm lý do khi không chạy được, ghi kết quả vào nhật ký.
- Sau khi tạo, thử gọi 2 skill bằng Skill tool. Nếu phiên hiện tại chưa nhận skill mới, tôi đọc file trực tiếp, ghi đúng trạng thái đó và đề nghị bạn chạy `/reload-skills`.

**Khi nào dùng skill nào:**

- UI mới hoặc thay đổi lớn: `frontend-design` (theo cách xử lý ở trên);
- số liệu và tiến độ: `dataviz`;
- kiểm tra tương tác: `ai-lab-verification`, Playwright và `run`;
- trước khi bàn giao: `code-review`;
- tạo hoặc sửa skill của dự án: `skill-creator`;
- tra cứu Claude API: `claude-api`.

Thay đổi nhỏ không bắt buộc gọi skill.

## 13. Thứ tự triển khai (theo từng chức năng)

Với mỗi chức năng, làm đủ 7 bước:

1. nêu yêu cầu và tiêu chí đạt;
2. chọn, nạp và áp dụng skill phù hợp;
3. đọc phần mã liên quan;
4. triển khai giao diện, logic và lưu trữ;
5. chạy kiểm tra phù hợp;
6. sửa lỗi và kiểm tra lại phần bị ảnh hưởng;
7. ghi nhật ký vào `docs/skill-usage.md`, rồi chuyển sang việc tiếp theo.

| #   | Chức năng                                                                           | Skill dự kiến                                         | Kiểm tra ngay sau khi làm                                                                             |
| :-- | :---------------------------------------------------------------------------------- | :---------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| F0  | Thiết lập: khung dự án, CLAUDE.md, docs, 2 skill dự án                              | `skill-creator`                                       | `npm run typecheck` và `npm run build` chạy được; 2 file SKILL.md đúng quy tắc `name`/`description`   |
| F1  | Dữ liệu: types, seed, schema, migrations, commit (lỗi lưu, nhiều tab), backup/merge | `ai-lab-implementation`                               | Unit test: số liệu, xóa và liên kết, xuất/nhập/hợp nhất, chuyển đổi, dữ liệu hỏng, lỗi lưu, xung đột  |
| F2  | Khung giao diện: layout, router, component cơ bản, Markdown an toàn                 | `frontend-design` (đọc file), `ai-lab-implementation` | Unit test lọc URL và Markdown; build                                                                  |
| F3  | Giới thiệu và Tổng quan                                                             | `frontend-design`, `dataviz`                          | Unit test số liệu; ảnh chụp máy tính và điện thoại                                                    |
| F4  | Lộ trình                                                                            | `ai-lab-implementation`                               | E2E: thêm, sửa, xóa, sắp xếp, đổi trạng thái → Tổng quan hiện đúng x/N                                |
| F5  | Sổ tay: danh sách, đọc, soạn, bản nháp, xung đột                                    | `ai-lab-implementation`                               | E2E: tạo, sửa, tìm, đọc, tải lại, xung đột 2 tab, lỗi lưu                                             |
| F6  | Skills: danh sách, xem, soạn, lần thử, bản nội dung, kiểm chứng, liên kết           | `ai-lab-implementation`                               | E2E: thêm/sửa/xóa, lọc, kiểm chứng, kiểm chứng lại, xóa mà vẫn giữ nội dung liên kết                  |
| F7  | Workflow: thư viện, sơ đồ, soạn, skill cho từng bước, lần chạy                      | `frontend-design`, `ai-lab-implementation`            | E2E: tạo và xem, sơ đồ, lần chạy                                                                      |
| F8  | Ghi bài từ tài liệu (`#/capture`)                                                   | `ai-lab-implementation`                               | E2E: nhập tay → lưu bài; không có kết quả AI giả                                                      |
| F9  | Dữ liệu: xuất, nhập, hợp nhất, chuyển đổi, xóa nội dung mẫu                         | `ai-lab-implementation`                               | E2E: xuất → xóa → nhập; nạp dữ liệu v1                                                                |
| F10 | Rà soát an toàn nội dung và CSP (mục 7b)                                            | `ai-lab-verification`                                 | E2E: ảnh ngoài không tải, link không an toàn bị chặn, HTML thô không thành phần tử, không vi phạm CSP |
| F11 | Nghiệm thu tổng, README, bàn giao                                                   | `ai-lab-verification`, `run`, `code-review`, `init`   | Toàn bộ lệnh ở mục 14; sửa lỗi rồi chạy lại                                                           |

## 14. Kiểm tra và nghiệm thu

Các lệnh: `npm run typecheck` · `npm run lint` · `npm test` · `npm run build` · `npm run test:e2e` (máy tính 1280×800 và điện thoại 390×844).

| Tiêu chí                             | Kiểm tra tự động (Playwright)                                                                                                                                                                                                                                                      |
| :----------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khởi tạo đúng                        | Lần đầu mở: đủ 12 chủ đề, 5 chủ đề Claude Skills ở "Chưa bắt đầu" và có link tài liệu; Tổng quan hiện 0 bài học · 0/12 chủ đề · 0 skill · 0 workflow. Thêm 1 chủ đề → 0/13; xóa 2 chủ đề → 0/11                                                                                    |
| Tạo và sửa bài học                   | Tạo bài có khối code → hiển thị đúng → sửa → thấy bản mới                                                                                                                                                                                                                          |
| Tải lại trang vẫn còn dữ liệu        | Tải lại trang → chủ đề, bài học, skill, workflow, liên kết vẫn còn                                                                                                                                                                                                                 |
| Tìm kiếm và bộ lọc                   | Bài học: tìm có dấu/không dấu; lọc theo chủ đề, thẻ, trạng thái, ghim. Skill: tìm kiếm; lọc theo trạng thái, nền tảng, chủ đề                                                                                                                                                      |
| Trạng thái chủ đề cập nhật Tổng quan | Chuyển sang Đang học → thẻ "Đang học" cập nhật; sang Hoàn thành → ô hiện "1/N" theo tổng số chủ đề hiện có, và có hoạt động mới                                                                                                                                                    |
| Skills: thêm, xem, sửa, xóa          | Tạo skill đủ các trường (có ví dụ) → trang xem hiển thị đúng → sửa phiên bản → thấy bản mới → xóa                                                                                                                                                                                  |
| "Đã kiểm chứng" gắn với lần thử      | Chưa có lần thử → không chọn được; lần thử *đối chứng* Đạt → vẫn không chọn được; lần thử *có dùng skill* Đạt → chọn được và trang skill hiện lần thử đó; ô Tổng quan hiện 1; ghi lần thử hay lưu nội dung không tự đổi trạng thái; không xóa được lần thử đang dùng để kiểm chứng |
| Kiểm chứng lại khi nội dung đổi      | Sửa nội dung hướng dẫn của skill đã kiểm chứng → hộp thoại báo trước → skill hiện "Cần kiểm chứng lại" và trạng thái "Đang thử"; ô Tổng quan giảm; bản nội dung cũ và các lần thử cũ còn nguyên. Sửa mô tả thì không mất kiểm chứng                                                |
| Liên kết kiến thức                   | Gắn skill vào bài học từ trình soạn bài và từ trang skill → hiện ở cả hai nơi. Gắn skill vào một bước workflow → chip hiện trên sơ đồ, link hiện ở chi tiết bước                                                                                                                   |
| Xóa skill giữ nội dung               | Hộp thoại nêu đúng số liên kết; sau khi xóa, mọi trường nội dung của bài học và workflow giống hệt trước, chỉ mất liên kết                                                                                                                                                         |
| Tạo và xem workflow                  | Bước AI có prompt, rẽ nhánh, người kiểm tra → sơ đồ và chi tiết đúng; ghi một lần chạy Thành công → ô workflow hiện 1                                                                                                                                                              |
| Xuất rồi nhập lại                    | Xuất → xóa toàn bộ → nhập kiểu Thay thế → chủ đề, bài học, skill (ví dụ, lần thử, trạng thái kiểm chứng), workflow, liên kết khớp hoàn toàn; thử thêm kiểu Hợp nhất                                                                                                                |
| Dữ liệu cũ                           | Nạp `fixtures/data-v1.json` vào localStorage rồi mở app → bài học và workflow còn đủ, có bản gốc dự phòng và thông báo chuyển đổi; nhập file sao lưu v1 cũng được                                                                                                                  |
| Lưu trữ khác thực thi                | Không có nút nào chứa "Chạy skill" hay "Chạy workflow"; mục Dữ liệu có dòng "không phải gói skill"; file xuất có `kind: "website-backup"`                                                                                                                                          |
| Màn hình nhỏ                         | Ở 390px: trang chính, trang bài học, skill, workflow không tràn ngang; menu hoạt động                                                                                                                                                                                              |
| Lỗi lưu                              | Giả lập hết dung lượng (`setItem` ném lỗi) → không có thông báo "Đã lưu", trình soạn giữ nguyên nội dung và hiện lỗi; tải lại trang → dữ liệu cũ còn nguyên                                                                                                                        |
| Nhiều tab                            | 2 tab cùng tạo 2 bài khác nhau, có đồng bộ thời điểm bắt đầu ghi → cả hai bài còn. Kiểm tra tab chờ khóa đọc bản mới nhất sau khi lấy được khóa. Cùng sửa một bài → thấy xung đột; sửa tiếp trong lúc hộp thoại đang mở → xác nhận cũ bị từ chối. Kiểm tra nhập/thay thế khi tab khác đang lưu. Bản nháp còn sau khi tải lại cùng phiên tab                                                           |
| An toàn nội dung                     | Ảnh Markdown trỏ ra ngoài không phát sinh request và hiện ô thay thế; link `javascript:` thành chữ; HTML thô không thành phần tử; nội dung nhập từ JSON cũng vậy; không có vi phạm CSP nào trong bản build                                                                         |
| Không gửi dữ liệu ra ngoài           | Mọi request trong suốt bài test đều tới localhost. Đây chỉ là tín hiệu bổ sung cho dòng "An toàn nội dung"                                                                                                                                                                         |

Unit test (Vitest) gồm:

- tìm kiếm không dấu (bài học, skill) và các bộ lọc;
- số liệu đã loại trừ nội dung mẫu, kể cả skill đã kiểm chứng;
- quy tắc kiểm chứng: lần thử đối chứng không hợp lệ, không xóa được lần thử đang dùng, lần thử trên bản nội dung cũ không kiểm chứng bản hiện tại; chỉ đổi nhãn phiên bản giữ nguyên kết quả theo nội dung;
- kiểm tra tên định danh;
- xóa skill: chỉ gỡ `skillIds`;
- chuyển đổi v1 → v2: so sánh từng trường của bài học và workflow;
- xuất rồi đọc lại cho kết quả giống hệt;
- hợp nhất có skill và gỡ liên kết hỏng;
- dữ liệu hỏng hoặc từ phiên bản mới hơn không bị ghi đè;
- commit: khóa ghi chung cho mọi đường ghi; đọc dữ liệu sau khi lấy khóa; lỗi ghi/đọc lại/lấy khóa; thiếu Web Locks; bản chụp đối tượng thay đổi dù `updatedAt` trùng; đối tượng bị xóa; xác nhận ghi đè đã cũ; nhập/thay thế trên revision đã đổi. Mọi trường hợp lỗi đều giữ bản đang sửa và chỉ báo thành công khi ghi đã được xác nhận;
- bản nội dung skill: tạo bản mới khi bản hiện tại đã có lần thử, sửa tại chỗ khi chưa có, mất kiểm chứng khi nội dung đổi;
- lọc URL an toàn, xử lý ảnh ngoài trong Markdown;
- mẫu số tiến độ đổi theo số chủ đề hiện có; lộ trình rỗng hiển thị trạng thái trống và tránh phép chia cho 0.
- lưu nháp vào sessionStorage thất bại và sao lưu trước chuyển đổi phiên bản thất bại đều có thông báo, giữ nguyên dữ liệu đang có.

Mục nào không chạy được thì ghi **"CHƯA CHẠY"** kèm lý do. Không thay kết quả chạy thật bằng nhận xét "mã có vẻ đúng".

## 15. Bàn giao

- Mã nguồn tại `g:\Claude_code\`. README hướng dẫn chạy: `npm install` → `npm run dev` → mở [http://localhost:5173](http://localhost:5173/).
- Báo cáo bàn giao gồm 5 phần:
  1. đã hoàn thành gì;
  2. **skill nào thực sự đã áp dụng**, khớp với `docs/skill-usage.md`, phân biệt rõ có sẵn / đã nạp hoặc đọc / đã áp dụng;
  3. đã kiểm tra gì và kết quả chạy thực tế: số test đạt và lỗi, đường dẫn ảnh chụp;
  4. phần còn lỗi hoặc chưa kiểm chứng, kể cả các mục "CHƯA CHẠY";
  5. bước tiếp theo.
- Các phần chưa kết nối dịch vụ thật: AI, thực thi skill và workflow, đồng bộ, backend, xuất gói skill.
- Các bước mở rộng sau MVP:
  - server AI giữ API key;
  - xuất `SKILL.md` hoặc gói ZIP theo định dạng chính thức của nơi bạn chọn cài skill, làm thành chức năng riêng có kiểm tra định dạng;
  - đồng bộ và đăng nhập;
  - chuyển sang IndexedDB khi dữ liệu lớn;
  - ôn tập ngắt quãng;
  - nhập workflow từ file JSON của n8n;
  - PWA để dùng offline;
  - triển khai lên static host.

## 16. Prompt đưa vào Claude Code để bắt đầu triển khai

```text
Hãy đọc bản kế hoạch MVP AI Learning Lab đính kèm và dùng nó làm
phạm vi triển khai hiện tại. Bản này đã tích hợp sáu yêu cầu về
quy trình Skills, kiểm chứng theo nội dung, CSP, lỗi lưu, nhiều tab
và tiến độ chủ đề.

Kiểm tra hiện trạng thực tế tại G:\Claude_code trước khi sửa.
Nếu đã có mã nguồn hoặc dữ liệu, tiếp tục từ hiện trạng đó.
Lưu kế hoạch vào docs/mvp-plan.md và triển khai theo F0–F11.

Bắt đầu F0 bằng việc thiết lập CLAUDE.md, docs/skill-usage.md và
hai skill dự án ai-lab-implementation, ai-lab-verification.
Kiểm tra skill thực sự có sẵn trong phiên. Với mỗi skill, ghi
rõ cách nạp/đọc, việc đã áp dụng và bằng chứng kết quả.
Dùng skill-creator nếu có và phù hợp để tạo skill dự án.

Với từng chức năng, hoàn thiện giao diện, logic và lưu trữ,
chạy các kiểm tra liên quan rồi xử lý lỗi trước khi chuyển bước.

Áp dụng mục 7 về khóa Web Locks chung cho mọi đường ghi.
Giữ việc đọc mới nhất, kiểm tra xung đột và ghi trong vùng khóa.
Xử lý các hộp thoại ngoài khóa rồi kiểm tra lại trước khi ghi.
Đọc lại sau setItem hoặc so sánh updatedAt riêng lẻ không đáp ứng
được yêu cầu chống mất dữ liệu khi nhiều tab cùng lưu.

Đảm bảo kiểm chứng skill gắn với đúng bản nội dung đã thử.
Sửa hướng dẫn phải giữ lịch sử và đánh dấu cần kiểm chứng lại.
Tiến độ chủ đề tính theo tổng chủ đề hiện có, kể cả khi bằng 0.
Rà Markdown, URL, ảnh bên ngoài, JSON và CSP theo mục 7b.

Kiểm tra các lệnh trong package.json, chạy typecheck, lint,
unit test, build và E2E trên máy tính, điện thoại theo kế hoạch.
Thêm bằng chứng cho ghi đồng thời nhiều tab, lỗi lưu, nhập dữ liệu
và thay đổi nội dung skill sau khi kiểm chứng.

Thực hiện các bước kỹ thuật thông thường trong phạm vi MVP.
Chỉ hỏi khi có thông tin thật sự thiếu ảnh hưởng tới phạm vi
hoặc dữ liệu hiện có. Khi bị chặn, ghi rõ nguyên nhân và tiếp tục
các phần độc lập có thể thực hiện.

Bàn giao mã nguồn, hướng dẫn chạy, kết quả kiểm tra thực tế,
nhật ký skill đã áp dụng và các mục CHƯA CHẠY kèm lý do.
Tiếp tục triển khai ngay sau khi kiểm tra hiện trạng và thiết lập F0.
```
