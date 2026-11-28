# Duy Dev — AI Learning Lab

Phần mềm ghi chú học tập dùng hằng ngày, để học AI, AI Automation và Claude Skills: ghi chú, lộ trình, ôn tập, tài liệu, skills, workflow.

Kế hoạch:
- `docs/mvp-plan.md`: MVP đã nghiệm thu (F0–F11).
- `docs/redesign-plan.md`: **nâng cấp toàn diện, đã duyệt ngày 2026-11-27**, chia thành các mốc M0–M6. Đọc file này trước khi đổi phạm vi hoặc kiến trúc.

Khi mã chưa theo kịp kế hoạch, phần "Kiến trúc" và "Quy tắc dữ liệu" dưới đây mô tả **mã đang có**. Mỗi mốc xong thì cập nhật lại các phần đó.

## Phạm vi
- Chạy hoàn toàn trong trình duyệt, giao diện tiếng Việt, dùng được trên điện thoại. Mốc M5 thêm khả năng cài thành ứng dụng (PWA) và chạy offline.
- Mốc M0–M5 không có backend. Đồng bộ giữa các máy và AI phía server là mốc M6, chỉ bắt đầu khi người dùng chọn nơi host, cung cấp API key và hạn mức chi phí.
- Không chạy skill hay workflow. Không thêm nút "Chạy skill" hoặc "Chạy workflow".
- Không tạo kết quả AI giả hay lịch sử chạy giả. Lần thử, lần chạy, phiên học và kết quả ôn tập chỉ là bản ghi do người dùng tạo bằng thao tác của mình.
- Không tự gửi request ra ngoài, kể cả để lấy tiêu đề hay ảnh của một URL.
- Nội dung minh họa (`isSample`) không được tính vào số liệu hay hoạt động.
- File xuất JSON là bản sao lưu website (`kind: "website-backup"`), không phải gói skill.
- Ngoài `docs/redesign-plan.md` không mở rộng thêm phạm vi. Ý tưởng mới ghi vào mục "Bước tiếp theo" của README.

## Kiến trúc (mã đang có, sau mốc M5)
- `src/domain/`: kiểu dữ liệu (schemaVersion 3) và quy tắc nghiệp vụ, đều là hàm thuần có unit test:
  - `types`, `seed`, `stats`, `search`, `skillRules`, `hash`, `safeUrl`, `trash` (thùng rác), `templates` (mẫu ghi chú);
  - `textEdit` (phép sửa văn bản của trình soạn: bọc, tiền tố dòng, tiếp danh sách, lệnh `/` và `[[`), `links` (liên kết giữa ghi chú, backlinks), `exportMd` (ghi chú → `.md` có frontmatter);
  - học hằng ngày (M3): `dates` (ngày địa phương), `review` (lịch ôn 1/3/7/14/30 ngày, ghi chú và thẻ đến hạn, câu hỏi còn mở, hàng ôn đi cùng trạng thái "Cần ôn lại"), `cards` (thẻ từ dòng `Câu hỏi :: Trả lời`, mã = hash câu hỏi), `sessions` (phiên học), `streak` (thống kê theo ngày, chuỗi ngày, lịch nhiệt 12 tuần), `journal` (nhật ký, mỗi ngày một bản);
  - nội dung (M4): `library` (thư viện tài liệu, ghi chú từ tài liệu, nhắc sao lưu, tham chiếu ảnh `asset:<id>`).
- `src/storage/`: lớp lưu trữ:
  - `idbStore`: kho IndexedDB `duydev-ai-lab` (mỗi loại dữ liệu một object store; store `meta` giữ revision và thứ tự id; store `backups` giữ bản gốc của dữ liệu hỏng; store `assets` giữ ảnh trong ghi chú);
  - `commit`: đường ghi duy nhất, cùng `bootstrap` và `resetUnreadable`;
  - `schema` (zod v3, giữ v2 và v1 để chuyển đổi), `migrations` (v1 → v2 → v3), `backup` (xuất, nhập, hợp nhất);
  - `assetsIo` (ảnh ↔ data URL, sao lưu kèm ảnh), `autoBackup` (tự sao lưu vào file bằng File System Access API);
  - `localStore`: chỉ ĐỌC dữ liệu localStorage thời trước để chuyển sang IndexedDB; `draft` (bản nháp trong sessionStorage); `prefs` (tùy chọn của thiết bị: sáng/tối, tự lưu).
- `src/state/`: `reducer` (thuần, ném `DomainError` khi thao tác không hợp lệ), `actions` (tạo id, thời gian, sự kiện hoạt động), `AppDataProvider` (báo thay đổi giữa các tab bằng `BroadcastChannel`).
- `src/features/*`: mỗi mục một trang (`today`, `notes`, `review`, `roadmap` gồm `TopicPage` `#/roadmap/<id>`, `skills`, `workflows`, `trash`, `data`, `capture`); `resources` (thư viện tài liệu `#/resources`); `sessions` (bắt đầu/dừng, đồng hồ trên thanh điều hướng, thêm/sửa/xóa tay); `shared/useToday` (ngày hôm nay, tự đổi khi qua nửa đêm); `data/autoBackupState` (bộ chạy tự sao lưu), `data/BackupReminder` (nhắc sao lưu trên Hôm nay).
- `src/components/`: `layout/AppShell` (thanh bên trái, tab dưới, phím tắt toàn cục), `layout/CommandPalette` (Ctrl+K), `editor/MarkdownEditor` (trình soạn ghi chú), `ui/`, `markdown/`.
- `src/pwa/`: `register` (đăng ký service worker ở bản build, báo bản mới, chỉ đổi khi người dùng bấm "Tải lại"), `UpdatePrompt`.
- `tools/`: `swTemplate` (mã service worker tự viết) và `swPlugin` (plugin Vite sinh `dist/sw.js` sau khi build: tải trước mọi file của bản build, phiên bản = hash nội dung). `public/manifest.webmanifest`, `public/icons/` (tạo bằng `scripts/make-icons.mjs`). `.github/workflows/deploy-pages.yml`: GitHub Pages, chỉ chạy khi người dùng bấm.
- `src/router/`: định tuyến bằng hash theo trang; `editorKeys` giữ nguyên trình soạn "Ghi chú mới" khi URL đổi sang `/edit` sau lần tự lưu đầu.
- **Tự lưu ghi chú** (`NoteEditorPage`): sau 1,5 giây ngừng gõ, qua `commit()` với guard là bản chụp lần lưu trước. Gặp xung đột hoặc bị xóa ở tab khác thì tạm dừng, chờ người dùng bấm Lưu (đi qua `saveFlow`). Một lần lưu tại một thời điểm; lần bị xếp hàng chạy lại sau khi React vẽ lại. Không tự thử lại nội dung vừa lưu lỗi. E2E mặc định TẮT tự lưu (`e2e/helpers.ts`); ca kiểm tra tự lưu bật lại bằng `enableAutosave`.

## Quy tắc dữ liệu
1. **Mọi thao tác ghi đều đi qua `commit()`** trong `src/storage/commit.ts`, dùng Web Locks `duydev-ai-lab:write` (exclusive). Trong khóa, làm theo thứ tự:
   1. đọc `meta` trong IndexedDB; nếu bộ nhớ đệm của tab đúng revision đó thì dùng lại, không thì đọc toàn bộ và kiểm tra schema;
   2. kiểm tra xung đột;
   3. chạy reducer, kiểm tra schema bản mới;
   4. ghi phần thay đổi cùng `meta.revision + 1` trong **một** giao dịch (`durability: 'strict'`), chỉ khi revision trong DB vẫn bằng revision đã đọc;
   5. đọc lại để xác nhận;
   6. báo các tab khác qua `BroadcastChannel`.

   IndexedDB nhất quán giữa các tab, nên không còn cơ chế chờ localStorage bắt kịp như thời MVP (mốc revision cũ đã bỏ).

   Không ghi ngoài khóa. Thiếu Web Locks hoặc IndexedDB thì chuyển sang chế độ chỉ đọc; không có chế độ ghi không được bảo vệ.

   **Ảnh (M4)** nằm ở store `assets`, ghi qua `commitAssets` / xóa qua `commitDeleteAssets`, dưới CÙNG khóa `duydev-ai-lab:write`, trong giao dịch strict, đọc lại để xác nhận; ảnh không làm đổi revision. Ghi chú chỉ được chèn `asset:<id>` sau khi ghi ảnh trả về ok; nhập sao lưu ghi ảnh TRƯỚC dữ liệu. Xóa ghi chú không tự xóa ảnh (để khôi phục nguyên vẹn); "Xóa toàn bộ" xóa mọi ảnh, "Dọn ảnh không còn dùng" xóa ảnh không ghi chú nào (kể cả thùng rác) nhắc tới.

   **Ngoại lệ đã cân nhắc:** thiết lập tự sao lưu của thiết bị (store `meta`, khóa `device:autoBackup`, giữ handle của file) không đi qua `commit()`: nó không phải dữ liệu học, không đổi revision, và mọi thao tác trên nó (chọn file, tắt, ghi file) chạy dưới khóa riêng `duydev-ai-lab:auto-backup` vì ghi file có thể mất vài giây, không được chặn việc lưu ghi chú. Mỗi lựa chọn file có id riêng; lần ghi dở chỉ cập nhật bản ghi nếu id chưa đổi.
2. Hộp thoại xung đột hiện **ngoài** khóa. Lựa chọn "Ghi đè" tạo lệnh mới, kiểm tra lại với bản người dùng đã thấy.
3. So sánh đối tượng bằng `stableStringify` (bản chụp lúc bắt đầu sửa), không chỉ dựa vào `updatedAt`.
4. Thông báo "Đã lưu" chỉ hiện sau khi `commit` trả về `ok: true`. Khi lỗi, giữ nguyên nội dung đang soạn.
5. Không bao giờ tự ghi đè dữ liệu hỏng hoặc dữ liệu từ phiên bản mới hơn. Bản gốc được chép sang store `backups`. Dữ liệu localStorage thời trước được chuyển sang IndexedDB nhưng **giữ nguyên** trong localStorage (không xóa, không sửa).
6. **Kiểm chứng skill:**
   - `status = 'verified'` khi và chỉ khi `verifiedRunId` trỏ tới lần thử `with_skill`, kết quả `success`, trên `currentRevisionId`;
   - đổi `instructions` thì tạo bản nội dung mới nếu bản hiện tại đã có lần thử, và mất kiểm chứng;
   - ứng dụng không bao giờ tự đặt trạng thái "Đã kiểm chứng".
7. **Xóa phải xử lý liên kết:**
   - ghi chú, tài liệu, skill, workflow có thùng rác (`deletedAt`): chuyển vào thùng rác thì GIỮ liên kết để khôi phục nguyên vẹn; ứng dụng không bao giờ tự xóa vĩnh viễn;
   - xóa vĩnh viễn skill thì gỡ id khỏi `note.skillIds` và `step.skillIds`; xóa vĩnh viễn ghi chú thì gỡ trạng thái thẻ ôn của nó;
   - mục trong thùng rác không hiện trong danh sách, bộ lọc hay số liệu;
   - xóa chủ đề thì đặt `topicId = null` (ghi chú, skill, workflow, tài liệu, phiên học);
   - xóa ví dụ thì đặt `exampleId = null`.
8. Tiến độ chủ đề là x/N, với N là tổng số chủ đề hiện có; khi N = 0 thì hiện trạng thái trống.
   Dữ liệu học hằng ngày (M3) cũng theo nguyên tắc chỉ tính dữ liệu thật:
   - phiên học do người dùng bấm hoặc tự thêm; mỗi lúc chỉ một phiên chạy; một phiên ghi tối đa 24 giờ; phiên dưới 1 phút không tính và không ghi hoạt động; phiên "đang chạy" trong file sao lưu bị bỏ khi nhập hoặc hợp nhất;
   - kết quả ôn chỉ ghi khi người dùng bấm. Số lần ôn đếm trong `meta.reviewsByDay` (giữ 400 ngày), không lấy từ nhật ký hoạt động vì nhật ký bị cắt ở 300 dòng; ôn thẻ không ghi dòng hoạt động;
   - mỗi ngày nhiều nhất một nhật ký (không tính nhật ký mẫu). Chỉ kiểm tra khi có nhật ký mới cho ngày đó (tạo, đổi ngày, khôi phục), để bản trùng có sẵn sau khi hợp nhất vẫn sửa được;
   - hoàn thành mọi việc trong checklist chỉ GỢI Ý đánh dấu chủ đề hoàn thành, không tự đổi trạng thái.
9. Nội dung người dùng: không hiển thị HTML thô, link chỉ cho `http`/`https`/`mailto`/`#`, ảnh ngoài không tự tải. Ảnh trong kho (`asset:<id>`) hiển thị bằng URL `blob:` cục bộ (CSP `img-src` đã có `blob:`). Ảnh dán vào được nén ngay trên máy (cạnh dài ≤ 1600px, WebP; GIF giữ nguyên). Thư viện tài liệu không tự tải tiêu đề hay ảnh từ link. Xem `src/domain/safeUrl.ts` và mục 7b của kế hoạch.
10. CSP chỉ chèn khi build (`vite.config.ts`). Chỉ nới MỘT chỉ thị: `worker-src 'none'` → `'self'` (M5). Lý do: service worker cùng nguồn (`sw.js`) là cách duy nhất để cài thành ứng dụng và mở được khi offline; nó chỉ phục vụ file cùng nguồn của bản build, không gửi request ra ngoài. `manifest-src 'self'` đã có từ trước. Hai thiết lập để giữ CSP chặt:
    - `build.assetsInlineLimit: 0`: không nhúng font thành `data:`;
    - `z.config({ jitless: true })` trong `src/storage/schema.ts`: zod không dùng `new Function`.

    Nếu nới chỉ thị nào thì ghi lý do vào đây.
11. Trên Windows, chạy unit test qua `npm test` (dùng `scripts/vitest.mjs`). Gọi `npx vitest` trực tiếp từ thư mục `g:\` viết thường sẽ lỗi `reading 'config'`, vì Vitest nạp hai bản module.

## Lệnh kiểm tra
| Lệnh | Mục đích |
|---|---|
| `npm run typecheck` | `tsc -b` cho mã ứng dụng, cấu hình và E2E |
| `npm run lint` | oxlint |
| `npm test` | Vitest: logic thuần (domain, storage, state) |
| `npm run build` | Typecheck và build bản production (có CSP) |
| `npm run test:e2e` | Playwright trên Chrome đã cài (`channel: 'chrome'`). Tự build và chạy preview ở cổng 4173. Có 2 project: desktop và mobile. Service worker bị chặn theo mặc định (`serviceWorkers: 'block'`); chỉ `e2e/pwa-m5.spec.ts` bật lại |
| `npm run validate:skills` | Kiểm tra frontmatter của các skill dự án theo đặc tả Agent Skills |

## Skills của dự án
| Khi nào | Skill |
|---|---|
| Triển khai hoặc sửa một chức năng | `ai-lab-implementation` (`.claude/skills/`) |
| Kiểm tra trước khi báo xong | `ai-lab-verification` (`.claude/skills/`) |
| UI mới hoặc thay đổi lớn | `frontend-design`. Plugin chưa cài, nên đọc file trong `~/.claude/plugins/marketplaces/claude-plugins-official/plugins/frontend-design/skills/frontend-design/SKILL.md` |
| Ô số liệu, thanh tiến độ | `dataviz` |
| Chạy và xem app | `run`, Playwright |
| Rà lỗi trước khi bàn giao | `code-review` |
| Tạo hoặc sửa skill dự án | `skill-creator` |

`webapp-testing` không có trong môi trường. Dùng Playwright (`npm run test:e2e`) để thay.

Mỗi lần nạp, đọc hoặc áp dụng skill, ghi vào `docs/skill-usage.md`. Ba trạng thái **có sẵn**, **đã nạp/đọc** và **đã áp dụng** phải tách riêng. Không ghi "đã dùng" khi chưa áp dụng.

## Điều kiện được báo hoàn thành
- Đã chạy các lệnh liên quan tới phần thay đổi và ghi kết quả thật (số test đạt/lỗi) vào `docs/skill-usage.md`.
- Với thay đổi giao diện: E2E hoặc ảnh chụp cho cả máy tính và điện thoại, lưu ở `docs/evidence/`.
- Mục nào không chạy được thì ghi **"CHƯA CHẠY"** kèm lý do. Không thay kết quả chạy thật bằng nhận xét "mã có vẻ đúng".
