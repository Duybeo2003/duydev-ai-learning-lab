# Duy Dev — AI Learning Lab

Phần mềm ghi chú học tập dùng hằng ngày, để học AI, AI Automation và Claude Skills. Mở ra là trang **Hôm nay**: đang học gì, việc tiếp theo, cần ôn gì, và ô ghi nhanh.

Ứng dụng chạy hoàn toàn trong trình duyệt, lưu dữ liệu bằng IndexedDB, **cài được thành ứng dụng (PWA) và mở được khi offline**. Không có backend, **chưa kết nối AI**, không chạy skill hay workflow. Bản nâng cấp làm theo `docs/redesign-plan.md`, chia thành các mốc M0–M6: M0–M5 đã xong; M6 đã có đồng bộ giữa các máy (máy chủ riêng trên Cloudflare, miễn phí), còn AI phía server chưa bật. README mô tả những gì đã chạy được.

## Chạy thử

Yêu cầu: Node.js 20 trở lên (đã kiểm với Node 24.22.3), cùng một trình duyệt hiện đại. Kiểm thử tự động mới chạy trên Chrome.

```bash
npm install
npm run dev          # mở http://localhost:5173
```

Bản production:

```bash
npm run build        # kiểm tra kiểu + build vào dist/ (có Content-Security-Policy)
npm run preview      # mở http://localhost:4173
```

`dist/` là site tĩnh và dùng định tuyến bằng hash (`#/...`), nên đặt lên static host nào cũng chạy, không cần cấu hình server.

Một số lưu ý:
- **Phải mở bằng `localhost` hoặc HTTPS.** Ứng dụng cần Web Locks và IndexedDB để ghi an toàn khi mở nhiều tab. Nếu mở qua `http://192.168.x.x` (ví dụ từ điện thoại trong mạng LAN), trình duyệt không cung cấp Web Locks, nên ứng dụng chuyển sang **chế độ chỉ đọc**.
- **Dữ liệu chỉ nằm trong trình duyệt đang dùng** (theo địa chỉ mở, ví dụ `localhost:4173` và `localhost:5173` là hai kho riêng). Chưa đồng bộ giữa các thiết bị. Xóa dữ liệu duyệt web sẽ mất dữ liệu, nên hãy dùng nút **Xuất bản sao lưu** định kỳ. Trang Dữ liệu và cài đặt hiện thời điểm sao lưu lần cuối.
- **Dữ liệu từ bản cũ (localStorage):** lần đầu mở bản mới, dữ liệu được tự chuyển sang IndexedDB. Bản gốc vẫn giữ nguyên trong localStorage và tải về được ở trang Dữ liệu và cài đặt.
- **Báo "Không đọc được IndexedDB":** thường do còn một tab của phiên bản cũ đang mở. Đóng các tab cũ rồi tải lại trang; ứng dụng không ghi gì trong lúc này.

## Cài thành ứng dụng và dùng offline (PWA)

1. Chạy bản production một lần: `npm run build && npm run preview`, mở `http://localhost:4173` bằng Chrome hoặc Edge.
2. Bấm biểu tượng "Cài đặt" trên thanh địa chỉ (hoặc menu ⋮ → "Cài đặt AI Learning Lab"). Ứng dụng mở trong cửa sổ riêng, có biểu tượng trên máy.
3. Sau lần mở đầu, service worker đã lưu sẵn mọi file của bản build, nên **tắt server vẫn mở được từ biểu tượng**, kể cả khi mất mạng. Dữ liệu vẫn nằm trong IndexedDB của địa chỉ `localhost:4173`.
4. Khi có bản build mới, ứng dụng hiện "Có bản mới của ứng dụng" và chỉ đổi sang bản mới khi bạn bấm **Tải lại** (để không mất nội dung đang soạn).

Ghi chú:
- Service worker do dự án tự viết (`tools/swTemplate.ts`, sinh `dist/sw.js` khi build), chỉ xử lý request cùng nguồn; mở trang thì lấy mạng trước, mất mạng thì dùng bản đã lưu.
- CSP chỉ nới đúng một chỉ thị: `worker-src 'self'` (lý do ở `CLAUDE.md` quy tắc 10).
- Icon tạo từ biểu tượng của ứng dụng bằng `node scripts/make-icons.mjs` (vẽ bằng Chrome, không tải gì từ mạng).

### Dùng trên điện thoại: GitHub Pages

Bản đang chạy: **https://duybeo2003.github.io/duydev-ai-learning-lab/** (repo công khai `Duybeo2003/duydev-ai-learning-lab`). Mỗi lần muốn cập nhật website: đẩy mã lên `main` rồi chạy lại workflow (bước 3 bên dưới).

Điện thoại cần HTTPS (mở qua `http://192.168.x.x` sẽ là chế độ chỉ đọc). Workflow `.github/workflows/deploy-pages.yml` đã có sẵn và **chỉ chạy khi bạn bấm**, không tự chạy khi push:

1. Có repository trên GitHub chứa mã này. Với tài khoản miễn phí, GitHub Pages chỉ chạy khi repo **công khai** (repo riêng tư cần gói trả phí).
2. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. Tab Actions → "Đưa lên GitHub Pages" → **Run workflow**. Workflow chạy typecheck, lint, unit test, build rồi đưa `dist/` lên `https://<tài-khoản>.github.io/<repo>/`.
4. Mở địa chỉ đó trên điện thoại → "Thêm vào màn hình chính" / "Cài đặt ứng dụng".

Lưu ý: dữ liệu trên điện thoại là kho riêng (theo địa chỉ). Chuyển dữ liệu giữa máy tính và điện thoại bằng "Xuất bản sao lưu" rồi "Nhập" (chưa có đồng bộ tự động; đó là mốc M6). Site trên GitHub Pages là công khai, nhưng dữ liệu học không nằm trên đó: dữ liệu chỉ ở trong trình duyệt của bạn.

## Đồng bộ giữa các máy (M6)

Đồng bộ ghi chú, lộ trình, tài liệu, phiên học, ôn tập và ảnh giữa máy tính và điện thoại, qua **máy chủ riêng của bạn** trên Cloudflare (Workers + D1, **gói miễn phí**). Mã máy chủ nằm trong `server/`. Ứng dụng chỉ gửi dữ liệu tới máy chủ này sau khi bạn tự kết nối từng máy.

**Dựng máy chủ (một lần, trên máy tính):**

1. Tạo tài khoản Cloudflare miễn phí (không cần thẻ), rồi trong thư mục dự án: `cd server` và `npx wrangler login` (mở trình duyệt để đăng nhập).
2. `npx wrangler d1 create duydev-ai-lab-sync` → chép `database_id` vào `server/wrangler.jsonc` (thay `CHUA_TAO`).
3. `npx wrangler d1 migrations apply duydev-ai-lab-sync --remote` (tạo bảng).
4. Tạo **mã đồng bộ** dài (ít nhất 24 ký tự, ví dụ `node -e "console.log(crypto.randomBytes(32).toString('base64url'))"`), cất vào trình quản lý mật khẩu, rồi `npx wrangler secret put SYNC_TOKEN` và dán mã khi được hỏi. Mã không nằm trong mã nguồn hay trong Git.
5. `npx wrangler deploy` → ghi lại địa chỉ dạng `https://duydev-ai-lab-sync.<tên-bạn>.workers.dev`.
6. Cho bản trên GitHub Pages gọi được máy chủ: repo → Settings → Secrets and variables → Actions → **Variables** → `VITE_SYNC_URL` = địa chỉ ở bước 5; rồi chạy lại workflow "Đưa lên GitHub Pages". (CSP của trang chỉ mở đúng địa chỉ này.)

**Dùng:** trang Dữ liệu và cài đặt → "Đồng bộ giữa các máy" → nhập địa chỉ và mã → "Kết nối máy này".
- Máy đầu tiên đẩy toàn bộ dữ liệu lên. Máy sau (máy chủ đã có dữ liệu) chọn **"Dùng dữ liệu trên máy chủ"** (nên chọn cho máy mới: thay dữ liệu học của máy đó bằng dữ liệu máy chủ, tránh trùng 12 chủ đề gợi ý; nội dung minh họa giữ nguyên) hoặc **"Gộp"**.
- Mặc định **tự đồng bộ** vài giây sau mỗi lần lưu, khi mở app, khi có mạng trở lại và 5 phút một lần khi trang đang mở; tắt được, khi đó chỉ đồng bộ khi bấm "Đồng bộ ngay".
- Nếu máy này thiếu nhiều mục so với lần đồng bộ trước (vd. sau "Xóa toàn bộ dữ liệu"), ứng dụng **hỏi** trước khi xóa chúng trên mọi máy, hoặc cho lấy lại từ máy chủ.
- "Ngắt kết nối máy này" xóa mã khỏi máy đó; dữ liệu hai bên giữ nguyên. Mất máy: đổi mã bằng `npx wrangler secret put SYNC_TOKEN`.

**Quy tắc và giới hạn:**
- Bản sửa mới hơn thắng (theo thời điểm sửa), giống hợp nhất sao lưu, nên **đồng hồ các máy cần đúng giờ**. Hai máy sửa cùng một ghi chú khi chưa đồng bộ: giữ bản sửa sau.
- Không đồng bộ nội dung minh họa, mốc sao lưu và thiết lập riêng của máy (giao diện, tự lưu, file tự sao lưu).
- Gói miễn phí giới hạn CPU mỗi lần gọi, nên ứng dụng gửi theo lô nhỏ; một ghi chú lớn hơn khoảng 1,4 MB không đồng bộ được (ứng dụng báo rõ). Gói miễn phí đủ cho dùng cá nhân (100.000 lần gọi mỗi ngày, cơ sở dữ liệu tới 500 MB).

**AI phía server: chưa bật.** Claude API tính tiền theo từng lần gọi (không có gói miễn phí), còn bạn chọn dùng miễn phí, nên ứng dụng vẫn "Chưa kết nối AI" và không gọi API nào. Khi nào muốn bật (model đã chọn: Claude Opus 5.5, ước tính khoảng $0,07 mỗi lần tóm tắt một tài liệu 5.000 từ), cần: API key đặt làm secret của Worker (không bao giờ ở frontend) và hạn mức chi phí mỗi tháng.

## Kiểm tra

| Lệnh | Việc làm |
|---|---|
| `npm run typecheck` | Kiểm tra kiểu TypeScript (ứng dụng, cấu hình, E2E) |
| `npm run lint` | oxlint |
| `npm test` | Unit test Vitest cho logic dữ liệu, kho IndexedDB (dùng `fake-indexeddb`), số liệu, kiểm chứng skill, Markdown an toàn, máy chủ đồng bộ (SQLite của Node thay D1) và đồng bộ hai máy |
| `npm run test:e2e` | Playwright: tự build, chạy preview và kiểm tra trên desktop 1280×800 và mobile 390×844. Mặc định dùng Chrome đã cài; muốn dùng Edge thì đặt `PW_CHANNEL=msedge` |
| `npm run validate:skills` | Kiểm tra frontmatter của 2 skill dự án trong `.claude/skills/` |

Mỗi test E2E tự kiểm tra thêm hai điều: không có vi phạm CSP và không có request nào đi ra ngoài `localhost`.

## Chức năng đã hoạt động

**Bố cục.** Máy tính có thanh điều hướng bên trái (Hôm nay, Ghi chú, Tài liệu, Ôn tập, Lộ trình; AI Lab; Thùng rác, Dữ liệu và cài đặt); điện thoại có tab dưới cùng (Hôm nay, Ghi chú, nút "+" ghi nhanh, Ôn tập, Thêm — Tài liệu và Lộ trình nằm trong "Thêm"). Khi có phiên học đang chạy, đồng hồ hiện trên thanh bên (máy tính) hoặc đầu trang (điện thoại), kèm nút dừng. Giao diện sáng, tối hoặc theo hệ điều hành, đổi trong Dữ liệu và cài đặt.

**Hôm nay.**
- Chủ đề đang học cùng **việc tiếp theo** (việc chưa xong đầu tiên trong checklist của chủ đề), tick xong ngay tại chỗ. Ứng dụng không tự đổi trạng thái chủ đề khi mọi việc đã xong.
- Nút "Bắt đầu học" (đếm giờ) cho chủ đề đang học, link tới checklist của chủ đề.
- Ô ghi nhanh: tiêu đề và vài dòng, Enter để lưu thành ghi chú Nháp.
- **Cần ôn hôm nay:** số thẻ và ghi chú đến hạn, nút "Bắt đầu ôn"; không có gì đến hạn thì báo ngày ôn tiếp theo.
- **Nhật ký hôm nay:** tạo (chỉ khi bạn bấm) theo mẫu "Hôm nay học gì / Vướng ở đâu / Ngày mai", hoặc mở bản đã có.
- Ghi chú gần đây.
- **Nhắc sao lưu:** chỉ hiện khi có dữ liệu thật đã thay đổi và lần sao lưu gần nhất (thủ công hoặc tự động) đã quá 7 ngày; có nút "Xuất sao lưu ngay". Khi tự sao lưu vào file mất quyền ghi, trang báo và có nút cho phép lại.
- **Tuần này:** thời gian học, số ngày có học /7, chuỗi ngày học, ghi chú mới, việc đã xong, lần ôn (7 ngày gần nhất); **lịch nhiệt 12 tuần** (đậm dần theo phút học; rê chuột hoặc dùng phím mũi tên để xem từng ngày; có chú giải và "Xem dạng bảng"); phiên học gần đây.
- Tổng quan: 4 ô số liệu tính từ dữ liệu thật (ghi chú đã ghi; chủ đề hoàn thành dạng x/N với N là tổng số chủ đề đang có; skill đã kiểm chứng; workflow thử nghiệm thành công), và hoạt động gần đây. Nội dung minh họa và mục trong thùng rác không được tính.

**Ghi chú.**
- Mỗi ghi chú là một tài liệu Markdown tự do. Có mẫu dựng sẵn: Bài học, Tóm tắt tài liệu, Thực hành/Lab, Lỗi và cách sửa.
- Trình soạn:
  - thanh công cụ (đậm, nghiêng, đề mục, danh sách, checklist, trích dẫn, code, bảng, link), Ctrl+B/Ctrl+I, Enter tự tiếp danh sách;
  - gõ `/` ở đầu dòng để chèn nhanh (tiêu đề, danh sách, khối code, bảng, thẻ ôn tập, mẫu);
  - gõ `[[` để chèn liên kết tới ghi chú khác; mỗi ghi chú có mục "Được nhắc đến trong" (backlinks);
  - xem trước song song (máy tính) hoặc theo tab (điện thoại), đếm số từ;
  - **ảnh:** dán, kéo thả hoặc bấm "Chèn ảnh". Ảnh được nén ngay trên máy (cạnh dài tối đa 1600px, WebP; GIF giữ nguyên để không mất ảnh động), lưu trong trình duyệt và chèn dạng `![mô tả](asset:<id>)`. Ảnh hiển thị bằng URL `blob:` cục bộ; ảnh từ trang ngoài vẫn không tự tải.
- **Tự lưu** sau 1,5 giây ngừng gõ, có dòng trạng thái ("Đang tự lưu…", "Đã tự lưu lúc …"). Ghi chú mới được tạo ở lần tự lưu đầu. Khi ghi chú vừa đổi ở tab khác, tự lưu tạm dừng và chờ bạn bấm "Lưu ghi chú" để chọn cách xử lý. Tắt được trong Dữ liệu và cài đặt.
- Tìm kiếm không cần gõ dấu ("hoc" vẫn khớp "học"); lọc theo chủ đề, thẻ, trạng thái, loại (ghi chú hoặc nhật ký), ghim, yêu thích; sắp xếp theo ngày học, ngày sửa, ngày tạo hoặc tên; xem dạng danh sách hoặc thẻ (giữ trên URL).
- Ghim, yêu thích, liên kết với skill; tô màu khối code, nút sao chép.
- Xuất một ghi chú ra `.md` (có frontmatter), xuất toàn bộ ghi chú ra `.zip` (chia thư mục theo chủ đề, ảnh nằm trong `assets/` và link trong `.md` trỏ tới đó), in hoặc lưu PDF (bản in chỉ có nội dung).

**Tìm nhanh và phím tắt.** Ctrl/⌘+K hoặc `/` mở ô tìm nhanh trên ghi chú, chủ đề, skill, workflow và các lệnh (không cần gõ dấu), gồm cả "Nhật ký hôm nay", "Bắt đầu / dừng phiên học", "Ôn tập". `N` để ghi nhanh, `?` để xem danh sách phím tắt.
- "Ghi từ tài liệu": thực hành workflow mẫu bằng cách nhập tay, theo 6 bước.

**Lộ trình.** 12 chủ đề khởi đầu, tất cả ở trạng thái "Chưa bắt đầu", mỗi chủ đề có 3 việc khởi đầu chưa xong. Trong đó có 5 chủ đề Claude Skills kèm link tài liệu chính thức. Danh sách gọn, mỗi chủ đề một dòng: trạng thái, thanh tiến độ x/N việc, số ghi chú, thời gian đã học, ↑/↓. Thêm, sửa, xóa, đổi trạng thái, thêm lại chủ đề gợi ý còn thiếu. Khi xóa một chủ đề, ghi chú, skill, workflow, tài liệu và phiên học gắn với nó chuyển về "Chưa phân loại".

**Trang chủ đề** (`#/roadmap/<id>`): mục tiêu, **checklist việc cần làm** (thêm, đổi tên, tick xong, sắp xếp, xóa), thời gian học và các phiên học của chủ đề, ghi chú, skill, workflow, tài liệu tham khảo. Khi mọi việc đã xong, trang chỉ **gợi ý** "Đánh dấu hoàn thành"; ứng dụng không tự đổi trạng thái.

**Phiên học.** "Bắt đầu học" tạo một phiên đang chạy, lưu trong kho nên tải lại trang hay mở tab khác vẫn thấy; "Dừng phiên học" ghi số phút. Mỗi lúc chỉ một phiên chạy; một phiên ghi tối đa 24 giờ; dưới 1 phút thì không tính. Thêm, sửa, xóa phiên bằng tay (ví dụ học ngoài máy), không ghi được phiên ở tương lai. Mọi số liệu thời gian đều từ phiên bạn tự ghi.

**Ôn tập** (`#/review`):
- **Thẻ hỏi–đáp:** mỗi dòng `Câu hỏi :: Trả lời` trong ghi chú là một thẻ (bỏ qua dòng trong khối code, tiêu đề, `::` nằm trong code). Thẻ hiện câu hỏi, bấm "Hiện đáp án", rồi "Nhớ rồi" hoặc "Chưa nhớ".
- **Ghi chú cần ôn:** chuyển ghi chú sang "Cần ôn lại" thì nó vào hàng ôn và đến hạn ngay hôm đó; chuyển sang trạng thái khác thì ra khỏi hàng ôn. "Bỏ khỏi ôn tập" chuyển ghi chú sang "Đã hiểu".
- Lịch ôn ngắt quãng 1, 3, 7, 14, 30 ngày: "Nhớ rồi" lên một bậc, "Chưa nhớ" về bậc 1. Kết quả chỉ được ghi khi bạn bấm.
- **Câu hỏi còn mở:** tổng hợp từ mục "Điều còn thắc mắc" trong ghi chú và các việc chưa tick có dấu "?".

**Tài liệu** (`#/resources`): bài viết, video, khóa học, sách, tài liệu kỹ thuật. Mỗi tài liệu có link (chỉ http/https, để trống nếu là sách giấy), loại, trạng thái (Sẽ đọc / Đang đọc / Xong), chủ đề, đánh giá 1–5, ghi chú ngắn và các đoạn trích. Lọc theo trạng thái, loại, chủ đề, tìm không dấu. "Tạo ghi chú" mở mẫu "Tóm tắt tài liệu" điền sẵn tiêu đề, nguồn, chủ đề và các đoạn trích để bạn tự viết. Ứng dụng **không tự tải tiêu đề hay ảnh từ link**. Xóa thì vào thùng rác.

**Nhật ký học.** Mỗi ngày nhiều nhất một nhật ký; lọc riêng bằng "Loại ghi chú: Nhật ký" trong Ghi chú. Mở nhanh bằng Ctrl+K → "Nhật ký hôm nay".

**Skills của tôi.**
- Thêm, sửa, tìm kiếm, lọc theo trạng thái, nền tảng, chủ đề. Mỗi skill có ví dụ đầu vào cùng kết quả mong đợi.
- Lần thử được ghi theo hai loại: *có dùng skill* hoặc *đối chứng*. Mỗi lần thử gắn với một bản nội dung r1, r2…
- "Đã kiểm chứng" chỉ đặt được khi có lần thử có dùng skill, kết quả Đạt, trên bản nội dung hiện tại. Ứng dụng không tự đặt trạng thái này.
- Khi sửa nội dung hướng dẫn, bản cũ và các lần thử cũ được giữ lại, còn skill được đánh dấu "Cần kiểm chứng lại".

**Workflow.** Bản mô tả gồm trigger, input, output và các bước (xử lý, AI kèm prompt, người kiểm tra, rẽ nhánh), mỗi bước có thể liên kết skill. Có sơ đồ dựng bằng HTML, xử lý lỗi, dữ liệu kiểm thử, các lần chạy do bạn tự ghi, và bài học rút ra.

**Thùng rác.** Xóa ghi chú, skill hoặc workflow thì chúng vào thùng rác, liên kết được giữ nguyên để khôi phục đầy đủ. Xóa vĩnh viễn phải xác nhận, và hộp thoại nêu số liên kết sẽ gỡ; nội dung khác của ghi chú và workflow giữ nguyên. Ứng dụng không bao giờ tự xóa vĩnh viễn.

**Dữ liệu và cài đặt.**
- Xuất bản sao lưu JSON, kèm mọi ảnh mà ghi chú đang dùng (ghi lại thời điểm sao lưu lần cuối).
- **Tự sao lưu vào file** (Chrome/Edge máy tính): chọn một file (ví dụ trong thư mục OneDrive, Google Drive); sau mỗi lần lưu, ứng dụng ghi đè file đó bằng bản sao lưu mới nhất kèm ảnh (giãn cách vài giây). Mất quyền ghi (thường sau khi mở lại trình duyệt) thì ứng dụng báo và có nút cho phép lại, không im lặng bỏ qua. Trình duyệt khác: dùng "Xuất bản sao lưu" định kỳ.
- **Lưu trữ lâu dài:** xem trạng thái và xin trình duyệt không tự xóa dữ liệu khi thiếu dung lượng (`navigator.storage.persist`).
- Dọn ảnh không còn ghi chú nào dùng; "Xóa toàn bộ dữ liệu" xóa cả ảnh.
- Nhập JSON, có kiểm tra định dạng và báo lỗi kèm vị trí (ví dụ `notes[2].title`). Khi nhập, chọn *hợp nhất* hoặc *thay thế*, xem trước rồi xác nhận. Nhập được file định dạng v1, v2, v3. Ảnh trong file được ghi vào kho trước dữ liệu. File lớn hơn 100 MB (nhiều ảnh) phải xác nhận trước khi đọc, tối đa 1 GB.
- Dung lượng đã dùng, xóa nội dung minh họa, xóa toàn bộ dữ liệu, chọn giao diện sáng/tối.

**An toàn khi lưu**, chi tiết ở `CLAUDE.md` mục "Quy tắc dữ liệu":
- Mọi thao tác ghi đều đi qua một khóa chung giữa các tab và ghi trong một giao dịch IndexedDB, chỉ khi dữ liệu chưa bị tab khác đổi.
- Khi hai tab sửa cùng một mục, ứng dụng báo xung đột, không ghi đè ngầm.
- Lưu thất bại thì không báo "Đã lưu" và giữ nguyên nội dung đang soạn. Bản nháp được giữ tạm trong phiên tab (sessionStorage).
- Dữ liệu hỏng hoặc của phiên bản mới hơn không bị ghi đè; bản gốc được giữ trong IndexedDB và tải về được.

**An toàn nội dung:**
- Không hiển thị HTML thô.
- Link chỉ hoạt động với `http`, `https`, `mailto` và `#`.
- Ảnh từ trang ngoài không được tự tải.
- Bản build có CSP chặt. Font được tự host, không gọi CDN.

## Định dạng dữ liệu và sao lưu

- **Dữ liệu chính:** IndexedDB, cơ sở dữ liệu `duydev-ai-lab`, `schemaVersion: 3`. Mỗi loại dữ liệu (chủ đề, ghi chú, skill, workflow, tài liệu, phiên học, thẻ ôn, hoạt động) là một object store; store `meta` giữ revision, thứ tự, mốc sao lưu và số lần ôn theo ngày (`reviewsByDay`, 400 ngày gần nhất, dùng cho thống kê và lịch nhiệt). Mô hình dữ liệu nằm ở `src/domain/types.ts`.
- **Bản gốc:** dữ liệu localStorage thời trước giữ nguyên ở khóa `duydev-ai-lab:data`; bản gốc của dữ liệu hỏng nằm trong store `backups`.
- **Ảnh:** store `assets` của cùng cơ sở dữ liệu (Blob đã nén), ghi dưới cùng khóa ghi với dữ liệu. Trong file sao lưu, ảnh nằm ở trường `assets` (id → data URL base64).
- **File xuất:** `duydev-ai-lab-backup-YYYY-MM-DD.json`, có `kind: "website-backup"` và `schemaVersion: 3`. Đây là bản sao lưu website, **không phải gói skill** để cài vào Claude.
- **Quy tắc khi hợp nhất:**
  - ghép theo `id`; mục có ở cả hai bên thì giữ bản có `updatedAt` mới hơn, nếu bằng nhau thì giữ bản hiện tại;
  - mục chỉ có trong file thì được thêm; chủ đề mới nối vào cuối lộ trình;
  - liên kết trỏ tới mục không tồn tại bị gỡ;
  - phiên học "đang chạy" trong file bị bỏ (khi nhập cả hợp nhất lẫn thay thế), để không ghi số phút không có thật;
  - số lần ôn theo ngày: hợp nhất lấy số lớn hơn của mỗi ngày, thay thế lấy theo file;
  - hợp nhất không xóa mục nào.

## Chưa kết nối dịch vụ thật

- **AI:** các bước AI hiện "Chưa kết nối AI". `src/ai/aiClient.ts` đã có sẵn interface, nhưng `getLearningAi()` luôn trả `null` nên không có request mạng nào.
- **Thực thi:** ứng dụng không chạy skill hay workflow. Lần thử và lần chạy chỉ là bản ghi bạn nhập sau khi chạy ở công cụ thật.
- **Đồng bộ và backend:** chưa có. Dữ liệu chỉ nằm trong một trình duyệt.
- **Xuất gói skill** (SKILL.md hoặc ZIP): chưa làm. Các nguồn chính thức đang khác nhau ở chi tiết định dạng: giới hạn `description` là 1.024 ký tự trong tài liệu nền tảng, nhưng 200 ký tự trong Help Center của claude.ai; tập khóa frontmatter cũng khác nhau giữa các nơi. Vì vậy chức năng này cần làm riêng, sau khi đã chọn nơi cài skill.

### API dự kiến khi thêm AI (ở server, không ở frontend)

API key đặt trong biến môi trường của **server**, không bao giờ nằm trong mã frontend hay localStorage. Frontend chỉ gửi nội dung khi người dùng bấm nút. Kết quả AI luôn hiện dưới dạng "đề xuất" để người dùng kiểm tra trước khi lưu.

| Endpoint | Body | Trả về |
|---|---|---|
| `GET /api/ai/status` | — | `{ connected: boolean, model?: string }` |
| `POST /api/ai/summarize` | `{ text }` | `{ summary }` |
| `POST /api/ai/study-aids` | `{ text, summary }` | `{ terms: [{ term, definition }], questions: [string] }` |

Gợi ý triển khai server:
- dùng SDK chính thức `@anthropic-ai/sdk`;
- dùng structured outputs (`output_config.format`) cho `study-aids`, để JSON luôn đúng schema;
- dùng streaming khi tài liệu dài.

## Cấu trúc mã nguồn

```
src/domain/      kiểu dữ liệu, quy tắc nghiệp vụ (hàm thuần, có unit test)
src/storage/     kho IndexedDB, commit (khóa + giao dịch), schema (zod), chuyển đổi v1→v2→v3, sao lưu/hợp nhất, bản nháp, tùy chọn giao diện
src/state/       reducer (thuần), actions, AppDataProvider
src/features/    mỗi mục một trang: today, notes, resources, review, roadmap (+ trang chủ đề), skills, workflows, trash, data, capture; sessions (phiên học)
src/components/  thành phần dùng chung (ui, layout, markdown, workflow diagram, skill picker)
e2e/             Playwright: nghiệm thu theo docs/mvp-plan.md mục 14 và docs/redesign-plan.md
.claude/skills/  2 skill riêng của dự án: ai-lab-implementation, ai-lab-verification (không phải skill mặc định của Anthropic)
docs/            kế hoạch đã duyệt, nhật ký dùng skill, ảnh chụp bằng chứng
```

## Nguồn tài liệu cho các chủ đề Claude Skills

Đọc ngày 2026-11-25:
- Agent Skills overview: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview
- Skill authoring best practices: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- Skills trong Claude Code: https://code.claude.com/docs/en/skills
- Đặc tả mở Agent Skills: https://agentskills.io/specification
- Skills explained: https://claude.com/blog/skills-explained
- Building effective agents: https://www.anthropic.com/engineering/building-effective-agents
- MCP: https://modelcontextprotocol.io/docs/getting-started/intro

## Bước tiếp theo

Các mốc đã duyệt trong `docs/redesign-plan.md`:

1. ~~M2 Ghi chú~~: đã xong (xem phần "Chức năng đã hoạt động").
2. ~~M3 Học hằng ngày~~: đã xong (trang chủ đề, phiên học, nhật ký, ôn tập, thống kê tuần và lịch nhiệt).
3. ~~M4 Nội dung và an toàn dữ liệu~~: đã xong (thư viện tài liệu, ảnh trong ghi chú, sao lưu kèm ảnh, tự sao lưu vào file, lưu trữ lâu dài, nhắc sao lưu).
4. ~~M5 PWA~~: đã xong (cài thành ứng dụng, chạy offline, thông báo bản mới). Đã đưa lên GitHub Pages: https://duybeo2003.github.io/duydev-ai-learning-lab/
5. M6: ~~đồng bộ giữa các máy~~ đã xong (Cloudflare Workers + D1, gói miễn phí; xem mục "Đồng bộ giữa các máy"). AI phía server chờ bạn đồng ý trả phí API.

Ngoài kế hoạch: xuất `SKILL.md` hoặc gói ZIP theo định dạng của nơi cài skill; nhập workflow từ file JSON của n8n.
