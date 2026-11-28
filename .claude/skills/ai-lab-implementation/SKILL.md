---
name: ai-lab-implementation
description: Quy trình triển khai từng chức năng cho dự án Duy Dev — AI Learning Lab (React, lưu localStorage). Dùng khi thêm, sửa hoặc sửa lỗi màn hình, logic dữ liệu, lưu trữ, nhập/xuất hay liên kết giữa chủ đề, bài học, skill, workflow trong dự án này, kể cả khi người dùng chỉ nói "làm tiếp F5" hay "sửa trang skill".
---

# Triển khai chức năng: AI Learning Lab

Đây là skill riêng của dự án, không phải skill mặc định của Anthropic.

Mục tiêu: mỗi chức năng được làm trọn (giao diện, logic, lưu trữ, kiểm tra) mà không vi phạm các quy tắc dữ liệu. Vi phạm các quy tắc này sẽ khiến người dùng mất bài học hoặc thấy số liệu sai. Website là sổ học tập thật của người dùng, nên một lỗi ghi đè dữ liệu nặng hơn nhiều so với một nút xấu.

## Đầu vào cần đọc
1. `CLAUDE.md`: phạm vi MVP, kiến trúc, quy tắc dữ liệu, lệnh kiểm tra.
2. `docs/mvp-plan.md`:
   - mục 13 (bảng F0–F11) để biết chức năng đang làm;
   - mục 14 để lấy tiêu chí đạt;
   - mục 5–7b khi đụng tới dữ liệu.
3. Mã liên quan, đọc trước khi viết:
   - `src/domain/types.ts`;
   - `src/state/reducer.ts`, `src/state/actions.ts`;
   - `src/storage/commit.ts`;
   - `src/features/<mục>/`.
4. Phần cuối của `docs/skill-usage.md`, để tiếp tục đúng chỗ đang dở.

## Các bước
Làm theo đúng thứ tự. Không gộp bước 5–7 vào cuối dự án, vì lỗi phát hiện muộn sẽ lan sang nhiều màn hình.

1. **Nêu yêu cầu và tiêu chí đạt.** Viết 3–6 gạch đầu dòng kiểm chứng được, lấy từ mục 14. Ví dụ: "xóa chủ đề → bài học gắn chủ đề hiện 'Chưa phân loại', nội dung giữ nguyên".
2. **Chọn skill phù hợp**, theo bảng trong `CLAUDE.md`.
   - Nạp bằng Skill tool nếu có.
   - Nếu chỉ đọc được file (ví dụ `frontend-design` chưa cài) thì ghi đúng là "đã đọc file".
   - Không ghi "đã dùng" khi chưa áp dụng vào việc cụ thể.
3. **Đọc mã liên quan** và tái sử dụng những gì đã có: `components/ui`, `useEntityEditor`, `formatters`, `stableStringify`.
4. **Triển khai** theo các quy tắc bắt buộc bên dưới.
5. **Kiểm tra ngay:**
   - chạy `npm run typecheck` và `npm test`;
   - logic mới phải có unit test;
   - phần chạy trên trình duyệt thì chuyển sang skill `ai-lab-verification`.
6. **Sửa lỗi và kiểm tra lại** đúng phần bị ảnh hưởng. Nếu sửa lớp dữ liệu, chạy lại toàn bộ `npm test`.
7. **Ghi nhật ký** vào `docs/skill-usage.md` theo mẫu bên dưới, rồi mới chuyển sang chức năng tiếp theo.

## Quy tắc bắt buộc, và lý do
- **Mọi thao tác ghi đi qua `commit()`** (`src/storage/commit.ts`).
  - Hàm này giữ khóa Web Locks `duydev-ai-lab:write`. Trong khóa: đọc bản mới nhất, kiểm tra xung đột, chạy reducer, ghi `meta.revision + 1`, đọc lại để xác nhận.
  - Lý do: hai tab cùng mở là chuyện thường. Nếu ghi bản cũ trong bộ nhớ, tab này sẽ xóa mất bài học của tab kia.
- **Hộp thoại nằm ngoài khóa.**
  - Khi có xung đột, giải phóng khóa rồi mới hỏi người dùng.
  - Lựa chọn "Ghi đè" là một lệnh mới, có guard là bản chụp người dùng vừa thấy. Nếu dữ liệu đổi tiếp thì báo xung đột mới.
- **So sánh bằng bản chụp** (`stableStringify` của đối tượng lúc bắt đầu sửa), không chỉ dựa vào `updatedAt`. Hai lần sửa có thể cùng một mốc thời gian.
- **Chỉ báo "Đã lưu" khi `commit` trả về `ok: true`.**
  - Khi lỗi: giữ nguyên bản đang soạn, hiện lỗi cụ thể bằng tiếng Việt.
  - Thao tác nhanh (ghim, đổi trạng thái, sắp xếp) chỉ đổi giao diện sau khi ghi thành công.
- **Reducer thuần.** Id, thời gian và sự kiện hoạt động được tạo trong `actions.ts`. Thao tác không hợp lệ thì reducer ném `DomainError`. Nhờ vậy dễ test và chạy đúng với React StrictMode.
- **Xóa luôn xử lý liên kết:**
  - xóa skill thì gỡ khỏi `note.skillIds` và `step.skillIds`, giữ nguyên mọi nội dung khác;
  - xóa chủ đề thì `topicId = null`;
  - xóa ví dụ thì `exampleId = null`;
  - hộp thoại xác nhận nêu số liên kết bị ảnh hưởng.
- **Kiểm chứng skill:**
  - chỉ có hai cách đặt `verified`: người dùng chọn một lần thử `with_skill` + `success` trên bản nội dung hiện tại, hoặc bấm nút kiểm chứng trên một lần thử;
  - đổi `instructions` thì dùng `applyInstructionsChange` (`src/domain/skillRules.ts`);
  - không bao giờ tự suy ra trạng thái đã kiểm chứng.
- **Số liệu chỉ tính dữ liệu thật** (`isSample = false`). Tiến độ là x/N, với N là tổng số chủ đề hiện có; khi N = 0 thì hiện trạng thái trống.
- **Không tạo kết quả AI giả hay lịch sử chạy giả.** Bước AI hiện "Chưa kết nối AI". Không thêm nút "Chạy skill" hoặc "Chạy workflow".
- **Nội dung người dùng:**
  - render Markdown bằng `MarkdownView`, có lọc URL và chặn ảnh ngoài;
  - link tự dựng thì dùng `toSafeHref`;
  - không dùng `dangerouslySetInnerHTML`.
- **Giao diện:**
  - tiếng Việt, giữ thuật ngữ tiếng Anh thông dụng;
  - có trạng thái trống kèm hành động;
  - dùng được ở 390px, không tràn ngang;
  - nút nào cũng phải có chức năng thật.

## Đầu ra
- Mã nguồn và unit test của chức năng.
- Một mục nhật ký trong `docs/skill-usage.md`.
- Báo cáo ngắn cho người dùng: đã xong gì, kiểm tra gì kèm kết quả, còn gì "CHƯA CHẠY".

Mẫu nhật ký:
```markdown
### 2026-11-25 · F5 Sổ tay: trình soạn và xung đột
- Skill và nguồn: ai-lab-implementation (.claude/skills), frontend-design (đọc file từ cache marketplace)
- Cách nạp/đọc: Skill tool / Read
- Đã áp dụng: …
- Tệp hoặc chức năng: src/features/notes/NoteEditorPage.tsx, …
- Kiểm tra: `npm test` → 58/58 đạt; `npm run test:e2e -- --grep "Sổ tay"` → 4/4 đạt
- Bằng chứng: docs/evidence/screenshots/notes-mobile.png
```

## Cách kiểm tra kết quả
- Từng tiêu chí ở bước 1 có bằng chứng: test tự động, hoặc ảnh chụp kèm mô tả.
- `npm run typecheck` và `npm test` thoát với mã 0. Con số trong nhật ký lấy từ đầu ra thật của lệnh.
- Nếu có đổi dữ liệu: dùng `rg "setItem\(" src`; mọi lệnh ghi phải nằm trong `src/storage/` (commit, localStore, draft).

## Khi thiếu thông tin hoặc công cụ
- Thiếu thông tin nhưng không ảnh hưởng phạm vi hay dữ liệu người dùng: chọn phương án đơn giản nhất phù hợp với kế hoạch, ghi giả định vào nhật ký.
- Thông tin thiếu có thể đổi phạm vi hoặc làm mất dữ liệu: dừng và hỏi người dùng.
- Thiếu skill: ghi "thiếu" trong nhật ký, chọn cách tương đương. Ví dụ đọc file SKILL.md trong cache marketplace, hoặc dùng Playwright thay `webapp-testing`.
- Thiếu công cụ (Python, Chrome…): ghi "CHƯA CHẠY — <lý do>" và dùng phương án thay thế nếu có (script Node, `PW_CHANNEL=msedge`). Không ghi là đã chạy.
