# Nâng cấp toàn diện: AI Learning Lab thành phần mềm ghi chú học tập dùng hằng ngày

## Bối cảnh

MVP đã chạy đúng kỹ thuật: 96/96 unit test, 52/52 E2E trên Chrome, ghi an toàn khi mở nhiều tab. Nhưng nó vẫn là một "sổ dữ liệu" có trang giới thiệu, chưa phải phần mềm để mở ra mỗi ngày. Bạn yêu cầu nâng cấp toàn diện để website dùng được như **một phần mềm ghi chú học tập dùng thường nhật**. Tôi xem lại ứng dụng qua ảnh chụp và mã hiện tại, và thấy những thiếu sót sau:

| # | Thiếu sót khi dùng hằng ngày | Bằng chứng |
|---|---|---|
| 1 | Mỗi lần dùng phải mở terminal (`npm run build && npm run preview`); chưa cài được thành ứng dụng, chưa chạy offline | README; chưa có PWA |
| 2 | Điện thoại không ghi được qua `http://192.168.x.x` | Web Locks cần HTTPS hoặc localhost |
| 3 | Trang mở đầu là trang giới thiệu dài **7,9 màn hình** (máy tính) và **12,8 màn hình** (điện thoại), với 7 mục xếp chồng | `home-desktop.png` 1280×6324; `home-mobile.png` ≈ 390×10 780 CSS px |
| 4 | Ghi bài là điền form 13 trường cố định; không có ghi nhanh, mẫu, tự lưu, liên kết giữa các bài | `note-editor-desktop.png`, `Note` có 6 trường nội dung riêng |
| 5 | Chỉ có tìm kiếm trong Sổ tay; không có tìm kiếm toàn cục hay bảng lệnh; không có thùng rác (xóa là mất hẳn) | `NotebookSection`, reducer `note/delete` |
| 6 | Lộ trình là 12 thẻ lớn; không có trang chủ đề, checklist hay tiến độ chi tiết | `RoadmapSection`, `Topic.nextAction` |
| 7 | Không có ôn tập, nhật ký học, đếm thời gian học, hay cách nhìn lại theo tuần | `computeOverview` chỉ có 4 con số |
| 8 | Không có nơi quản lý tài liệu cần đọc hoặc xem (bài viết, video, khóa học) | — |
| 9 | localStorage giới hạn khoảng 5 MB: không chứa nổi nhiều năm ghi chép, không chèn được ảnh chụp màn hình; chưa xin trình duyệt giữ dữ liệu lâu dài; sao lưu hoàn toàn thủ công | `localStore.ts` |
| 10 | Không có giao diện tối; trên điện thoại không có thanh tab hay nút ghi nhanh | `index.css`, `Header.tsx` |
| 11 | Chưa đồng bộ giữa các máy, chưa có AI (cần backend) | `aiClient.ts` trả về `null` |

**Kết quả mong muốn:**
- mở bằng biểu tượng như một ứng dụng, chạy cả khi offline;
- màn hình đầu tiên là **Hôm nay**: đang học gì, việc tiếp theo, cần ôn gì, ghi nhanh;
- ghi chú tự do bằng Markdown, có mẫu, tự lưu, chèn ảnh, liên kết qua lại giữa các bài;
- tìm mọi thứ bằng Ctrl+K;
- có nhật ký và giờ học, ôn tập ngắt quãng, thư viện tài liệu;
- dữ liệu nằm trong IndexedDB, có thùng rác và tự sao lưu;
- dùng tốt trên điện thoại khi đưa lên host HTTPS.

**Giữ nguyên các nguyên tắc cũ:**
- mọi thao tác ghi đi qua `commit()`, có khóa Web Locks;
- không tạo kết quả AI giả, không có nút "Chạy skill";
- nội dung minh họa không được tính vào số liệu;
- Markdown an toàn: không HTML thô, ảnh ngoài không tự tải;
- CSP chặt, chỉ nới `worker-src 'self'` cho service worker, có ghi lý do;
- giao diện tiếng Việt, dùng được ở 390px;
- chỉ báo "Đã lưu" khi ghi thành công thật;
- không tự ghi đè dữ liệu hỏng.

## Thiết kế sản phẩm

### Điều hướng và bố cục
- Máy tính: thanh bên trái gồm
  - **Hôm nay · Ghi chú · Tài liệu · Ôn tập · Lộ trình**;
  - nhóm **AI Lab** (Skills, Workflow);
  - **Thùng rác · Cài đặt & dữ liệu**.
- Điện thoại: tab dưới cùng gồm **Hôm nay · Ghi chú · [+] · Ôn tập · Thêm**. Nút [+] mở ghi nhanh.
- Mỗi mục là một trang riêng (định tuyến bằng hash như hiện nay). Bỏ trang giới thiệu dài, bỏ `HomePage` xếp chồng các mục và bỏ cơ chế cuộn tới từng mục. Tiêu đề "Học AI qua từng dự án thực tế" cùng hai nút "Tiếp tục học" và "Ghi bài học mới" vẫn giữ, đặt gọn ở đầu trang Hôm nay.
- **Bảng lệnh Ctrl/⌘+K:** tìm toàn văn, không cần gõ dấu, trên ghi chú, chủ đề, tài liệu, skill, workflow. Bảng còn có lệnh nhanh: Ghi nhanh, Nhật ký hôm nay, Bắt đầu phiên học, Ôn tập, Chuyển giao diện sáng/tối.
- Phím tắt: N (ghi nhanh), Ctrl+S, `?` (xem danh sách phím tắt).
- Giao diện sáng và tối: theo hệ điều hành, đổi được trong Cài đặt. Màu khối code chuyển sang biến CSS cho cả hai chế độ.

### Trang Hôm nay (màn hình mở đầu, gọn trong khoảng 1 màn hình)
- **Đang học:** chủ đề hiện tại, việc tiếp theo (việc đầu tiên chưa xong trong checklist), nút "Đánh dấu xong", "Bắt đầu học" (đồng hồ đếm giờ), "Ghi bài".
- **Ghi nhanh:** tiêu đề và nội dung, nhấn Enter để lưu thành ghi chú Nháp gắn với chủ đề đang học.
- **Cần ôn hôm nay:** số ghi chú và số thẻ ôn đến hạn.
- **Nhật ký hôm nay:** mở hoặc tạo nhật ký của ngày (chỉ khi bạn bấm).
- **Tuần này:**
  - số phút học, số ghi chú, số việc đã xong;
  - chuỗi ngày học liên tiếp;
  - lịch nhiệt 12 tuần (dùng skill `dataviz`).
- **Gần đây:** 5 ghi chú vừa sửa, ghi chú đã ghim.
- **Nhắc sao lưu:** chỉ hiện khi chưa sao lưu quá 7 ngày và dữ liệu đã thay đổi kể từ đó.

### Ghi chú (phần lõi)
- **Một ghi chú là một tài liệu Markdown tự do**, gồm tiêu đề và thân bài. Các thông tin đi kèm: chủ đề, thẻ, trạng thái (Nháp / Cần ôn lại / Đã hiểu), ghim, yêu thích, nguồn, skill liên quan.
- **Mẫu dựng sẵn:** Bài học (các mục hiện có thành tiêu đề `##`), Tóm tắt tài liệu, Thực hành/Lab, Lỗi và cách sửa, Nhật ký ngày.
- **Trình soạn:**
  - thanh công cụ: đậm, nghiêng, tiêu đề, danh sách, checklist, code, trích dẫn, bảng, link;
  - menu `/` ở đầu dòng để chèn nhanh;
  - xem trước song song trên máy tính, chuyển tab trên điện thoại;
  - đếm số từ.
- **Tự lưu:** lưu sau khoảng 1,5 giây ngừng gõ, qua `commit()` với guard là bản chụp lần lưu trước.
  - Trạng thái hiển thị: "Đang lưu… / Đã lưu lúc hh:mm / Chưa lưu được".
  - Khi xung đột với tab khác: dừng tự lưu, hiện các lựa chọn của `saveFlow` hiện có. Bản nháp tạm trong sessionStorage vẫn giữ.
- **Liên kết giữa các ghi chú:**
  - gõ `[[` để tìm và chèn link `[Tiêu đề](#/notes/<id>)`; đây là link Markdown chuẩn, đi qua bộ lọc URL hiện có, đổi tiêu đề không làm gãy link;
  - mỗi ghi chú có mục **"Được nhắc đến trong"** (backlinks).
- **Ảnh:**
  - dán hoặc kéo ảnh vào trình soạn: ảnh được nén (cạnh dài tối đa 1600px, định dạng WebP), lưu vào IndexedDB, chèn `![](asset:<id>)`;
  - khi hiển thị, ảnh được đổi sang đường dẫn `blob:` (CSP đã cho phép);
  - ảnh ngoài vẫn không tự tải.
- **Danh sách ghi chú:**
  - xem dạng danh sách hoặc thẻ;
  - sắp xếp theo ngày sửa, ngày tạo hoặc tên;
  - lọc theo chủ đề, thẻ, trạng thái, ghim, yêu thích;
  - mục "Nhật ký" lọc riêng.
- **Thùng rác:** xóa thì chuyển vào thùng rác (đặt `deletedAt`). Trong thùng rác có thể khôi phục hoặc xóa vĩnh viễn (có xác nhận). Ứng dụng không tự xóa vĩnh viễn. Áp dụng cho ghi chú, tài liệu, skill, workflow.
- **Xuất:**
  - một ghi chú ra file `.md`;
  - toàn bộ ghi chú ra file `.zip` gồm các file `.md` và ảnh (dùng thư viện `fflate`, không dùng eval);
  - in hoặc lưu PDF qua trình duyệt, có CSS riêng cho bản in.

### Học hằng ngày
- **Lộ trình:**
  - danh sách gọn, mỗi chủ đề 1 dòng gồm tên, trạng thái, thanh tiến độ x/N theo số việc, ↑/↓;
  - **trang chủ đề** gồm: mục tiêu, **checklist việc cần làm** (thêm, sửa, xóa, xong, sắp xếp), tài liệu, ghi chú, skill, workflow, tổng thời gian học;
  - khi mọi việc đã xong, ứng dụng **gợi ý** đánh dấu hoàn thành chứ không tự đổi trạng thái;
  - 12 chủ đề gợi ý có sẵn 2–3 việc khởi đầu, tất cả chưa xong.
- **Phiên học (đếm giờ):**
  - "Bắt đầu học" tạo một phiên đang chạy, được lưu qua `commit()` nên tải lại trang không mất và các tab khác cũng thấy;
  - "Dừng" ghi số phút;
  - thêm, sửa, xóa phiên bằng tay (ví dụ khi học ngoài máy);
  - mọi số liệu thời gian đều từ phiên bạn tự ghi, không có số ước đoán.
- **Nhật ký học:** mỗi ngày nhiều nhất một ghi chú loại nhật ký, tạo theo mẫu "Hôm nay học gì / Vướng gì / Ngày mai".
- **Ôn tập (`#/review`):**
  - ôn theo **ghi chú**: lặp ngắt quãng 1, 3, 7, 14, 30 ngày;
    - chuyển sang "Cần ôn lại" thì đến hạn ngay hôm đó;
    - "Nhớ rồi": lên một bậc;
    - "Chưa nhớ": về bậc 1;
    - "Bỏ khỏi ôn tập";
  - ôn theo **thẻ**: mỗi dòng `Câu hỏi :: Trả lời` trong ghi chú thành một thẻ hỏi–đáp, có lịch riêng. Mã của thẻ là hash của nội dung câu hỏi, nên sửa câu hỏi thì thẻ thành thẻ mới;
  - danh sách **câu hỏi còn mở**: tổng hợp từ mục "Điều còn thắc mắc" và các checklist chưa tick có dấu `?`;
  - kết quả ôn chỉ được ghi khi bạn bấm.
- **Thống kê** (trang Hôm nay và trang chủ đề): phút học theo tuần, ngày có học, chuỗi ngày, số ghi chú, việc đã xong, kèm số liệu cũ (chủ đề hoàn thành x/N, skill đã kiểm chứng, workflow thành công). Chỉ tính dữ liệu thật.

### Thư viện tài liệu (nội dung)
- Mỗi tài liệu gồm: tiêu đề, URL (chỉ http/https), loại (bài viết, video, khóa học, sách, tài liệu kỹ thuật), trạng thái (Sẽ đọc / Đang đọc / Xong), chủ đề, đánh giá, ghi chú ngắn, các đoạn trích.
- Nút "Tạo ghi chú từ tài liệu" mở mẫu "Tóm tắt tài liệu", điền sẵn nguồn và chủ đề.
- **Không tự tải tiêu đề hay ảnh từ URL**, vì làm vậy là gửi request ra ngoài; bạn tự nhập. Chỉ khi có backend (mốc M6) mới cân nhắc lấy thông tin này phía server.
- Màn hình "Ghi từ tài liệu" (`#/capture`) được gộp vào luồng này.

### AI Lab (giữ nguyên chức năng)
Skills (lần thử, kiểm chứng theo bản nội dung) và Workflow (sơ đồ, lần chạy) được giữ nguyên logic. Chỉ đổi giao diện cho hợp bố cục mới, và thêm thùng rác.

## Kiến trúc dữ liệu

### Chuyển lưu trữ chính sang IndexedDB
- Cơ sở dữ liệu `duydev-ai-lab`, nâng phiên bản. Các store:
  - `meta`: revision, `savedAt`, `lastBackupAt`, cài đặt;
  - `records`: mỗi thực thể một bản ghi, khóa `[collection, id]`;
  - `assets`: ảnh dạng Blob.
- `commit()` vẫn giữ khóa Web Locks `duydev-ai-lab:write`. Trong khóa:
  1. đọc revision;
  2. nếu bộ nhớ đệm của tab đúng revision đó thì dùng lại, không thì đọc lại toàn bộ;
  3. kiểm tra guard;
  4. chạy reducer (giữ nguyên reducer thuần trên `AppData`);
  5. so khác biệt từng thực thể bằng `stableStringify`;
  6. ghi các bản ghi đổi hoặc xóa cùng `revision + 1` trong **một transaction** (`durability: 'strict'`);
  7. đọc lại để xác nhận;
  8. báo các tab khác qua `BroadcastChannel`.

  IndexedDB nhất quán giữa các tab, nên cơ chế chờ localStorage bắt kịp mốc revision không còn cần. Khóa vẫn được giữ để ghi tuần tự và để bộ nhớ đệm của từng tab đúng.
- Thiếu IndexedDB hoặc Web Locks: chế độ chỉ đọc, như hiện nay.
- **Chuyển từ localStorage:** khi IndexedDB còn trống mà localStorage có dữ liệu v1 hoặc v2, ứng dụng đọc, chuyển sang v3, ghi vào IndexedDB, và **giữ nguyên bản trong localStorage** làm bản gốc (có nút tải về). Dữ liệu hỏng thì không chuyển, không ghi đè.
- Gọi `navigator.storage.persist()`, hiện dung lượng đã dùng và hạn mức (`navigator.storage.estimate()`).

### Mô hình v3
| Thực thể | Thay đổi |
|---|---|
| `Note` | `body` (Markdown) thay cho 6 trường nội dung. Thêm `kind: 'note' \| 'journal'`, `journalDate`, `favorite`, `review: {step, dueOn, lastReviewedOn} \| null`, `deletedAt` |
| `Topic` | Thêm `goal`, `tasks: {id, title, done, doneAt?}[]` (giữ `nextAction` để tương thích) |
| `Resource` (mới) | `title, url, kind, status, topicId, rating, notes, highlights[], deletedAt, …` |
| `StudySession` (mới) | `topicId, startedAt, endedAt \| null, minutes, note` |
| `CardState` (mới) | `cardId (hash), noteId, step, dueOn, lastReviewedOn` |
| `Skill`, `Workflow` | Thêm `deletedAt` |
| `meta` | Thêm `lastBackupAt` |

- Chuyển đổi v2 → v3 không mất dữ liệu:
  - 6 trường nội dung cũ ghép thành `body` với tiêu đề `##` cho từng mục, bỏ mục trống. Cách ghép giống `composeCaptureContent`;
  - bài đang ở trạng thái "Cần ôn lại" được đặt đến hạn hôm nay;
  - có unit test so sánh nội dung trước và sau.
- File sao lưu `schemaVersion: 3` kèm ảnh dạng base64, `kind: "website-backup"`. Nhập được v1, v2 và v3. Hợp nhất theo id và `updatedAt` như cũ, có xử lý `deletedAt`.
- **Tự sao lưu vào file** (Chrome/Edge máy tính, bật nếu trình duyệt hỗ trợ):
  - bạn chọn một file, ví dụ nằm trong thư mục OneDrive hoặc Google Drive để có bản ở nơi khác;
  - sau mỗi lần ghi thành công, ứng dụng ghi đè file đó (có giãn cách);
  - mất quyền truy cập thì hiện nhắc, không im lặng bỏ qua.

### PWA và phát hành
- `manifest.webmanifest`, bộ icon, và service worker tự viết: một plugin Vite sinh danh sách file của bản build; file có hash dùng bộ nhớ đệm trước, `index.html` lấy từ mạng trước; khi có bản mới thì hiện "Có bản mới, tải lại".
- CSP: đổi `worker-src 'none'` thành `'self'` và ghi lý do vào CLAUDE.md.
- Cài từ `http://localhost:4173` một lần, sau đó mở bằng biểu tượng, chạy offline, không cần terminal.
- Chuẩn bị workflow GitHub Pages và README để dùng trên điện thoại qua HTTPS. **Bước đưa lên mạng chỉ làm khi bạn đồng ý và có tài khoản.**

## Các mốc triển khai

Mỗi mốc dùng được ngay sau khi xong. Mỗi chức năng theo vòng 7 bước của skill `ai-lab-implementation` và được ghi nhật ký vào `docs/skill-usage.md` ngay khi xong.

| Mốc | Nội dung | Skill | Kiểm tra trước khi sang mốc sau |
|---|---|---|---|
| **M0** | Ghi kế hoạch vào `docs/redesign-plan.md`; cập nhật Phạm vi, Kiến trúc và Quy tắc dữ liệu trong CLAUDE.md; thêm dev dependency `fake-indexeddb` | — | `npm run typecheck` |
| **M1 Nền tảng** | Kho IndexedDB và `commit()` mới; chuyển từ localStorage; mô hình v3 và chuyển đổi; thùng rác; bố cục ứng dụng (thanh bên trái, tab dưới, định tuyến theo trang); giao diện sáng/tối; trang Hôm nay bản đầu | `frontend-design` (đọc file), `ai-lab-implementation` | Unit: commit trên IndexedDB (nhiều tab giả lập, lỗi ghi, hết hạn mức, hỏng), chuyển đổi v1/v2→v3 giữ đủ nội dung, thùng rác. E2E: các ca nhiều tab, lỗi lưu, Ctrl+S, chỉ đọc chuyển sang chạy trên kho mới; dữ liệu localStorage cũ được chuyển, bản gốc được giữ |
| **M2 Ghi chú** | Trình soạn Markdown (thanh công cụ, menu `/`, xem trước); mẫu; tự lưu; `[[` và backlinks; ghi nhanh; bảng lệnh Ctrl+K và tìm toàn cục; danh sách và bộ lọc; xuất `.md`, `.zip`, in | `frontend-design`, `ai-lab-implementation` | E2E: ghi nhanh ≤ 3 thao tác; tự lưu và báo xung đột; link và backlink; tìm kiếm không dấu; xuất file; bản in |
| **M3 Học hằng ngày** | Lộ trình gọn, trang chủ đề và checklist; phiên học; nhật ký; ôn tập (ghi chú và thẻ); thống kê và lịch nhiệt | `dataviz`, `ai-lab-implementation` | Unit: lịch ôn, tách thẻ `::`, chuỗi ngày, cộng phút. E2E dùng `page.clock`: đến hạn và đẩy lịch; phiên học còn sau khi tải lại |
| **M4 Nội dung và an toàn dữ liệu** | Thư viện tài liệu; ảnh trong ghi chú; sao lưu v3 có ảnh; tự sao lưu vào file; persist và dung lượng; nhắc sao lưu | `ai-lab-implementation` | E2E: dán ảnh rồi hiển thị bằng blob, không có request ngoài; xuất rồi nhập lại có ảnh. Tự sao lưu vào file: **kiểm tra tay** (bộ chọn file của hệ điều hành không tự động hóa được) |
| **M5 PWA và phát hành** | Manifest, service worker, offline, thông báo bản mới, CSP; chỉnh giao diện điện thoại; chuẩn bị GitHub Pages | `ai-lab-implementation` | E2E: service worker đăng ký được, `setOffline(true)` rồi tải lại vẫn mở được app; không vi phạm CSP. Kiểm tra tay: cài từ localhost, tắt server, mở từ biểu tượng |
| **M6 Đồng bộ và AI (chờ bạn)** | Backend nhỏ (ví dụ Cloudflare Workers + D1 hoặc Supabase): đăng nhập, đồng bộ theo revision, proxy AI giữ API key ("tóm tắt tài liệu thành bản nháp" để bạn duyệt, "tạo thẻ ôn", "gợi ý việc tiếp theo") | `claude-api` (nạp khi bắt đầu) | **Chỉ bắt đầu khi bạn quyết định nơi host, cung cấp API key và hạn mức chi phí** |
| **Nghiệm thu** | Sau mỗi mốc M1–M5: toàn bộ lệnh kiểm tra, `code-review`, ảnh chụp desktop và mobile được xem lại | `ai-lab-verification`, `code-review` | typecheck, lint, test, build, validate:skills, toàn bộ E2E; CHƯA CHẠY ghi kèm lý do |

### Tệp chính
- **Lưu trữ:**
  - viết lại `src/storage/commit.ts` trên IndexedDB;
  - mới: `src/storage/idbStore.ts`, `src/storage/assets.ts`, `src/storage/autoBackup.ts`;
  - sửa: `migrations.ts` (v2→v3, chuyển từ localStorage), `schema.ts` (v3), `backup.ts` (ảnh, `deletedAt`);
  - `revisionFence.ts` được thay bằng revision trong IndexedDB.
- **Logic thuần:**
  - sửa: `src/domain/types.ts`, `src/state/reducer.ts`, `src/state/actions.ts`;
  - mới: `src/domain/review.ts`, `cards.ts`, `links.ts`, `tasks.ts`, `sessions.ts`, `templates.ts`, `streak.ts`.
- **Giao diện:**
  - `src/App.tsx`, `src/router/hashRouter.ts`, `src/components/layout/*` (thanh bên trái, tab dưới, bảng lệnh);
  - trang mới: `today`, `editor`, `review`, `resources`, `trash`, `settings`, `roadmap/TopicPage`;
  - `src/index.css` (biến màu cho sáng/tối).
- **PWA:** `vite.config.ts` (plugin sinh service worker, CSP), `public/manifest.webmanifest`, icon, `src/pwa/register.ts`.
- **Dùng lại:**
  - reducer và quy tắc kiểm chứng skill (`src/domain/skillRules.ts`);
  - `stableStringify`, `contentHash` (`src/domain/hash.ts`);
  - `normalizeVi`, `matchesTokens` (`src/domain/search.ts`);
  - `currentTopic`, `progressRatio` (`src/domain/stats.ts`);
  - `SUGGESTED_TOPICS`;
  - `MarkdownView` và `safeUrl`;
  - `useEntityEditor` và `saveFlow`;
  - các helper trong `e2e/helpers.ts`.

## Kiểm tra (định nghĩa xong)
- **Unit (Vitest, `fake-indexeddb`):**
  - mọi quy tắc mới;
  - chuyển đổi v1/v2→v3 giữ đủ nội dung;
  - commit trên IndexedDB: ghi tuần tự giữa các tab, xung đột, lỗi ghi, hết hạn mức, dữ liệu hỏng không bị ghi đè;
  - toàn bộ test cũ được chuyển sang kho mới và vẫn đạt.
- **E2E trên Chrome, desktop 1280×800 và mobile 390×844**, cho mọi luồng chính mới. Các ca cũ (nhiều tab, lỗi lưu, Ctrl+S, chỉ đọc, an toàn nội dung, CSP, không có request ra ngoài, khối code) vẫn phải đạt.
- **Đo được:**
  - trang Hôm nay: khối "Đang học", "Ghi nhanh" và "Cần ôn" nằm trong màn hình đầu ở cả desktop và mobile (đo bằng `boundingBox`);
  - ghi nhanh ≤ 3 thao tác;
  - so độ dài trang mở đầu với trước (7,9 và 12,8 màn hình).
- **Ảnh chụp** mới trong `docs/evidence/screenshots/`, ở cả giao diện sáng và tối, được xem lại bằng Read.
- **Kiểm tra tay**, ghi rõ là kiểm tra tay: cài PWA và mở offline; tự sao lưu vào file.
- Mục nào không chạy được thì ghi **CHƯA CHẠY** kèm lý do.

## Cần bạn quyết định (không chặn M0–M5)
1. **Đưa lên host HTTPS** (để dùng trên điện thoại): GitHub Pages hay Cloudflare Pages, bằng tài khoản của bạn. Tôi chuẩn bị sẵn và chỉ đưa lên khi bạn đồng ý.
2. **M6 (đồng bộ giữa các máy và AI):** chọn nơi host backend, cung cấp API key và hạn mức chi phí.
