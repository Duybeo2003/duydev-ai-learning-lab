# Nhật ký sử dụng Skills: Duy Dev — AI Learning Lab

Ba trạng thái được tách riêng, không dùng thay cho nhau:
- **Có sẵn:** gọi được trong phiên.
- **Đã nạp/đọc:** đã nạp bằng Skill tool, hoặc đã đọc file SKILL.md bằng công cụ Read.
- **Đã áp dụng:** đã dùng cho một việc cụ thể và có kết quả kiểm chứng được.

Nhật ký chỉ là bản tóm tắt. Bằng chứng nằm trong mã nguồn, đầu ra lệnh và ảnh chụp ở `docs/evidence/`.

## Kiểm kê (cập nhật lần cuối: 2026-11-25, 20:00 giờ máy)

Đối chiếu bằng lịch sử thao tác (transcript phiên làm việc): mọi lần gọi Skill tool và mọi lần đọc file SKILL.md đều được liệt kê, kèm giờ máy (UTC+7).

| Skill | Nguồn / đường dẫn | Có sẵn | Đã nạp/đọc (cách, lúc nào) | Đã áp dụng vào việc gì | Bằng chứng |
|---|---|---|---|---|---|
| `claude-api` | Đi kèm Claude Code | Có | Nạp bằng Skill tool lúc lập kế hoạch (15:01); đọc bảng `shared/live-sources.md` bằng Grep | P0: lấy URL tài liệu chính thức về Agent Skills cho mục 9 kế hoạch và `resources` của 5 chủ đề Claude Skills | `docs/mvp-plan.md` mục 9; `src/domain/seed.ts` (link tài liệu) |
| `skill-creator` | Đồng bộ từ claude.ai (`~/.claude/skills/synced/…/skill-creator`) | Có | Nạp bằng Skill tool (16:00); đọc `references/schemas.md` và `scripts/quick_validate.py` | F0: viết 2 skill dự án + 1 test case `evals/` mỗi skill. Vòng đánh giá và `quick_validate.py`: **CHƯA CHẠY** (xem F0) | `.claude/skills/*/SKILL.md`, `evals/`; `npm run validate:skills` |
| `frontend-design` | Plugin `claude-plugins-official` v1.1.1, **chưa cài** | **Thiếu** (chưa cài, Skill tool không gọi được) | **Đọc file** SKILL.md đầy đủ bằng Read (16:24). Không phải "đã nạp" | F2–F3, F7: token màu và chữ, lộ trình là điểm nhấn chính, tránh các dấu hiệu "giao diện mẫu" (chuỗi meta nối bằng dấu chấm giữa, mũi tên trên nút, tiêu đề phụ viết hoa toàn bộ) | `src/index.css` (token), ảnh `docs/evidence/screenshots/home-*.png`, `section-roadmap-*.png` |
| `dataviz` | Đi kèm Claude Code | Có | Nạp bằng Skill tool (16:29); đọc `references/marks-and-anatomy.md` | F3: dãy 4 ô số liệu ở Tổng quan (nhãn viết hoa chữ đầu, số không đổi độ rộng, thanh tiến độ cùng sắc độ teal, chữ dùng màu ink) | `src/features/overview/OverviewSection.tsx`; ảnh `section-overview-*.png` |
| `ai-lab-implementation` | `.claude/skills/ai-lab-implementation/` (skill riêng của dự án) | Có trong dự án | Lần 1 (16:07): Skill tool báo `Unknown skill` → F1–F10 làm theo nội dung file do phiên này viết. Lần 2 (19:42): **nạp được** bằng Skill tool | F11: README, cập nhật CLAUDE.md, sửa 9 lỗi code-review (mỗi lỗi có unit test) | Nhật ký F1, F11; `npm test` 96/96 |
| `ai-lab-verification` | `.claude/skills/ai-lab-verification/` (skill riêng của dự án) | Có trong dự án | **Nạp** bằng Skill tool (19:51). Trước đó chưa nạp lần nào | F11: nghiệm thu toàn bộ (typecheck, lint, test, build, validate:skills, E2E desktop + mobile), xem lại ảnh chụp bằng Read → phát hiện đệm khối code bị gấp đôi và sửa | Nhật ký F11; `playwright-report/index.html`; ảnh `note-detail-*.png` |
| `code-review` | Đi kèm Claude Code | Có | Nạp bằng Skill tool (19:43), chạy kiểu forked, mức medium, phạm vi `src` (không phải git repo nên rà mã hiện tại, không rà diff) | F11: 9 phát hiện, cả 9 đã sửa, kèm test | Nhật ký F11 (bảng 9 lỗi) |
| `run` | Đi kèm Claude Code | Có | Chưa nạp | Không dùng: E2E Playwright tự build, chạy preview ở cổng 4173 và điều khiển trình duyệt, nên đã bao phủ nhu cầu "chạy và xem app" | — |
| `init` | Đi kèm Claude Code | Có | Chưa nạp | Không dùng: CLAUDE.md viết tay ở F0 và được rà lại theo mã ở F11 (thêm quy tắc mốc revision, CSP, Vitest trên Windows) | — |
| `webapp-testing` | Không tìm thấy trong phiên, thư mục skill hay marketplace đã cache | **Thiếu** | — | Thay bằng bộ Playwright của dự án (`npm run test:e2e`, cùng công cụ nền) | `e2e/*.spec.ts` |

Ghi chú: `claude-api` chỉ được nạp một lần lúc lập kế hoạch. Phần "API server tương lai" trong README (F11) được viết mà không nạp lại skill, nên không tính là một lần áp dụng skill.

## Nhật ký

### P0 · Lập kế hoạch: tra tài liệu chính thức về Claude Skills
- **Skill và nguồn:** `claude-api` (đi kèm Claude Code).
- **Cách nạp/đọc:** Skill tool. Sau đó dùng Grep đọc bảng `shared/live-sources.md` của skill.
- **Đã áp dụng:** lấy URL các trang tài liệu chính thức về Agent Skills (overview, skills guide). Ghi nhận Skills API đã ra bản chính thức (không còn header beta).
- **Tệp hoặc chức năng:** `docs/mvp-plan.md`, mục 9 (nguồn tài liệu cho 5 chủ đề Claude Skills).
- **Kiểm tra:** đọc lại các trang bằng WebFetch (công cụ, không phải skill) ngày 2026-11-25.
- **Bằng chứng:** danh sách URL trong mục 9 của kế hoạch.

### F0 · Thiết lập dự án, CLAUDE.md, 2 skill dự án
- **Skill và nguồn:** `skill-creator` (đồng bộ từ claude.ai).
- **Cách nạp/đọc:**
  - nạp `SKILL.md` bằng Skill tool;
  - đọc `references/schemas.md` dòng 1–75 (định dạng test case) bằng Read;
  - đọc `scripts/quick_validate.py` dòng 1–80 bằng Bash.
- **Đã áp dụng:**
  - viết `name` và `description` nêu rõ làm gì và khi nào dùng, theo hướng chủ động gợi ý dùng skill;
  - phần thân viết dạng mệnh lệnh, có giải thích lý do, dưới 500 dòng;
  - mỗi skill có 1 test case trong `evals/<case>/`: `prompt.md`, `case.yaml` (schema_version "1.1"), `graders/NN-*.md`.
- **Chưa áp dụng (CHƯA CHẠY):**
  - vòng đánh giá của skill-creator (chạy subagent có và không có skill, chấm điểm, `eval-viewer/generate_review.py`, benchmark). Lý do: đây là skill quy trình, sẽ được kiểm chứng qua việc dùng thật ở F1–F11; vòng đánh giá tốn chi phí chạy model. Khi cần có thể chạy `claude plugin eval .` trong từng thư mục skill (lần chạy có tính phí);
  - `quick_validate.py`. Lý do: máy không có Python (lệnh `python` chỉ là alias của Microsoft Store). Đã thay bằng `scripts/validate-skills.mjs`, kiểm tra cùng các quy tắc chính thức.
- **Tệp hoặc chức năng:**
  - `CLAUDE.md`, `docs/mvp-plan.md`;
  - `.claude/skills/ai-lab-implementation/**`, `.claude/skills/ai-lab-verification/**`;
  - `scripts/validate-skills.mjs`;
  - `package.json` (scripts, `overrides` để vá lỗ hổng `postcss-selector-parser`);
  - `tsconfig*.json`, `vite.config.ts` (plugin CSP khi build), `index.html`.
- **Kiểm tra:**

  | Lệnh | Kết quả |
  |---|---|
  | `npm audit` | 0 lỗ hổng, sau khi ghim `postcss-selector-parser@6.1.6` qua `overrides` (trước đó: 2 lỗi mức moderate) |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (description dài 308 và 374 ký tự, vượt mức 200 ký tự của Help Center claude.ai; chỉ ảnh hưởng nếu tải lên claude.ai) |
  | `npm run typecheck` | exit 0 |
  | `npm run build` | thành công; `dist/index.html` có thẻ CSP ngay sau `meta charset` |
  | `npm run lint` | exit 0 |
  | Skill tool gọi `ai-lab-implementation` | `Unknown skill`: phiên hiện tại chưa nhận skill mới |
- **Bằng chứng:** các tệp trên; đầu ra lệnh trong phiên làm việc ngày 2026-11-25.

### F1 · Lớp dữ liệu: types, seed, schema, chuyển đổi, commit có khóa, sao lưu/hợp nhất, reducer
- **Skill và nguồn:** `ai-lab-implementation` (`.claude/skills/`, skill riêng của dự án).
- **Cách nạp/đọc:** Skill tool báo `Unknown skill` vì phiên chưa nhận skill mới. Làm theo nội dung file SKILL.md, do chính phiên này viết ở F0.
- **Đã áp dụng:**
  1. Nêu tiêu chí đạt trước khi làm.
  2. Mọi thao tác ghi đi qua `commit()` trong khóa Web Locks. Reducer thuần, ném `DomainError`. Xung đột phát hiện bằng `stableStringify`.
  3. Xóa có xử lý liên kết.
  4. Viết unit test cho logic có rủi ro mất dữ liệu.
  5. Kiểm tra `setItem` chỉ nằm trong `src/storage/`.
- **Tệp hoặc chức năng:**
  - `src/domain/*`: types, labels, factories, hash, safeUrl, search, stats, skillRules, seed, format, errors;
  - `src/storage/*`: schema, migrations, localStore, commit, backup, draft;
  - `src/state/reducer.ts`, `src/state/actions.ts`;
  - `src/testing/*`: localStorage giả, Web Locks giả, dữ liệu v1 mẫu;
  - `scripts/vitest.mjs` và `package.json` (script `test`).
- **Sự cố và cách xử lý:** Vitest 5.1.1 lỗi `Cannot read properties of undefined (reading 'config')` ngay cả với test tối giản.
  - Nguyên nhân: thư mục hiện tại là `g:\` (chữ thường, cách VS Code mở workspace), trong khi Vitest chuẩn hóa thành `G:/`, nên module bị nạp hai lần.
  - Đã kiểm chứng: chạy từ `G:\Claude_code` thì đạt.
  - Cách sửa: `scripts/vitest.mjs` đổi `cwd` sang chữ ổ đĩa viết hoa và nạp CLI bằng đường dẫn tuyệt đối. `npm test` gọi script này.
- **Kiểm tra:**

  | Lệnh | Kết quả |
  |---|---|
  | `npm test` | 5 file, **76/76 đạt** |
  | `npm run typecheck` | exit 0 (lần đầu lỗi TS2352 ở `commit.test.ts:187`, đã sửa ép kiểu rồi chạy lại) |
  | `npx oxlint src e2e scripts` | exit 0 |
  | Grep `setItem\(` / `removeItem\(` trong `src` (trừ test) | chỉ có `src/storage/localStore.ts:47` và `src/storage/draft.ts:45` |
- **Phạm vi test có rủi ro mất dữ liệu** (trong `commit.test.ts`, `backup.test.ts`, `reducer.test.ts`):
  - khóa ghi chung;
  - 2 tab cùng chờ khóa, sau đó cả hai bài đều còn;
  - xung đột khi `updatedAt` trùng;
  - xác nhận ghi đè đã cũ bị từ chối;
  - đối tượng đã bị xóa;
  - revision đổi khi nhập;
  - hết dung lượng;
  - ghi im lặng thất bại (bị bước đọc lại phát hiện);
  - thiếu Web Locks;
  - chờ khóa quá lâu;
  - dữ liệu hỏng hoặc từ phiên bản mới hơn không bị ghi đè;
  - chuyển đổi v1 không sao lưu được thì dừng;
  - v1 → v2 so sánh từng trường;
  - xuất rồi nhập lại cho kết quả giống hệt;
  - quy tắc hợp nhất;
  - xóa skill chỉ gỡ `skillIds`;
  - lần thử đang dùng để kiểm chứng không xóa và không đổi được kết quả;
  - mẫu số tiến độ đổi theo số chủ đề;
  - lưu nháp thất bại có báo lỗi.

### F2–F10 · Giao diện và chức năng (ghi bù lúc 20:00, đối chiếu từ lịch sử thao tác)
> **Lệch quy trình:** F2–F10 được làm liền một mạch (khoảng 16:25–16:46 giờ máy), E2E viết sau đó (16:46–17:07). Trong lúc làm, nhật ký không được ghi sau từng chức năng như bước 7 của `ai-lab-implementation` yêu cầu. Mục này được ghi bù từ lịch sử lệnh và kết quả thật. Không có con số nào được ước đoán.

- **Skill và nguồn:**
  - `frontend-design`: đọc file (Read, 16:24), không nạp được vì plugin chưa cài;
  - `dataviz`: nạp bằng Skill tool (16:29);
  - `ai-lab-implementation`: làm theo nội dung file (Skill tool báo `Unknown skill` ở lần 1).
- **Đã áp dụng:**
  - F2 Khung giao diện (`frontend-design`): token màu/chữ trong `src/index.css` (nền paper, chữ ink, nhấn teal `#0f766e` đủ tương phản AA); Header có scroll spy, Menu ở màn hẹp; `MarkdownView` an toàn (không `rehype-raw`, `markdownUrlTransform`, chặn ảnh ngoài).
  - F3 Giới thiệu và Tổng quan (`frontend-design`, `dataviz`): 4 ô số liệu, x/N với N là tổng chủ đề hiện có, trạng thái trống khi N = 0.
  - F4–F8 Lộ trình, Sổ tay, Skills, Workflow, Ghi từ tài liệu (`ai-lab-implementation`): mọi thao tác ghi qua `run()` → `commit()`; trình soạn dùng `useEntityEditor` + `saveFlow` (xung đột, bị xóa, lưu thành bản mới); không có nút "Chạy skill/workflow"; bước AI hiện "Chưa kết nối AI".
  - F9 Dữ liệu: xuất `kind: "website-backup"`, nhập thay thế/hợp nhất có xem trước theo revision, chuyển đổi v1.
  - F10 An toàn nội dung và CSP: E2E kiểm tra ảnh ngoài, `javascript:`, HTML thô (nhập tay và nhập JSON), không vi phạm CSP, mọi request chỉ tới localhost.
- **Lỗi phát hiện nhờ kiểm tra, và cách sửa:**

  | Lỗi | Phát hiện bằng | Cách sửa |
  |---|---|---|
  | Fontsource bản subset không có `unicode-range` → tải thừa font | đọc CSS của gói | import file theo độ đậm `400–700.css` |
  | CSP chặn `eval` (zod biên dịch JIT bằng `new Function`) | E2E (theo dõi vi phạm CSP) | `z.config({ jitless: true })` trong `src/storage/schema.ts` |
  | CSP chặn `font-src data:` (Vite nhúng font nhỏ thành data URL) | E2E | `build.assetsInlineLimit: 0` trong `vite.config.ts` |
  | Nhãn không gắn với ô nhập (id cố định trùng nhau) | E2E `getByLabel` | `Field` nhận prop `id`; ô nhập dùng `p.id` |
  | Scroll spy quan sát trước khi các mục được dựng | E2E | chỉ bật khi `ready` |
  | **Mất bài khi 2 tab cùng chờ khóa** (localStorage của Chrome đồng bộ giữa các tiến trình một cách bất đồng bộ) | E2E `robustness.spec.ts` "2 tab cùng chờ khóa" (2 lỗi / 9 đạt) | thêm mốc revision trong IndexedDB (`src/storage/revisionFence.ts`), chờ localStorage bắt kịp trong khóa; unit test 4 ca |
  | Nút "Sao chép" đè lên dòng prompt/code dài | xem ảnh chụp | `CopyBar` thành thanh riêng phía trên khối code |
  | Chunk chính > 500 KB | cảnh báo của `vite build` | tải lười các trang chi tiết/soạn thảo (437 KB, gzip 131 KB) |

  Ba lỗi khác nằm ở chính bài test, không phải ở ứng dụng: `getByLabel` trùng với `aria-label` của tablist (sửa bằng `exact: true`); từ khóa tìm kiếm trùng bài mẫu; số chủ đề gợi ý còn thiếu là (10), không phải (12), vì dữ liệu v1 mẫu đã có sẵn 2 chủ đề gợi ý.
- **Kiểm tra (theo thứ tự chạy, giờ máy):**

  | Lệnh | Kết quả |
  |---|---|
  | `npm test` (16:44) | 6 file, 82/82 đạt |
  | `npx playwright test e2e/smoke.spec.ts` (16:46) | 2/2 đạt |
  | `npx playwright test e2e/learning.spec.ts --project=desktop` (16:54) | 7 lỗi → sửa → 4 lỗi/3 đạt → 1 lỗi/6 đạt → `learning.spec.ts` cả 2 project: 14/14 đạt (16:56) |
  | `npx playwright test e2e/data.spec.ts e2e/robustness.spec.ts --project=desktop` (16:59) | 2 lỗi / 9 đạt (lỗi mất bài khi 2 tab) |
  | `npm test` sau khi thêm mốc IndexedDB (17:03) | 86/86 đạt |
  | `npx playwright test … -g "2 tab cùng chờ khóa" --repeat-each=8` (17:04) | 8/8 đạt |
  | `npx playwright test` toàn bộ (17:07) | **46/46 đạt** (desktop + mobile) |
  | Sau khi tách `CopyBar` cho khối code Markdown: `-g "chụp ảnh từng trang\|khối code"` (17:08) | 4/4 đạt |
- **Bằng chứng:** `e2e/*.spec.ts`; `docs/evidence/screenshots/*.png` (được chụp lại ở F11).

### F11 · README, CLAUDE.md, code-review, sửa lỗi, nghiệm thu
- **Skill và nguồn:**
  - `ai-lab-implementation`: nạp bằng Skill tool (19:42);
  - `code-review`: nạp bằng Skill tool (19:43), chạy forked;
  - `ai-lab-verification`: nạp bằng Skill tool (19:51).
- **Đã áp dụng:**
  - README: hướng dẫn chạy, lệnh kiểm tra, chức năng đã hoạt động, định dạng dữ liệu và quy tắc hợp nhất, phần chưa kết nối, hợp đồng API server tương lai, nguồn tài liệu, bước tiếp theo. Có thêm mục xử lý khi trang báo "chỉ đọc" lúc mở.
  - CLAUDE.md: quy tắc 1 mô tả đủ các bước mốc revision (IndexedDB); quy tắc 10 ghi 2 thiết lập giữ CSP chặt; quy tắc 11 về `npm test` trên Windows.
  - `code-review` (mức medium, phạm vi `src`; thư mục không phải git repo nên rà mã hiện tại): 9 phát hiện. Cả 9 đều sửa, mỗi lỗi có logic đều kèm unit test:

    | # | Lỗi | Cách sửa | Test |
    |---|---|---|---|
    | 1 | `bootstrap` bỏ qua kết quả chờ mốc quá hạn, có thể khởi tạo hoặc ghi trên bản cũ; `advanceFence` có thể hạ mốc | quá hạn thì chuyển sang chỉ đọc, không ghi gì; `advanceFence` chỉ tăng | `commit.test.ts`: "khi mở trang mà localStorage chưa bắt kịp mốc…", "mốc revision chỉ tăng…" |
    | 2 | "Bắt đầu lại" (sau dữ liệu hỏng) chỉ so bản thô, nên có thể ghi đè dữ liệu tab khác vừa lưu mà tab này chưa nhận được | ghi lại `fenceAtLoad` lúc khởi động; từ chối nếu mốc đã đổi | `commit.test.ts`: "bắt đầu lại bị từ chối khi tab khác đã ghi…" |
    | 3 | `saveRun` của skill và workflow "hồi sinh" lần thử đã bị xóa, ghi đè lần thử tab khác vừa sửa | action mang `base` (bản chụp lúc mở hộp thoại; `null` = thêm mới); reducer ném `DomainError` | `reducer.test.ts`: 4 ca mới |
    | 4 | Ctrl+S khi đang lưu hoặc ở chế độ chỉ đọc vẫn gửi lệnh ghi | `requestSave` có cờ đang lưu và kiểm tra `writable`; provider `run()` từ chối khi chỉ đọc | E2E `save-guards.spec.ts`: "Ctrl+S nhiều lần khi đang lưu…", "chế độ chỉ đọc: Ctrl+S không gửi lệnh ghi…" (thêm lúc chốt nghiệm thu) |
    | 5 | Ghi lần thử với ví dụ vừa bị xóa ở tab khác → liên kết hỏng, vi phạm bất biến | `detachRemovedExamples` trong `saveRun` | `reducer.test.ts`: "ghi lần thử với ví dụ vừa bị xóa…" |
    | 6 | `parseHash` gặp mã `%` sai thì ném `URIError` → trắng trang | bắt lỗi, trả về trang "không tìm thấy" | `hashRouter.test.ts` (file mới, 2 ca) |
    | 7 | Sự kiện `storage` không cập nhật trạng thái ghi/thông báo khi tab đang chỉ đọc | đang chỉ đọc hoặc bản mới không đọc được thì chạy lại `bootstrap` trong khóa | E2E `save-guards.spec.ts`: "tab khác lưu: tab đang chỉ đọc cập nhật trạng thái ghi và thông báo…" (thêm lúc chốt nghiệm thu) |
    | 8 | Lỗi bên trong callback giữ khóa bị báo nhầm là lỗi lấy khóa | loại lỗi mới `unexpected`, có thông báo riêng | typecheck |
    | 9 | Giới hạn 10 MB đếm số ký tự thay vì byte | đếm byte UTF-8 (`TextEncoder`) khi cần | `backup.test.ts`: chuỗi 4 triệu ký tự "ệ" (12 MB) bị từ chối |
  - `ai-lab-verification`: chạy đủ 6 lệnh theo `package.json`, sau đó xem lại ảnh chụp bằng Read. Ảnh `note-detail-*.png` cho thấy khoảng đệm quanh code bị gấp đôi. Nguyên nhân: `highlight.js/styles/github.css` nằm trong chunk lười nên được nạp sau `index.css`, và rule `pre code.hljs { padding: 1em; overflow-x: auto }` của nó cùng độ ưu tiên nên đè lên rule của dự án; kết quả là đệm gấp đôi và hai thanh cuộn lồng nhau. Đã sửa bằng bộ chọn `.not-prose pre code.hljs` trong `src/index.css`, và thêm assertion E2E đo `padding`, `overflow-x`, nền của `code`, cùng vị trí nút "Sao chép" so với dòng code. Assertion này được viết sau khi sửa CSS. Lúc chốt nghiệm thu, nó đã được chạy trên bản sao dùng CSS cũ và **bắt được lỗi** (xem phần chốt nghiệm thu bên dưới).
- **Tệp hoặc chức năng:** `src/storage/commit.ts`, `src/state/{reducer,actions,AppDataProvider}.ts(x)`, `src/features/{notes,skills,workflows}/*EditorPage.tsx`, `src/features/skills/SkillRunDialog.tsx`, `src/features/workflows/WorkflowRunDialog.tsx`, `src/router/hashRouter.ts`, `src/storage/backup.ts`, `src/index.css`, `e2e/learning.spec.ts`, test tương ứng, `README.md`, `CLAUDE.md`.
- **Kiểm tra trên mã hiện tại (giờ máy):**

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` (19:51, chạy lại 19:56 sau khi sửa E2E) | exit 0 |
  | `npm run lint` (19:51, chạy lại 19:56) | exit 0, không có cảnh báo |
  | `npm test` (19:51) | 7 file, **96/96 đạt** (trước khi sửa: 86; thêm 3 ca commit, 5 ca reducer, 2 ca router; ca kiểm tra kích thước file nhập được thêm vào một test có sẵn) |
  | `npm run build` (19:52) | exit 0; `index` 437,66 KB (gzip 131,44 KB), `MarkdownViewImpl` 334,07 KB (tải lười) |
  | `npm run validate:skills` (19:52) | 0 lỗi, 2 cảnh báo (description dài 308 và 374 ký tự, vượt mức 200 ký tự của Help Center claude.ai) |
  | `npx playwright test` toàn bộ (19:54, **trước** khi sửa CSS khối code) | **46/46 đạt** (23 desktop + 23 mobile) |
  | `npx playwright test --grep "khối code\|chụp ảnh"` (19:56, sau khi sửa CSS) | 6/6 đạt (desktop + mobile) |
  | `npx playwright test` toàn bộ, **chạy lại trên mã cuối cùng** (xong 19:58) | **46/46 đạt** (23 desktop + 23 mobile), 0 lỗi, 0 flaky; exit 0 |
- **Bằng chứng:**
  - `playwright-report/index.html` (19:58, lượt chạy cuối);
  - `docs/evidence/screenshots/*.png`: 30 ảnh (15 trang × desktop/mobile), chụp lại ở 19:56–19:57;
  - đã xem bằng Read: `note-detail-desktop.png`, `note-detail-mobile.png`, trước và sau khi sửa CSS khối code (sau khi sửa: đệm một lớp, nút sao chép không đè code, dòng dài cuộn trong khối, trang không tràn ngang).
- **CHƯA CHẠY:** danh sách cập nhật nằm trong phần chốt nghiệm thu bên dưới.

#### Chốt nghiệm thu F11 trên Chrome (2026-11-25, khoảng 20:40–21:00 giờ máy)
- **Skill:** `ai-lab-verification`, nạp lại bằng Skill tool. Đã đọc `CLAUDE.md`, mục này, và báo cáo Playwright lượt trước: `playwright-report/index.html` lúc 19:56:11, total 46, expected 46, unexpected 0, flaky 0, skipped 0.
- **Rà ca Playwright hiện có:** chưa có ca nào kiểm tra Ctrl+S, hay việc tab đang chỉ đọc chuyển sang ghi được khi tab khác lưu. Vì vậy đã thêm `e2e/save-guards.spec.ts` gồm 3 ca, dùng dữ liệu thử có tiền tố `[Dữ liệu thử]`.
  - Ca 1 và 2 đếm "lệnh ghi" bằng cách bọc `LockManager.prototype.request`: mỗi lần `commit()` hoặc `bootstrap()` đều xin khóa `duydev-ai-lab:write`.
  - Ca 2 và 3 đưa ứng dụng vào chế độ chỉ đọc bằng cách ghi một bản lưu hỏng thử nghiệm vào `duydev-ai-lab:data`.

  | Ca kiểm thử (`e2e/save-guards.spec.ts`) | Kiểm tra gì | Kết quả |
  |---|---|---|
  | "Ctrl+S nhiều lần khi đang lưu: chỉ 1 lệnh ghi, không tạo bài trùng" | Tab khác giữ khóa ghi để lần lưu phải chờ. Nút chuyển "Đang lưu…" và bị khóa. Bấm Ctrl+S thêm 3 lần: số lệnh ghi chỉ tăng 1. Sau khi nhả khóa: đúng 1 bài, revision +1 | desktop đạt, mobile đạt |
  | "chế độ chỉ đọc: Ctrl+S không gửi lệnh ghi, bản hỏng giữ nguyên, nội dung đang soạn còn" | Số lệnh ghi không đổi, `duydev-ai-lab:data` vẫn là bản hỏng, không có thông báo "Đã lưu", nội dung trong ô vẫn còn | desktop đạt, mobile đạt |
  | "tab khác lưu: tab đang chỉ đọc cập nhật trạng thái ghi và thông báo, bản nháp còn, lưu không ghi đè dữ liệu mới" | Tab B "Bắt đầu lại" rồi lưu một bài. Tab A: banner chỉ đọc và thông báo dữ liệu hỏng biến mất, nút Lưu bật lại, nội dung đang soạn và bản nháp trong sessionStorage còn nguyên. Tab A lưu: bài của tab B vẫn còn đúng nội dung, số chủ đề giữ nguyên, revision +1 | desktop đạt, mobile đạt |

  Lần chạy đầu: 4 đạt, 2 lỗi. Lỗi nằm ở chính ca kiểm thử: locator tìm nút "Lưu bài học" trong khi lúc đang lưu nút mang nhãn "Đang lưu…". Sửa locator rồi chạy lại: 6/6 đạt. Chạy `--repeat-each=3` để kiểm tra độ ổn định: 18/18 đạt.
- **Ca khối code trên CSS cũ, rồi CSS mới:**
  - Bản sao dự án ở thư mục scratchpad `css-old-copy`; `node_modules` là junction tới dự án chính. Chỉ `src/index.css` khác, là khối rule cũ khôi phục nguyên văn (`docs/evidence/css-codeblock/old-vs-new-index.css.diff`). Riêng `tsconfig.*.json` của bản sao được đổi chỗ lưu `tsBuildInfoFile` sang `.tmp` riêng, để không ghi đè cache trong `node_modules` dùng chung.
  - Lệnh: `npx playwright test e2e/learning.spec.ts --grep "khối code"`.

  | Bản | Kết quả |
  |---|---|
  | CSS cũ (bản sao) | **2/2 lỗi, đúng như mong đợi**: `padding` nhận `13.6px` thay vì `0px`, `overflowX` nhận `auto` thay vì `visible` (đệm gấp đôi và thanh cuộn lồng nhau), ở cả desktop lẫn mobile. Ảnh lúc lỗi cho thấy dòng code bị lùi sâu hơn khung |
  | CSS mới (dự án chính) | 2/2 đạt (desktop + mobile) |

  Bằng chứng: `docs/evidence/css-codeblock/old-css-run.log`, `docs/evidence/css-codeblock/report-old-css/index.html` (có ảnh và trace của lượt lỗi), `docs/evidence/css-codeblock/new-css-run.log`.
- **Kiểm tra trên mã bàn giao:** ứng dụng không đổi; chỉ thêm ca E2E.

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` | exit 0 |
  | `npm run lint` | exit 0, không có cảnh báo |
  | `npm test` | 7 file, **96/96 đạt** |
  | `npm run build` | exit 0; `dist/index.html` có 1 thẻ CSP |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (như trên) |
  | `npx playwright test` toàn bộ (bắt đầu 20:57:03, 168 giây) | **52/52 đạt** (26 desktop + 26 mobile). Theo `report.json` trong báo cáo: total 52, expected 52, unexpected 0, flaky 0, skipped 0 |
- **Báo cáo và bằng chứng:** `playwright-report/index.html` (lượt bàn giao, ghi lúc 20:59:52), `docs/evidence/e2e-handover.log`, `docs/evidence/css-codeblock/`, `docs/evidence/screenshots/*.png` (chụp lại trong lượt bàn giao).
- **Kết luận: PASS WITH DOCUMENTED EXCLUSIONS (Chrome).** Mọi ca bắt buộc đều đạt: 96/96 unit test, 52/52 E2E trên Chrome desktop 1280×800 và Chrome giả lập Pixel 7 390×844, ca khối code đã được chứng minh bắt được lỗi CSS cũ.
- **Loại trừ và CHƯA CHẠY:**
  1. Firefox, Safari, Edge: CHƯA CHẠY. Playwright chỉ cấu hình `channel: 'chrome'`; Edge chạy được bằng `PW_CHANNEL=msedge` nhưng chưa chạy.
  2. Điện thoại thật: CHƯA CHẠY. Project "mobile" chỉ là Chrome giả lập kích thước và cảm ứng của Pixel 7.
  3. 3 ca mới của `save-guards.spec.ts` chưa chạy trên mã trước khi sửa lỗi #4 và #7, vì không giữ bản mã cũ. Chưa chứng minh được các ca này bắt được lỗi cũ, chỉ chứng minh được mã hiện tại đạt.
  4. Unit test riêng cho Ctrl+S và cho trình xử lý sự kiện `storage`: không viết, vì Vitest chạy trong môi trường `node`, không có DOM. Hai hành vi này đã được kiểm tra trực tiếp bằng E2E ở trên.
  5. Vòng đánh giá của `skill-creator` cho 2 skill dự án: CHƯA CHẠY, vì tốn chi phí chạy model.
  6. `quick_validate.py`: CHƯA CHẠY, vì máy không có Python; đã thay bằng `npm run validate:skills`.
  7. `npm audit`: không chạy lại ở F11. Lần gần nhất ở F0: 0 lỗ hổng.
  8. 2 cảnh báo của `validate:skills` (description dài hơn 200 ký tự) được chấp nhận; chỉ ảnh hưởng nếu tải skill lên claude.ai.

## Nâng cấp toàn diện (kế hoạch `docs/redesign-plan.md`, duyệt ngày 2026-11-27)

### M0 · Tài liệu và công cụ
- **Skill và nguồn:** `ai-lab-implementation`, nạp bằng Skill tool (2026-11-27).
- **Đã áp dụng:** nêu tiêu chí trước khi làm; CLAUDE.md chỉ mô tả mã đang có (kiến trúc và quy tắc lưu trữ sẽ sửa khi kho IndexedDB xong ở M1).
- **Tệp:** `docs/redesign-plan.md` (bản sao kế hoạch đã duyệt); `CLAUDE.md` (phần đầu và phần Phạm vi); `package.json` (dev dependency `fake-indexeddb@^6.2.8`).
- **Kiểm tra:** `npm install -D fake-indexeddb` → `npm audit`: 0 lỗ hổng; `npm run typecheck` → exit 0.

### M1 · Nền tảng: kho IndexedDB, mô hình v3, thùng rác, bố cục ứng dụng, Hôm nay, sáng/tối
- **Skill và nguồn:**
  - `ai-lab-implementation`: nạp bằng Skill tool (2026-11-27), làm theo vòng 7 bước;
  - `frontend-design`: **đọc file** SKILL.md bằng Read (plugin vẫn chưa cài). Không phải "đã nạp";
  - `code-review`: nạp bằng Skill tool, chạy forked, mức medium, phạm vi lớp lưu trữ, state, domain và các trang mới;
  - `ai-lab-verification`: KHÔNG nạp lại cho M1. Các bước kiểm tra làm theo nội dung skill đã nạp ở lần chốt F11.
  - `dataviz`: chưa áp dụng ở M1 (khối "Tuần này" thuộc M3).
- **Đã áp dụng `frontend-design`** (kế hoạch thiết kế 2 lượt):
  - giữ bộ token sáng (paper, ink, teal), thêm bộ token tối (`#0f1719`, `#e3ebe9`, nhấn `#2dd4bf`);
  - chế độ tối bằng cách đảo thang các sắc độ Tailwind đang dùng trong lớp `.dark`, nên không phải sửa từng component;
  - một điểm nhấn duy nhất: câu "việc tiếp theo" chữ lớn, tick xong tại chỗ;
  - tránh các dấu hiệu "giao diện mẫu": không chữ hoa toàn bộ, không chuỗi nối bằng "·", không "→" trên nút.
- **Thay đổi chính:**
  - kho IndexedDB (`src/storage/idbStore.ts`):
    - mỗi loại dữ liệu một store; ghi trong một giao dịch `durability: 'strict'`, chỉ khi revision trong DB không đổi;
    - store `meta` giữ thứ tự id và `epoch`;
    - store `backups` giữ bản gốc của dữ liệu hỏng;
  - `commit.ts` viết lại: dùng bộ nhớ đệm theo revision và epoch, chỉ ghi phần thay đổi, đọc lại để xác nhận, báo tab khác qua `BroadcastChannel`;
  - chuyển dữ liệu localStorage v1/v2 sang IndexedDB v3, GIỮ NGUYÊN bản gốc trong localStorage;
  - mô hình v3:
    - `body` thay cho 6 trường cố định;
    - các trường mới `favorite`, `review`, `deletedAt`;
    - `Topic.tasks`;
    - thêm `resources`, `sessions`, `cards`;
    - `meta.lastBackupAt`;
  - thùng rác cho ghi chú, tài liệu, skill, workflow: khôi phục nguyên vẹn; xóa vĩnh viễn mới gỡ liên kết;
  - bố cục: thanh bên trái (máy tính), tab dưới và bảng "Thêm" (điện thoại), mỗi mục một trang;
  - trang Hôm nay: việc tiếp theo tick được, ghi nhanh, số bài cần ôn, ghi chú gần đây, tổng quan;
  - ghi nhanh: nút "+" và ô trên trang Hôm nay;
  - trình soạn ghi chú một trường `body`, có mẫu dựng sẵn (bản đầy đủ thuộc M2);
  - giao diện sáng/tối/theo hệ điều hành trong Dữ liệu và cài đặt;
  - xuất sao lưu thì ghi mốc "sao lưu lần cuối";
  - 12 chủ đề gợi ý có 3 việc khởi đầu, tất cả chưa xong.
- **Lỗi phát hiện khi xem ảnh chụp, và cách sửa:**

  | Lỗi | Sửa |
  |---|---|
  | Khung "Đang học" bị kéo cao bằng cột bên phải, để trống một khoảng lớn | `items-start` cho lưới |
  | Tên ứng dụng bị cắt thành "AI Learni…" ở thanh bên trái | tách thành 2 dòng |
  | Trên điện thoại, thanh "Lưu" dính đáy bị thanh tab che khi đang cuộn giữa form | đẩy thanh lưu lên trên tab bar. Thêm E2E đo vị trí; E2E này viết sau khi sửa, chưa chạy trên bản lỗi |

- **Code-review M1:** 8 phát hiện.

  | # | Phát hiện | Cách sửa | Kiểm tra |
  |---|---|---|---|
  | 1 | Màn hình có thể lùi về bản cũ: tab nhận lại thông báo của chính mình, bản đọc chậm, `bootstrap` cũ đè lên bản mới | chỉ áp bản có revision lớn hơn; bỏ qua thông báo ≤ revision đang hiện; đánh số thứ tự các lần khởi động; tab ghi được thì không khởi động lại khi chỉ lỗi đọc tạm thời | typecheck + E2E nhiều tab. Không có test riêng cho tình huống chạy đua về thời gian (CHƯA CHẠY) |
  | 2 | "Xóa vĩnh viễn" trên danh sách thùng rác đã cũ có thể xóa bản mới mà tab khác vừa khôi phục, sửa rồi xóa lại | lệnh mang `expectedDeletedAt`; khác thì reducer từ chối | `reducer.test.ts`: 1 ca mới |
  | 3 | IndexedDB tạm lỗi thì hiện bản localStorage cũ như dữ liệu hiện tại, dễ bị xuất nhầm làm bản sao lưu | chỉ hiện bản cũ khi chắc chắn chưa từng chuyển (không có IndexedDB, hoặc kho trống) | `commit.test.ts`: 1 ca mới |
  | 4 | Dữ liệu hỏng: mỗi lần tải trang thêm một bản sao vào `backups`, có thể làm đầy bộ nhớ | khóa theo hash nội dung, nội dung trùng không lưu lại | `commit.test.ts`: 3 lần khởi động vẫn chỉ 1 bản |
  | 5 | Ghi chú v2 rất lớn vượt giới hạn `body`, khiến cả bộ dữ liệu bị coi là hỏng | nới giới hạn lên 6 × 200 000 + 1 000 ký tự | `backup.test.ts`: 1 ca mới |
  | 6 | Sau `versionchange`, tab giữ kết nối đã đóng; kết nối mở muộn sau `blocked` không được đóng | bỏ kết nối chết và xóa bộ nhớ đệm khi đóng; đóng kết nối mở muộn | typecheck. Không có unit test (CHƯA CHẠY) |
  | 7 | "Bắt đầu lại" kẹt khi revision trong meta không phải số nguyên | revision mới là 1 với epoch mới | `commit.test.ts`: 1 ca mới |
  | 8 | CLAUDE.md còn mô tả kho localStorage cũ | đã cập nhật trước lượt review (review đọc bản cũ) | — |

  Thêm một ca: bộ nhớ đệm theo epoch, khi kho bị ghi lại từ đầu với cùng revision.
- **Kiểm tra trên mã M1 cuối cùng (2026-11-27):**

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` | exit 0 |
  | `npm run lint` | exit 0, không cảnh báo |
  | `npm test` | 7 file, **106/106 đạt** (25 ca kho IndexedDB + 5 ca sau review + reducer/migration v3) |
  | `npm run build` | exit 0; `index` 475,70 KB (gzip 141,57 KB); 1 thẻ CSP |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (như cũ) |
  | `npx playwright test` toàn bộ (bắt đầu 11:59:12, 161 giây) | **60/60 đạt** (30 desktop + 30 mobile). `report.json`: expected 60, unexpected 0, flaky 0, skipped 0 |
- **Đo được:** trang mở đầu dài **1,9 màn hình** trên máy tính (trước: 7,9) và **2,9 màn hình** trên điện thoại (trước: 12,8). Khối "Đang học" và "Ghi nhanh" bắt đầu trong màn hình đầu ở cả hai (E2E `shell.spec.ts`).
- **Bằng chứng:**
  - `playwright-report/index.html`, `docs/evidence/e2e-m1.log`;
  - ảnh `docs/evidence/screenshots/`: `today-*`, `today-top-*`, `today-dark-*`, `page-*`, `note-detail-*`, `skill-detail-*`, `workflow-detail-*`, `*-editor-*`, `capture-*`, `home-*` (desktop và mobile). Đã xem bằng Read: `today-desktop`, `today-top-mobile`, `today-dark-desktop`, `note-editor-mobile`, `page-trash-mobile`.
  - Đã xóa các ảnh `section-*.png` của bố cục cũ (trang một cuộn) vì không còn đúng với giao diện hiện tại.
- **CHƯA CHẠY / còn lại:** code-review lần 2 sau khi sửa; unit test riêng cho #1 và #6; các mốc M2–M5.

### M2 · Ghi chú: trình soạn, tự lưu, liên kết, tìm nhanh, danh sách, xuất (2026-11-27)
- **Đối chiếu trạng thái khi làm tiếp:** thư mục KHÔNG phải Git repo (`git status`: `not a git repository`), không tự `git init`. Đối chiếu bằng thời điểm sửa file: 21 file đổi sau lượt E2E nghiệm thu M1 (12:01), đều thuộc M2 đang dở; giữ nguyên tất cả.
- **Skill và nguồn:**
  - `ai-lab-implementation`: theo vòng 7 bước, đã nạp ở M0/M1, không nạp lại;
  - `code-review`: **nạp bằng Skill tool**, forked, mức medium, phạm vi trình soạn, tự lưu, bảng lệnh, xuất;
  - `frontend-design`: không đọc lại; giữ token và nguyên tắc đã áp dụng ở M1 (một điểm nhấn, không chữ hoa toàn bộ);
  - `ai-lab-verification`: KHÔNG nạp lại; các bước kiểm tra làm theo nội dung skill.
- **Đã làm:**
  - `src/domain/textEdit.ts` (bọc vùng chọn, tiền tố dòng, chèn khối, tiếp danh sách, lệnh `/` và `[[`, đếm từ), `links.ts` (backlinks), `exportMd.ts` (`.md` có frontmatter, gom file để nén zip);
  - `src/components/editor/MarkdownEditor.tsx`: thanh công cụ, Ctrl+B/I, Enter tiếp danh sách, menu `/`, gợi ý `[[`, xem trước song song hoặc theo tab, đếm từ;
  - `NoteEditorPage`: tự lưu 1,5 giây có dòng trạng thái; ghi chú mới được tạo ở lần tự lưu đầu, URL đổi sang `/edit` mà vẫn giữ trình soạn (`src/router/editorKeys.ts`, `replaceHashSilently(…, { notify })`); thông tin phụ thu gọn khi sửa;
  - công tắc tự lưu trong Dữ liệu và cài đặt (`prefs`);
  - bảng lệnh Ctrl+K / `/`, phím `N` (ghi nhanh), `?` (phím tắt) trong `AppShell`;
  - danh sách ghi chú: lọc yêu thích, 4 cách sắp xếp, xem dạng thẻ, giữ trên URL;
  - trang ghi chú: "Được nhắc đến trong", "Tải .md", "In / lưu PDF" (CSS cho bản in ẩn khung ứng dụng);
  - trang Dữ liệu: "Xuất ghi chú (.zip Markdown)" (thư viện `fflate`, tải lười; `npm audit`: 0 lỗ hổng).
- **Lỗi phát hiện khi kiểm thử:**
  - nút "Tiêu đề mục" trên thanh công cụ trùng nhãn "Tiêu đề", làm `getByLabel('Tiêu đề')` khớp 2 phần tử → đổi thành "Đề mục (##)";
  - 3 lỗi nằm ở chính bài test: từ khóa "du lieu thu" khớp cả ghi chú mẫu; thứ tự mở tab giữ khóa làm tắt tự lưu ở tab chính; script sửa test không khớp chuỗi do ký tự thoát.
- **Code-review M2:** 9 phát hiện (5 quan trọng, 4 nhỏ). Đã sửa cả 9.

  | # | Phát hiện | Cách sửa | Kiểm tra |
  |---|---|---|---|
  | 1 | Bấm Lưu trong lúc đang tự lưu → lần lưu tay chạy với closure cũ: tạo ghi chú trùng (ghi chú mới) hoặc báo xung đột giả | lần lưu xếp hàng chạy lại SAU khi React vẽ lại (`manualTick`), dùng bản và mốc mới nhất | E2E "bấm Ctrl+S trong lúc đang tự lưu…" (giữ khóa để tự lưu phải chờ): 1 ghi chú, không có hộp thoại. Lặp 2 lần: 4/4 đạt. Chưa chạy trên mã trước khi sửa |
  | 2 | Ghi chú mới đã tự lưu nhưng URL vẫn `#/notes/new`: tải lại rồi khôi phục bản nháp → bản trùng; lệnh "Ghi chú mới" không chạy | đổi URL sang `/edit` sau lần tự lưu đầu, giữ nguyên trình soạn (key ổn định, không mount lại, không cuộn lên đầu); khóa bản nháp chuyển sang `notes:<id>`, xóa bản ở khóa cũ | E2E tự lưu: URL `/edit`, ô vẫn được chọn, tải lại mở đúng nội dung, trang "Ghi chú mới" không còn bản nháp cũ |
  | 3 | Lần tự lưu rơi vào lúc đang bận bị bỏ, không lên lịch lại | ghi nhận `pendingAuto`, lên lịch lại sau khi xong (`autoTick`) | typecheck + E2E tự lưu. Không có ca riêng cho tình huống chạy đua về thời gian (CHƯA CHẠY) |
  | 4 | Chữ gõ trong lúc đang lưu tay bị mất khi chuyển trang | so nội dung hiện tại với bản đã lưu; khác thì ở lại trang, phần mới vẫn tính là chưa lưu; `markSaved` chỉ đánh dấu bản thật sự đã lưu | typecheck. Không có E2E riêng (CHƯA CHẠY) |
  | 5 | Menu `[[`/`/` vẫn mở sau khi con trỏ di chuyển bằng phím; Enter chèn sai chỗ | cập nhật trigger khi nhả phím; khi chọn, kiểm tra con trỏ còn sau lệnh trên cùng dòng | E2E "menu [[ … Home … Enter không chèn nhầm" |
  | 6 | Tự lưu bỏ qua ghi nhật ký dựa vào hoạt động cũ (kể cả của hôm trước) | mỗi phiên soạn ghi tối đa một dòng "cập nhật" | E2E tự lưu: ≤ 2 dòng hoạt động cho chuỗi tự lưu |
  | 7 | Ctrl+K đóng không đặt lại ô tìm; mở chồng lên hộp thoại khác | đặt lại mỗi lần mở; không mở khi đang có hộp thoại khác | E2E Ctrl+K |
  | 8 | Ctrl+S ở trình soạn vẫn lưu khi đang có hộp thoại phía trên | bỏ qua Ctrl+S khi có `dialog[open]` (ghi chú, skill, workflow) | typecheck |
  | 9 | Menu `[[`/`/` nhận Enter khi bộ gõ tiếng Việt đang ghép chữ | kiểm tra `isComposing` | typecheck. CHƯA CHẠY trên macOS/Telex |

- **Kiểm tra trên mã M2 cuối cùng:**

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` | exit 0 |
  | `npm run lint` | exit 0, không cảnh báo |
  | `npm test` | 8 file, **115/115 đạt** (thêm `textEdit.test.ts`: 9 ca cho sửa văn bản, backlinks, xuất Markdown) |
  | `npm run build` | exit 0; `index` 487,71 KB (gzip 145,69 KB); `fflate` tách gói riêng; 1 thẻ CSP |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (như cũ) |
  | `npx playwright test e2e/notes-m2.spec.ts --grep "tự lưu" --repeat-each=3` | 6/6 đạt (độ ổn định của ca tự lưu, trước khi sửa theo review) |
  | `npx playwright test` toàn bộ (bắt đầu 20:41:44, 261 giây) | **74/74 đạt** (37 desktop + 37 mobile). `report.json`: expected 74, unexpected 0, flaky 0, skipped 0 |
- **Bằng chứng:** `playwright-report/index.html`, `docs/evidence/e2e-m2.log`, ảnh `docs/evidence/screenshots/note-editor-*.png` (đã xem bản desktop bằng Read) và các ảnh trang khác được chụp lại trong lượt chạy.
- **E2E mặc định tắt tự lưu:** để các ca nhiều tab và xung đột không phụ thuộc thời gian gõ. Tự lưu có 2 ca riêng bật lại.
- **CHƯA CHẠY / còn lại:** code-review lần 2 sau khi sửa; ca riêng cho lỗi #3, #4; bộ gõ tiếng Việt (#9); mở file `.zip` bằng công cụ hệ điều hành (đã giải nén và kiểm tra bằng `fflate` trong E2E); các mốc M3–M5.

### M3 · Học hằng ngày: trang chủ đề, phiên học, nhật ký, ôn tập, thống kê tuần và lịch nhiệt (2026-11-27 → 28)
- **Đối chiếu trạng thái khi làm tiếp (28/11):** vẫn KHÔNG phải Git repo (`git status`: `not a git repository`), không tự `git init`. 44 file đổi sau lượt E2E nghiệm thu M2, đều thuộc M3 đang dở; giữ nguyên tất cả. Chạy lại typecheck, lint, unit trên trạng thái đó: đạt, trừ 2 cảnh báo lint mới (`no-useless-fallback-in-spread` trong `backup.ts`, `reducer.ts`), đã sửa.
- **Skill và nguồn:**
  - `ai-lab-implementation`: **nạp bằng Skill tool** đầu M3; theo vòng 7 bước;
  - `dataviz`: **nạp bằng Skill tool**; đọc `references/color-formula.md`, `palette.md` (thang tuần tự), `marks-and-anatomy.md` (ô số), `interaction.md` (hover/focus, bảng thay thế); **chạy** `scripts/validate_palette.js --ordinal`:
    - lần 1, thang sáng `#7cc9bf,#3aa597,#0f766e,#0b4f4a` trên nền `#ffffff`: **FAIL** (đầu nhạt 1,92:1 < 2:1);
    - thang sáng đã sửa `#6bbdb2,#2f9a8d,#0f766e,#0b4f4a`: **PASS** (2,20:1); thang tối `#1f6f66,#279c8e,#2dd4bf,#99f6e4` trên `#162125`: **PASS** (2,76:1);
    - **đã áp dụng:** lịch nhiệt là thang ordinal một sắc theo các nhóm phút (không cầu vồng), có chú giải "Ít → Nhiều" kèm ngưỡng, dòng chỉ số theo ô đang rê chuột **và** phím mũi tên (một điểm dừng Tab), "Xem dạng bảng"; hàng ô số "Tuần này" (nhãn thường, giá trị semibold, chữ số tỉ lệ); thanh tiến độ việc dùng vạch nhấn trên nền nhấn nhạt, luôn có chữ x/N đi kèm;
  - `code-review`: **nạp bằng Skill tool**, forked, mức medium, phạm vi các file M3 (domain, reducer/actions, sessions, review, today, roadmap, editor, shell);
  - `ai-lab-verification`: **nạp bằng Skill tool** cho lượt nghiệm thu cuối;
  - `frontend-design`: không đọc lại; giữ token và nguyên tắc của M1.
- **Đã làm:**
  - domain (hàm thuần, có unit test): `dates`, `cards` (thẻ `Câu hỏi :: Trả lời`), `review` (lịch 1/3/7/14/30, đến hạn, câu hỏi còn mở, `reviewForStatus`), `sessions`, `streak` (thống kê theo ngày, chuỗi, lịch nhiệt), `journal`; lọc ghi chú theo loại;
  - reducer/actions: `session/start|stop|save|delete`, `review/note`, `review/card`, `removeFromReview`;
  - trang chủ đề `#/roadmap/<id>`: checklist (thêm, đổi tên, tick, sắp xếp, xóa), gợi ý "Đánh dấu hoàn thành" (không tự đổi), thời gian học và danh sách phiên, ghi chú/skill/workflow/tài liệu của chủ đề; Lộ trình thành danh sách gọn có thanh tiến độ việc;
  - phiên học: nút "Bắt đầu học"/"Dừng phiên học", đồng hồ trên thanh bên (máy tính) và đầu trang (điện thoại), thêm/sửa/xóa tay;
  - `#/review`: thẻ (hiện đáp án → Nhớ rồi/Chưa nhớ), ghi chú đến hạn, bỏ khỏi ôn tập, câu hỏi còn mở, ngày ôn tiếp theo;
  - Hôm nay: "Cần ôn hôm nay" (số đến hạn thật), "Nhật ký hôm nay", "Tuần này" + lịch nhiệt 12 tuần + phiên gần đây; điều hướng thêm "Ôn tập" (điện thoại: Lộ trình chuyển vào "Thêm"); Ctrl+K thêm "Nhật ký hôm nay", "Bắt đầu / dừng phiên học", "Ôn tập";
  - `useToday`: ngày hôm nay tự đổi khi qua nửa đêm hoặc khi quay lại tab.
- **Lỗi phát hiện khi tự kiểm thử (trước code-review):**
  - điện thoại: bảng "Xem dạng bảng" (rộng tối thiểu 28rem) làm cột lưới rộng hơn màn hình → trang tràn ngang, thanh tab bị đẩy lệch, nút "Thêm" bị che → sửa lưới `grid-cols-[minmax(0,1fr)]`;
  - máy tính: hai thẻ "Cần ôn"/"Nhật ký" bị ép hẹp ở cột phải, nút tràn khỏi thẻ (thấy qua ảnh chụp) → chuyển xuống dưới "Đang học";
  - điện thoại: dòng checklist bị 4 nút ép hẹp; dòng Lộ trình có nút xóa rơi xuống dòng riêng và ô trạng thái bị cắt chữ → cho nút xuống dòng riêng ở checklist, ẩn nút "Sửa" ở danh sách Lộ trình trên điện thoại (đã có trên trang chủ đề);
  - lỗi ở chính bài test: `check()` trên checkbox chỉ đổi sau khi ghi xong (đúng thiết kế) → bấm rồi chờ; `fastForward('72:00:00')` không hợp lệ → dùng mili giây; `getByRole('combobox')` khớp 2 phần tử → lọc theo tên;
  - bản build: chunk chính 519 kB vượt ngưỡng 500 kB → tách gói các trang danh sách, còn 300 kB.
- **Code-review M3:** 10 phát hiện (4 quan trọng, 6 nhỏ). Đã sửa cả 10.

  | # | Phát hiện | Cách sửa | Kiểm tra |
  |---|---|---|---|
  | 1 | Số lần ôn lấy từ nhật ký hoạt động (bị cắt ở 300 dòng), mỗi thẻ ôn thêm 1 dòng → thống kê, chuỗi ngày, lịch nhiệt mất dần lần ôn cũ | bộ đếm `meta.reviewsByDay` (giữ 400 ngày; schema, kho, hợp nhất lấy số lớn hơn, thay thế lấy theo file, xóa hết thì xóa); ôn thẻ không ghi dòng hoạt động | unit `m3-fixes.test.ts` (2 ca); E2E ôn tập: "Lần ôn" = 3 trước và sau khi tải lại |
  | 2 | Sau khi hợp nhất có 2 nhật ký cùng ngày → mọi lần lưu cả hai đều bị chặn | chỉ kiểm tra trùng khi nhật ký mới xuất hiện cho ngày đó (tạo, đổi ngày/loại, khôi phục) | unit: bản trùng sửa được; tạo thêm hoặc đổi ngày trùng bị chặn |
  | 3 | Phiên "đang chạy" trong file sao lưu chạy tiếp sau khi nhập → dừng ghi tới 24 giờ không có thật | `dropForeignRunning` khi hợp nhất và thay thế; giữ phiên đang chạy của chính kho này | unit (hợp nhất, thay thế) |
  | 4 | "Bỏ khỏi ôn tập" giữ trạng thái "Cần ôn lại" → chọn lại không vào hàng ôn; đổi trạng thái khác không ra khỏi hàng ôn | hàng ôn đi cùng trạng thái (`reviewForStatus`); bỏ khỏi ôn tập chuyển sang "Đã hiểu" | unit; E2E ôn tập kiểm tra `status: 'understood'` |
  | 5 | Phiên thêm tay có thể kết thúc ở tương lai; phiên quên dừng >24 giờ lưu khoảng giờ không khớp số phút | chặn giờ kết thúc > bây giờ; dừng phiên >24 giờ thì kết thúc tại bắt đầu + 24 giờ | unit (dừng sau 3 ngày); E2E "Không ghi phiên học ở tương lai" |
  | 6 | Dừng phiên dưới 1 phút vẫn ghi dòng hoạt động "0 phút" | không ghi hoạt động khi 0 phút | unit |
  | 7 | Tab mở qua nửa đêm dùng ngày hôm qua (nhật ký, hàng ôn, lịch ôn) | `useToday` (hẹn giờ tới nửa đêm, `visibilitychange`, `focus`); tính ngày ngay lúc bấm | typecheck + E2E. Không có ca riêng cho lúc qua nửa đêm (CHƯA CHẠY) |
  | 8 | Thẻ giả từ tiêu đề `## Q :: A`, từ `::` trong code `` `x :: Int` ``, câu hỏi dính `[ ]` | bỏ dòng tiêu đề, che code trong dòng khi tìm dấu tách, bỏ đầu dòng danh sách/ô checklist/số thứ tự | unit (5 dòng mẫu) |
  | 9 | Nhật ký mẫu chặn tạo nhật ký thật và bị mở như "Nhật ký hôm nay" | bỏ qua `isSample` ở `journalFor` và khi kiểm tra trùng | unit |
  | 10 | CLAUDE.md vẫn ghi "sau mốc M2" | cập nhật Kiến trúc (sau M3) và Quy tắc dữ liệu mục 8 (dữ liệu học hằng ngày) | đọc lại file |

- **Kiểm tra trên mã M3 cuối cùng (28/11):**

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` | exit 0 |
  | `npm run lint` | exit 0, không cảnh báo (sau khi sửa 2 cảnh báo nói ở trên) |
  | `npm test` | 10 file, **135/135 đạt** (thêm `m3.test.ts` 13 ca, `m3-fixes.test.ts` 7 ca) |
  | `npm run build` | exit 0; chunk chính 300,04 kB (gzip 93,72 kB), không còn cảnh báo 500 kB; 1 thẻ CSP |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (như cũ: `description` dài hơn 200 ký tự của Help Center) |
  | `npx playwright test e2e/daily-m3.spec.ts` (sau khi sửa theo review) | 10/10 đạt (5 ca × desktop + mobile) |
  | `npm run test:e2e` toàn bộ (bắt đầu 08:11:35, xong 08:17:01, 5,4 phút) | **84/84 đạt** (42 desktop + 42 mobile), exit 0; không có ca lỗi, chạy lại hay flaky trong log |
- **E2E M3 (`e2e/daily-m3.spec.ts`, dùng `page.clock` và múi giờ `Asia/Ho_Chi_Minh`):** lộ trình → trang chủ đề, checklist đủ thao tác, tick hết chỉ gợi ý (trạng thái vẫn `not_started`); phiên học chạy 25 phút, **tải lại vẫn chạy**, dừng ghi ≥30 phút, thêm/sửa/xóa tay, chặn tương lai; ôn tập: ghi chú "Cần ôn lại" đến hạn ngay, thẻ hiện đáp án, Nhớ rồi/Chưa nhớ đẩy lịch (kiểm tra giá trị trong IndexedDB), ngày hôm sau và ngày thứ 4 đến hạn lại, bỏ khỏi ôn tập; nhật ký tạo một lần rồi mở lại (cả qua Ctrl+K), lọc "Nhật ký"; Hôm nay: số liệu 0 khi chỉ có nội dung mẫu, thêm phiên 45 phút → ô hôm nay mức 2, phím mũi tên đổi ngày, bảng dữ liệu; tab "Ôn tập", Lộ trình trong "Thêm" (điện thoại); không tràn ngang.
- **Bằng chứng:** `docs/evidence/e2e-m3.log` (log đầy đủ lượt cuối), `playwright-report/index.html`; ảnh đã xem bằng Read: `today-m3-desktop.png`, `week-stats-dark-mobile.png`, `topic-mobile.png`, `review-mobile.png`, `roadmap-m3-mobile.png` (cả trước và sau khi sửa bố cục). Các ảnh `*-desktop`/`*-mobile` khác được chụp lại trong lượt chạy.
- **CHƯA CHẠY / còn lại:** code-review lần 2 sau khi sửa; ca riêng cho lúc qua nửa đêm (#7); thử nhiều tab cho phiên học (unit đã có quy tắc "một phiên chạy", E2E chỉ thử một tab); các mốc M4–M5.

### M4 · Nội dung và an toàn dữ liệu: thư viện tài liệu, ảnh trong ghi chú, sao lưu kèm ảnh, tự sao lưu vào file, nhắc sao lưu (2026-11-28)
- **Skill và nguồn:**
  - `ai-lab-implementation`: theo vòng 7 bước (đã nạp ở M3, không nạp lại);
  - `code-review`: **nạp bằng Skill tool**, forked, mức medium, phạm vi các file M4;
  - `ai-lab-verification`: làm theo các bước đã nạp ở M3 (không nạp lại);
  - `frontend-design`: không đọc lại; áp dụng lại nguyên tắc cũ khi sửa dòng đếm của trang Tài liệu (bỏ chuỗi nối bằng dấu chấm giữa).
- **Đã làm:**
  - ảnh: `StoredAsset` + `putAssets/readAssets/listAssetIds/deleteAssets` (`idbStore`); `commitAssets`, `commitDeleteAssets` dưới khóa ghi (`commit.ts`); nén trên máy (`features/notes/imageInsert.ts`: ≤1600px, WebP, GIF giữ nguyên); trình soạn nhận dán, kéo thả, nút "Chèn ảnh"; `asset:<id>` hiển thị bằng `blob:` qua `AssetLoaderContext`;
  - sao lưu: `storage/assetsIo.ts` (ảnh ↔ data URL, `buildBackupJson`), file JSON kèm ảnh, nhập ghi ảnh trước dữ liệu, `.zip` có `assets/` và link tương đối; giới hạn nhập 100 MB, lớn hơn thì hỏi trước (tối đa 1 GB);
  - thư viện tài liệu `#/resources` (`domain/library.ts`, `features/resources/ResourcesPage.tsx`): thêm/sửa (chỉ link http/https), lọc, đổi trạng thái, đánh giá, đoạn trích, "Tạo ghi chú" mở mẫu Tóm tắt điền sẵn; thùng rác; Ctrl+K tìm tài liệu; điều hướng "Tài liệu" (điện thoại: trong "Thêm");
  - tự sao lưu vào file (`storage/autoBackup.ts`, `features/data/autoBackupState.ts`, `AutoBackupPanel.tsx`), lưu trữ lâu dài (`navigator.storage.persist`), nhắc sao lưu trên Hôm nay (`BackupReminder.tsx`), dọn ảnh không dùng; "Xóa toàn bộ" xóa cả ảnh.
- **Lỗi phát hiện khi tự kiểm thử:** mã chèn ảnh bị cắt dòng bởi shell (chuỗi `'\n\n'` thành xuống dòng thật) → TS1002, sửa bằng Edit; trên điện thoại dòng tài liệu có nút xóa rơi xuống dòng riêng và dòng đếm không khớp "Hiển thị 2/2" (đếm bỏ mẫu) → sửa bố cục và câu chữ; lỗi ở chính bài test: link "Tạo ghi chú từ …" trùng tên tài liệu, từ khóa "agent skills"/"du lieu thu" khớp cả tài liệu mẫu (tìm kiểu chuỗi con) → tìm theo link; test cũ giới hạn 10 MB → cập nhật cho 100 MB.
- **Code-review M4:** 10 phát hiện (7 quan trọng, 3 nhỏ). Đã sửa cả 10.

  | # | Phát hiện | Cách sửa | Kiểm tra |
  |---|---|---|---|
  | 1 | Tắt hoặc đổi file trong lúc đang ghi: lần ghi dở bật lại tự sao lưu / ghi đè lựa chọn mới | mọi thao tác trên bản ghi thiết bị chạy dưới khóa `duydev-ai-lab:auto-backup`; mỗi lựa chọn file có `id`, lần ghi dở chỉ cập nhật nếu id chưa đổi | unit `m4-fixes.test.ts` #1 (tắt giữa lúc ghi → vẫn tắt; mất quyền → báo) |
  | 2 | Bản sao lưu nhiều ảnh lớn hơn giới hạn nhập → không khôi phục được | lớn hơn 100 MB thì hỏi xác nhận rồi đọc (tối đa 1 GB); `parseImportText(…, maxBytes)` | unit #2; hộp thoại xác nhận: CHƯA CHẠY E2E với file thật > 100 MB |
  | 3 | Lỗi ghi file → thử lại liên tục mỗi 3 giây, mã hóa lại mọi ảnh | ghi nhớ `failedRevision`, chỉ thử lại khi dữ liệu đổi hoặc bấm "Sao lưu ngay" | typecheck; không có ca riêng (CHƯA CHẠY) |
  | 4 | Ảnh có chú thích `![a](asset:id "t")`, `<asset:id>`, định nghĩa kiểu tham chiếu không được tính khi sao lưu/xuất | mở rộng nhận dạng tham chiếu và đổi đường dẫn cho cả các dạng đó | unit #4 |
  | 5 | "Xóa toàn bộ" không xóa ảnh; không có cách giải phóng ảnh thừa | xóa mọi ảnh sau khi xóa dữ liệu; nút "Dọn ảnh không còn dùng" (giữ ảnh của ghi chú trong thùng rác) | unit #5; E2E: sau "Xóa toàn bộ", store `assets` rỗng |
  | 6 | Mốc sao lưu ghi `latest+1` dù file chỉ chứa bản cũ hơn (tab khác vừa ghi) | `recordBackup(revisionĐãXuất)`: mới nhất → revision+1, cũ hơn → revision đã xuất | unit #6 |
  | 7 | Ctrl+K chọn tài liệu khi đang ở trang Tài liệu không lọc | đồng bộ ô tìm theo `?q=` | E2E thư viện (Ctrl+K → ô tìm điền đúng tên, còn 1 dòng) |
  | 8 | Dán ảnh trong lúc ảnh trước đang nén bị bỏ; ảnh chèn sai chỗ nếu đã gõ phía trước | xếp hàng; chèn đúng chỗ nếu phần chữ phía trước chưa đổi, không thì tại con trỏ | E2E: dán 2 ảnh liền nhau → cả 2 được chèn. Chưa chạy trên mã trước khi sửa |
  | 9 | GIF động bị vẽ lại thành ảnh tĩnh | GIF ≤ 5 MB giữ nguyên file | E2E: GIF lưu đúng kích thước gốc, `image/gif` |
  | 10 | Bản ghi thiết bị ghi ngoài khóa ghi, trái quy tắc 1 | khóa riêng + ghi rõ ngoại lệ (và quy tắc cho ảnh) trong CLAUDE.md quy tắc 1 | đọc lại CLAUDE.md |

- **Kiểm tra trên mã M4 cuối cùng (28/11):**

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` | exit 0 |
  | `npm run lint` | exit 0, 0 cảnh báo |
  | `npm test` | 13 file, **153/153 đạt** (thêm `assets.test.ts` 4, `library.test.ts` 9, `m4-fixes.test.ts` 5; sửa 1 ca giới hạn nhập) |
  | `npm run build` | exit 0; chunk chính 306,71 kB (gzip 96,18 kB); 1 thẻ CSP |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (như cũ) |
  | `npx playwright test e2e/content-m4.spec.ts` (sau khi sửa theo review) | 8/8 đạt (4 ca × desktop + mobile) |
  | `npm run test:e2e` toàn bộ (08:40:13 → 08:46:33, 6,3 phút) | **92/92 đạt** (46 desktop + 46 mobile), exit 0; không có ca lỗi, chạy lại hay flaky trong log |
- **E2E M4 (`e2e/content-m4.spec.ts`):** ảnh 2400×1200 → lưu WebP 1600×800; dán 2 ảnh liền nhau; GIF giữ nguyên; trang ghi chú hiện 4 ảnh từ `blob:` (đã nạp xong, `naturalWidth > 0`); file sao lưu có đủ 4 ảnh; `.zip` có `assets/<id>.webp` đúng kích thước và link `../assets/…`; xóa store ảnh → ghi chú báo "Không tìm thấy ảnh" → nhập lại (thay thế) → ảnh hiện lại; "Xóa toàn bộ" xóa ảnh. Thư viện: chặn `javascript:`, lọc, tìm, đổi trạng thái, Ctrl+K, tạo ghi chú tóm tắt (tiêu đề, đoạn trích, chủ đề), trang chủ đề liệt kê tài liệu, thùng rác và khôi phục, "Tài liệu" trong "Thêm" (điện thoại). Tự sao lưu: hộp chọn file được thay bằng **file thật trong OPFS** của trình duyệt (bộ chọn của hệ điều hành không tự động hóa được) → ghi ngay, ghi lại sau khi lưu ghi chú (đọc nội dung file), mất quyền → Hôm nay báo "tạm dừng", bấm cho phép → ghi tiếp. Nhắc sao lưu (`page.clock`): không nhắc khi mới có dữ liệu, sau 8 ngày nhắc, xuất xong hết nhắc. Mọi ca đều qua kiểm tra tự động: không vi phạm CSP, không request ra ngoài localhost (kể cả link `https://example.com/...` của tài liệu).
- **Bằng chứng:** `docs/evidence/e2e-m4.log`, `playwright-report/index.html`; ảnh đã xem bằng Read: `note-images-mobile.png`, `resources-mobile.png` (trước và sau khi sửa), `resources-desktop.png`.
- **CHƯA CHẠY / kiểm tra tay còn lại:** tự sao lưu với **hộp chọn file thật của Windows** và file trong thư mục OneDrive/Google Drive; mất quyền thật sau khi khởi động lại trình duyệt; nhập file thật > 100 MB; `navigator.storage.persist()` mới chỉ kiểm tra hiển thị trạng thái (kết quả tùy trình duyệt); code-review lần 2.

### M5 · PWA và phát hành: manifest, icon, service worker tự viết, offline, thông báo bản mới, GitHub Pages (2026-11-28)
- **Skill và nguồn:** `ai-lab-implementation` (theo vòng 7 bước, không nạp lại); `code-review` **nạp bằng Skill tool**, forked, mức medium, phạm vi các file M5; `ai-lab-verification` làm theo các bước đã nạp ở M3. Không dùng thư viện PWA (theo kế hoạch: service worker tự viết).
- **Đã làm:**
  - `public/manifest.webmanifest` (standalone, `start_url`/`scope` tương đối, lối tắt "Ghi chú mới", "Ôn tập"); icon 192/512/maskable/apple-touch tạo bằng `scripts/make-icons.mjs` (Chrome vẽ SVG thành PNG, không tải gì từ mạng; đã xem ảnh `icon-192.png`, `maskable-512.png`);
  - `tools/swTemplate.ts` + `tools/swPlugin.ts`: plugin Vite sinh `dist/sw.js` sau khi build (tải trước mọi file của bản build, phiên bản = hash nội dung + mã sw); `src/pwa/register.ts` (chỉ bản build) + `UpdatePrompt.tsx` ("Có bản mới… Tải lại");
  - CSP: `worker-src 'none'` → `'self'`, lý do ghi ở CLAUDE.md quy tắc 10; `index.html`: manifest, apple-touch-icon, `theme-color` sáng/tối, `viewport-fit=cover`; đầu trang điện thoại chừa `safe-area-inset-top`;
  - Playwright: `serviceWorkers: 'block'` mặc định, chỉ `e2e/pwa-m5.spec.ts` bật lại;
  - `.github/workflows/deploy-pages.yml`: chỉ chạy khi bấm (`workflow_dispatch`), có typecheck/lint/unit trước khi build. **Không deploy** (cần tài khoản và sự đồng ý của người dùng); README có hướng dẫn.
- **Lỗi phát hiện khi tự kiểm thử:** sau khi mất mạng, tải lại ở bản chạy tại gốc thì **trang trắng**: `index.html` lấy từ cache nhưng mọi file JS/CSS trượt cache (`net::ERR_FAILED`). Nguyên nhân (tìm bằng spec gỡ lỗi tạm, đã xóa): `vite preview` trả `Vary: Origin`, còn request module script của trang có header `Origin`, khác request lúc tải trước → so khớp cache bằng `ignoreVary: true` (cache chỉ chứa file của chính bản build, khóa theo URL). Bản chạy dưới đường dẫn con (static server không gửi `Vary`) không bị, nên chỉ ca tại gốc bắt được lỗi. Ngoài ra: plugin và mẫu sw chuyển từ `src/pwa` sang `tools/` (mã chạy trên Node thuộc `tsconfig.node.json`); phiên bản sw chưa tính mã sw → thêm vào hash.
- **Code-review M5:** 10 phát hiện (5 quan trọng, 5 nhỏ). Đã sửa cả 10.

  | # | Phát hiện | Cách sửa | Kiểm tra |
  |---|---|---|---|
  | 1 | Một tab áp dụng bản mới → sw mới xóa cache cũ và nắm quyền tab khác (còn chạy mã cũ) → tab đó không tải được trang tách gói cũ | giữ cache của phiên bản ngay trước, chỉ xóa bản cũ hơn; tìm trong mọi cache | typecheck; ca hai phiên bản thật: CHƯA CHẠY (cần build hai bản) |
  | 2 | Bấm "Tải lại" khi chưa lưu: SKIP_WAITING gửi trước, chọn ở lại thì trang hỏng | hỏi rời trang (`confirmLeaveForReload`) TRƯỚC khi gửi; đã đồng ý thì `beforeunload` không hỏi lại | unit `register.test.ts` (chọn ở lại → không gửi gì) |
  | 3 | Tải trước có thể lấy `index.html` cũ từ cache HTTP, lệch với file có hash | tải trước với `cache: 'reload'` | typecheck; E2E offline |
  | 4 | `updatefound` phát trước khi gắn listener → không báo bản mới | theo dõi luôn `registration.installing` lúc bắt đầu | unit |
  | 5 | Tab khác đã áp dụng bản mới: thông báo kẹt, bấm không làm gì | khi controller đổi mà tab này chưa áp dụng → lời mời đổi thành "tải lại" | unit |
  | 6 | Mạng chậm (không mất hẳn) → mở app trắng rất lâu | điều hướng chờ mạng tối đa 4 giây rồi dùng `index.html` đã cache | typecheck; không có ca mạng chậm (CHƯA CHẠY) |
  | 7 | Hai bản cài ở hai đường dẫn cùng tên miền (github.io) xóa cache của nhau | tên cache kèm `registration.scope` | E2E đường dẫn con: tên cache chứa `http://localhost:4175/duydev-ai-lab/` |
  | 8 | `outDir` tuyệt đối tính sai; build lỗi vẫn chạy plugin | `path.resolve`; bỏ qua khi build lỗi hoặc thiếu `index.html` | build |
  | 9 | Tên file có `$` làm hỏng `sw.js` (mẫu thay thế của `replace`) | thay bằng hàm; mã hóa URL tên file | build (không có file như vậy trong dự án) |
  | 10 | E2E chỉ chạy tại gốc, không thử đường dẫn con như GitHub Pages | ca mới: static server Node phục vụ `dist/` dưới `/duydev-ai-lab/` (cổng 4175) | E2E: manifest, scope, cache đều dưới `/duydev-ai-lab/`, offline mở được, không CSP lỗi, không request ra ngoài |

- **Kiểm tra trên mã M5 cuối cùng (28/11):**

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` | exit 0 |
  | `npm run lint` | exit 0, 0 cảnh báo |
  | `npm test` | 14 file, **157/157 đạt** (thêm `src/pwa/register.test.ts` 4 ca) |
  | `npm run build` | exit 0; chunk chính 308,74 kB (gzip 96,80 kB); 1 thẻ CSP có `worker-src 'self'`; `ai-lab-sw: sw.js phiên bản 4246606de3dc0220, tải trước 79 đường dẫn` |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (như cũ) |
  | `npx playwright test e2e/pwa-m5.spec.ts` (sau khi sửa) | 4/4 đạt (2 ca × desktop + mobile) |
  | `npm run test:e2e` toàn bộ (08:52:10 → 08:58:31, 6,3 phút) | **96/96 đạt** (48 desktop + 48 mobile), exit 0; không có ca lỗi, chạy lại hay flaky trong log |
- **E2E M5 (`e2e/pwa-m5.spec.ts`):** manifest đúng tên, `display`, `start_url`, `scope`, 3 icon PNG tải được; service worker cài, điều khiển trang sau khi tải lại; cache có `index.html`, manifest và > 5 gói JS; **mất mạng** (chứng minh bằng một request không có trong cache bị lỗi) → tải lại vẫn mở đúng ghi chú, mở được trang tách gói chưa từng mở (Tài liệu, Ôn tập), **ghi chú mới vẫn lưu được**; bản dưới đường dẫn con như trên.
- **Bằng chứng:** `docs/evidence/e2e-m5.log`, `playwright-report/index.html`, ảnh `offline-mobile.png` (đã xem: app mở khi mất mạng, toast "Đã lưu ghi chú."), `public/icons/*.png` (đã xem).
- **CHƯA CHẠY / kiểm tra tay còn lại:** cài PWA thật từ `localhost:4173` rồi tắt server và mở từ biểu tượng (E2E chỉ giả lập mất mạng trong cùng trình duyệt); thông báo "Có bản mới" với hai bản build thật (logic có unit test, chưa có E2E); mạng chậm (#6); iOS/Safari; **đưa lên GitHub Pages: chưa làm, chờ người dùng đồng ý và cung cấp tài khoản**.
- **M6 (đồng bộ và AI phía server): KHÔNG bắt đầu.** Theo kế hoạch đã duyệt, chỉ bắt đầu khi người dùng chọn nơi host, cung cấp API key và hạn mức chi phí.

### Phát hành · GitHub (2026-11-28)
- **Theo yêu cầu của người dùng:** "Đưa lên github cho tôi" rồi "Chuyển repo sang công khai và bật GitHub Pages cho tôi". Không dùng skill nào; đăng nhập bằng thông tin GitHub mà Git Credential Manager đã lưu (tài khoản `Duybeo2003`, quyền `repo`, `workflow`; máy chưa có GitHub CLI). Token không in ra.
- **Đã làm:**
  - `git init` (nhánh `main`), danh tính commit chỉ cho repo này: `Duybeo2003` + email noreply của GitHub; thêm `.gitattributes` (LF); trước khi đẩy đã rà: không có file bí mật, API key hay email;
  - tạo repo riêng tư `Duybeo2003/duydev-ai-learning-lab`, đẩy commit `8ba25ab` (260 file); SHA trên GitHub khớp bản trên máy;
  - chuyển repo sang **công khai**; bật Pages với nguồn GitHub Actions; chạy workflow `deploy-pages.yml` (run #1: build thành công, deploy thành công).
- **Kiểm tra website thật** https://duybeo2003.github.io/duydev-ai-learning-lab/ bằng Chrome (script kiểm tra tạm, máy tính 1280×800 + điện thoại Pixel 7): HTTP 200; trang Hôm nay hiển thị; có CSP; **ghi được** (HTTPS có Web Locks, không rơi vào chế độ chỉ đọc); service worker scope đúng đường dẫn con và điều khiển trang; manifest đúng; mất mạng vẫn mở được cả trang tách gói; không vi phạm CSP, không request ra ngoài `duybeo2003.github.io`, không lỗi JS. Cả hai cấu hình: 11/11 mục đạt. Ảnh `live-pages-desktop.png`, `live-pages-mobile.png` (đã xem bản điện thoại).
- **CHƯA CHẠY:** cài thật lên điện thoại (Thêm vào màn hình chính) — cần người dùng làm trên máy của mình.

### M6 · Đồng bộ giữa các máy (Cloudflare Workers + D1, gói miễn phí); AI phía server chưa làm (2026-11-28)
- **Đối chiếu trạng thái khi làm tiếp (phiên mới):** thư mục giờ là Git repo; `git status`: 29 file sửa + 14 mục mới, đều là việc M6 đang dở (máy chủ `server/`, mã đồng bộ, test, CLAUDE.md, README, ảnh chụp). Giữ nguyên tất cả. Lượt E2E toàn bộ chạy nền ở phiên trước đã xong trước khi phiên kết thúc (log đầy đủ trong `docs/evidence/e2e-m6.log`, exit 0); mọi file mã được sửa lần cuối trước lúc lượt đó bắt đầu (10:22:51). Chạy lại typecheck, lint, unit trên mã hiện tại: đạt.
- **Quyết định của người dùng** (hỏi bằng AskUserQuestion): nơi host Cloudflare Workers + D1; đăng nhập bằng mã đồng bộ cá nhân; model Claude Opus 5.5; hạn mức chi phí: "tôi muốn dùng miễn phí". Claude API không có gói miễn phí → **chỉ làm đồng bộ (miễn phí)**, AI phía server chưa làm, ứng dụng vẫn "Chưa kết nối AI".
- **Skill và nguồn:**
  - `claude-api`: **nạp bằng Skill tool** khi bắt đầu M6 (theo kế hoạch); **đã áp dụng** cho việc chọn model và ước tính chi phí đưa vào câu hỏi (bảng giá Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0,10/$0,50 mỗi 1 triệu token). **Chưa áp dụng vào mã** vì phần AI không làm;
  - `ai-lab-implementation`: theo vòng 7 bước (không nạp lại);
  - `code-review`: **nạp bằng Skill tool**, forked, mức medium, phạm vi máy chủ + mã đồng bộ + CSP + E2E;
  - `ai-lab-verification`: làm theo các bước đã nạp ở M3 (không nạp lại);
  - đọc tài liệu Cloudflare bằng WebFetch: giới hạn Workers gói miễn phí (10 ms CPU, 100.000 request/ngày, 50 subrequest), D1 (500 MB/cơ sở dữ liệu, 2 MB/dòng, 100 tham số/câu, 50 truy vấn/lần gọi), `batch()` là giao dịch tuần tự, BLOB đọc ra là mảng số.
- **Đã làm:**
  - `server/`: Worker (`src/handler.ts`: `/v1/status`, `/v1/pull` theo trang, `/v1/push` theo lô với rev tăng trong cùng giao dịch, `/v1/assets` chia mảnh; xác thực Bearer so SHA-256 không lộ thời gian; CORS chỉ cho origin được phép), schema D1, `wrangler.jsonc`; `testing/sqliteD1.ts` (D1 giả lập bằng `node:sqlite`, `batch` là giao dịch);
  - app: `storage/syncMerge.ts` (hàm thuần), `storage/syncClient.ts` (kéo → áp dụng qua `run`/`commit()` → đẩy theo lô ≤ 100 mục/512 KB → ảnh), lệnh reducer `sync/apply`, `features/data/syncState.ts` (tự đồng bộ: khi mở app, sau mỗi lần lưu 4 giây, khi có mạng lại, 5 phút một lần), `SyncPanel.tsx` (kết nối, chọn "dùng dữ liệu máy chủ"/"gộp", hỏi trước khi xóa nhiều, ngắt kết nối);
  - CSP: `connect-src` thêm đúng origin `VITE_SYNC_URL` lúc build (ghi lý do ở CLAUDE.md quy tắc 10); workflow GitHub Pages đọc biến repo `VITE_SYNC_URL`, Node 24; E2E build với `http://localhost:4176`.
- **Lỗi phát hiện khi tự kiểm thử (trước code-review):** máy chủ hiểu sai mốc kéo (`since=N` với `after` rỗng vẫn trả bản ghi của rev N) → unit test máy chủ bắt được, sửa điều kiện SQL; kiểu `Response(Uint8Array)` không hợp lệ với lib DOM; lỗi ở chính bài test tích hợp: đồng hồ thật (03:19Z) sớm hơn dữ liệu giả (08:00Z) nên bản ghi xóa "cũ hơn" và bị máy chủ từ chối đúng quy tắc → dùng đồng hồ giả tăng dần (và ghi vào README: đồng hồ các máy cần đúng giờ); kỳ vọng sai số mục đẩy (ghi chú + dòng hoạt động); ghi chú thử vượt giới hạn schema; file test tích hợp cần kiểu Node → tách `*.int.test.ts` + `tsconfig.int.json`.
- **Code-review M6:** 10 phát hiện (9 quan trọng, 1 nhỏ). Đã sửa cả 10.

  | # | Phát hiện | Cách sửa | Kiểm tra |
  |---|---|---|---|
  | 1 | Kéo đọc bản ghi rồi mới đọc rev → lần đẩy chen giữa bị bỏ sót vĩnh viễn | chụp rev trước, chỉ đọc bản ghi rev ≤ mốc | int test: chen một lần đẩy ngay trước câu SELECT → lần kéo sau nhận đủ |
  | 2 | Ngắt kết nối/tắt tự đồng bộ trong lúc đang đồng bộ bị lần đồng bộ dở ghi đè (giữ lại mã đã quên) | ghi thiết lập dưới khóa `duydev-ai-lab:sync`, đọc lại và chỉ ghi khi vẫn là kết nối đó; `updateSyncConfig` cho giao diện | int test #2 |
  | 3 | "Dùng dữ liệu máy chủ" xóa luôn nội dung minh họa (trái lời hộp thoại) | giữ mục `isSample` khi thay | unit + int test #1 |
  | 4 | Ngưỡng hỏi trước khi xóa tính cả khóa hoạt động (tăng mãi) → "Xóa toàn bộ" lan đi không hỏi | chỉ tính mục xóa được; dọn khóa hoạt động đã bị cắt | int test #4 (1000 khóa hoạt động vẫn hỏi; đồng ý thì máy mới không còn chủ đề) |
  | 5 | Lỗi ở lần đồng bộ đầu làm mất lựa chọn "dùng dữ liệu máy chủ" | lưu `pendingMode`, chỉ xóa khi kéo và áp dụng xong | int test #5 (mất mạng rồi có mạng lại) |
  | 6 | Đo kích thước theo nội dung chứ không theo JSON gửi đi → 413 lặp mãi | đo `JSON.stringify(bản ghi)` | int test #6 (ghi chú nhiều `"`/xuống dòng bị bỏ qua và báo, phần còn lại vẫn đồng bộ) |
  | 7 | Cùng thời điểm sửa, khác nội dung → đẩy qua đẩy lại mãi; gỡ liên kết không đổi `updatedAt` | phân xử chung hai phía (JSON lớn hơn thắng); gỡ liên kết thì cập nhật `updatedAt` | int test #7 (hai máy ra cùng bản, lần sau đẩy 0) |
  | 8 | Thứ tự chủ đề vừa đổi chưa gửi bị thứ tự từ máy chủ ghi đè | không áp dụng thứ tự từ máy chủ khi thứ tự máy này đã đổi | int test #8 |
  | 9 | Máy chủ bị tạo lại (rev về 0) → máy không đẩy lại dữ liệu | rev máy chủ nhỏ hơn mốc → đọc lại từ đầu, quên bản đồ hash | int test #9 |
  | 10 | CLAUDE.md chưa ghi lý do nới `connect-src`, kiến trúc chưa cập nhật | cập nhật Phạm vi, Kiến trúc (sau M6), quy tắc 1, 8, 10 | đọc lại CLAUDE.md (bản reviewer thấy là bản cũ đầu phiên; file thật đã ở M5 và nay ở M6) |

- **Kiểm tra trên mã M6 cuối cùng:**

  | Lệnh | Kết quả |
  |---|---|
  | `npm run typecheck` | exit 0 (thêm `tsconfig.int.json`; `server/` thuộc `tsconfig.node.json`) |
  | `npm run lint` | exit 0, 0 cảnh báo |
  | `npm test` | 17 file, **177/177 đạt** (thêm máy chủ 5, `syncMerge.test.ts` 6, `syncClient.int.test.ts` 9) |
  | `npm run build` | exit 0; có `VITE_SYNC_URL=https://…workers.dev` → `connect-src 'self' https://…workers.dev`; không có → `connect-src 'self'`; chunk chính 317,40 kB |
  | `npm run validate:skills` | 0 lỗi, 2 cảnh báo (như cũ) |
  | `npx playwright test e2e/sync-m6.spec.ts` | 2/2 đạt (desktop + mobile) |
  | `npm run test:e2e` toàn bộ (10:22:51 → 10:29:40, 6,8 phút) | **98/98 đạt** (49 desktop + 49 mobile), exit 0; không có ca lỗi, chạy lại hay flaky trong log |
- **E2E M6 (`e2e/sync-m6.spec.ts`):** máy chủ đồng bộ là chính handler của Worker chạy trên Node + SQLite ở cổng 4176 (không gọi dịch vụ ngoài); máy A và B là hai bối cảnh trình duyệt có kho riêng. Sai mã → "Mã đồng bộ không đúng."; A kết nối (máy chủ trống) → đẩy toàn bộ kèm 1 ảnh; B kết nối → chọn "Dùng dữ liệu trên máy chủ" → có đúng 12 chủ đề (không trùng), có ghi chú của A, ảnh hiện từ `blob:`; B sửa → tự đồng bộ (kiểm tra trên máy chủ) → A "Đồng bộ ngay" nhận bản sửa; A chuyển ghi chú vào thùng rác → B nhận (ghi chú nằm trong thùng rác, khôi phục được).
- **Bằng chứng:** `docs/evidence/e2e-m6.log`, `playwright-report/index.html`; ảnh đã xem: `sync-panel-mobile.png`; ảnh khác: `sync-device-b-*.png`, `sync-panel-desktop.png`, `page-data-*.png`.
- **CHƯA CHẠY:** **đưa máy chủ lên Cloudflare** (`wrangler whoami`: chưa đăng nhập — cần tài khoản Cloudflare của người dùng và đăng nhập trên trình duyệt) và thử đồng bộ thật giữa máy tính và điện thoại; đặt biến `VITE_SYNC_URL` và build lại GitHub Pages; AI phía server (người dùng chọn miễn phí); xử lý lệch đồng hồ giữa các máy (mới ghi trong README); E2E nhiều tab cùng đồng bộ (khóa `duydev-ai-lab:sync` có trong mã, chưa có ca riêng); code-review lần 2.
