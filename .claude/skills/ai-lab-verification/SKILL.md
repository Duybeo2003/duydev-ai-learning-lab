---
name: ai-lab-verification
description: Quy trình kiểm tra và nghiệm thu cho dự án Duy Dev — AI Learning Lab. Chạy typecheck, lint, unit test, build và E2E theo package.json, kiểm tra trình duyệt trên máy tính và điện thoại, ghi kết quả thật hoặc "CHƯA CHẠY" vào docs/skill-usage.md. Dùng trước khi báo một chức năng đã xong, sau khi sửa lỗi, hoặc khi người dùng nhắc tới kiểm tra, nghiệm thu, test hay "chạy thử".
---

# Kiểm tra và nghiệm thu: AI Learning Lab

Đây là skill riêng của dự án, không phải skill mặc định của Anthropic.

Mục tiêu: mọi câu "đã xong" đều dựa trên kết quả chạy thật. Người dùng dùng website này làm sổ học tập thật, nên một kiểm tra bị bỏ qua mà vẫn báo "đạt" còn tệ hơn nói thẳng "chưa chạy".

## Đầu vào cần đọc
1. `package.json` (`scripts`): luôn đọc lại, không đoán tên lệnh.
2. Mục "Điều kiện được báo hoàn thành" và "Lệnh kiểm tra" trong `CLAUDE.md`.
3. Mục 14 của `docs/mvp-plan.md`: các tiêu chí nghiệm thu của chức năng đang kiểm tra.
4. Danh sách tệp vừa đổi, để chọn đúng phạm vi kiểm tra.

## Các bước
1. **Chọn phạm vi.**
   - Thay đổi nhỏ: các lệnh liên quan và E2E lọc theo tên (`npm run test:e2e -- --grep "<tên>"`).
   - Trước khi bàn giao: chạy toàn bộ.
2. **Chạy lần lượt** và ghi mã thoát cùng số liệu:
   1. `npm run typecheck`
   2. `npm run lint`
   3. `npm test`: ghi số test đạt/lỗi.
   4. `npm run build`
   5. `npm run test:e2e`: tự build và chạy preview ở `http://localhost:4173`, gồm project `desktop` (1280×800) và `mobile` (390×844).
3. **Kiểm tra trình duyệt cho các luồng chính:**
   - tạo, sửa, tìm và đọc bài học;
   - quản lý workflow và skill;
   - tải lại trang;
   - xuất và khôi phục dữ liệu;
   - giao diện máy tính và điện thoại.

   Ảnh chụp lưu ở `docs/evidence/screenshots/<chức-năng>-<desktop|mobile>.png`. Xem ảnh bằng công cụ Read để kiểm tra bố cục thật (tràn ngang, chữ chồng, nút bị che), không chỉ kiểm tra file có tồn tại.
4. **Rà các rủi ro mất dữ liệu.** Phải có test cho:
   - số liệu đã loại nội dung mẫu;
   - xóa chủ đề hoặc skill và cách xử lý liên kết;
   - xuất, nhập, hợp nhất và chuyển đổi v1 → v2;
   - dữ liệu hỏng;
   - lỗi lưu (`setItem` ném lỗi);
   - xung đột khi mở 2 tab.
5. **Rà an toàn nội dung:**
   - không có vi phạm CSP trong bản build;
   - không có request ra ngoài localhost;
   - ảnh Markdown ngoài không được tải;
   - link `javascript:` thành chữ;
   - HTML thô không thành phần tử.
6. **Ghi kết quả** vào `docs/skill-usage.md` (mẫu bên dưới).
   - Chép con số từ đầu ra thật.
   - Khi lỗi: trích dòng lỗi đầu tiên, sửa, rồi chạy lại đúng lệnh đó.

## Đầu ra
Một mục nhật ký và một bảng kết quả gửi người dùng:
```markdown
### 2026-11-25 · Kiểm tra F6 Skills
| Lệnh | Kết quả |
|---|---|
| npm run typecheck | đạt (exit 0) |
| npm test | 64/64 đạt |
| npm run test:e2e -- --grep "Skills" | 6/6 đạt (desktop + mobile) |
| npm run lint | CHƯA CHẠY — <lý do> |
- Bằng chứng: docs/evidence/screenshots/skills-desktop.png, skills-mobile.png
```

## Cách kiểm tra chính kết quả kiểm tra
- Mỗi dòng "đạt" đều có lệnh và con số tương ứng trong đầu ra vừa chạy, trong cùng phiên làm việc.
- File ảnh chụp tồn tại và đã được xem.
- Không có câu kiểu "mã có vẻ đúng", "chắc là chạy được" để thay cho kết quả.

## Khi thiếu thông tin hoặc công cụ
- **Không có Chrome:** chạy với `PW_CHANNEL=msedge` (Edge có sẵn trên Windows). Nếu vẫn không được thì đề nghị `npx playwright install chromium` (tải khoảng 150 MB) và ghi "CHƯA CHẠY" cho tới khi cài xong.
- **Không có Python** (ví dụ khi cần `quick_validate.py` của skill-creator): dùng `npm run validate:skills`. Ghi rõ script Python là CHƯA CHẠY.
- **Cổng 4173 đang bận:** dừng tiến trình preview cũ hoặc đổi cổng trong `playwright.config.ts`. Không bỏ qua E2E.
- **Một kiểm tra phụ thuộc thứ chưa làm xong:** ghi "CHƯA CHẠY — phụ thuộc F<n>", kiểm tra các phần độc lập trước.
- **Lỗi khó tái hiện (flaky):** chạy lại tối đa 2 lần. Nếu vẫn lúc đạt lúc lỗi thì ghi là không ổn định, kèm log, không ghi "đạt".
