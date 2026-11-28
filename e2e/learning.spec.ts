import { createNote, createSkill, expect, expectToast, openHome, readStore, test } from './helpers.ts'

const API_TOPIC = 'API, HTTP, JSON và webhook'

test.describe('Khởi tạo, lộ trình và tổng quan', () => {
  test('lần đầu mở: 12 chủ đề, 5 chủ đề Claude Skills chưa bắt đầu có tài liệu; số liệu 0 và mẫu số đổi theo tổng chủ đề', async ({ page }) => {
    await openHome(page)
    await expect(page.getByTestId('stat-notes-value')).toHaveText('0')
    await expect(page.getByTestId('stat-topics-value')).toHaveText('0/12')
    await expect(page.getByTestId('stat-skills-value')).toHaveText('0')
    await expect(page.getByTestId('stat-workflows-value')).toHaveText('0')

    await page.goto('/#/roadmap')
    const topics = page.getByTestId('roadmap-topic')
    await expect(topics).toHaveCount(12)
    const skillTopics = [
      'Claude Skills là gì và khi nào cần sử dụng',
      'Phân biệt Prompt, Skill, MCP và Workflow',
      'Cấu trúc và cách viết một skill',
      'Cách thử nghiệm, đánh giá và cải tiến skill',
      'Áp dụng skill vào công việc thực tế và AI Automation',
    ]
    for (const title of skillTopics) {
      const row = topics.filter({ has: page.getByRole('heading', { name: title }) })
      await expect(row.getByLabel(`Trạng thái của ${title}`)).toHaveValue('not_started')
      await expect(row.getByText(/Tài liệu tham khảo \(\d\)/)).toBeVisible()
    }
    // Việc khởi đầu chỉ là khung: tất cả chưa xong.
    const stored = await readStore(page)
    expect(stored.topics.every((t) => t.tasks.length >= 2 && t.tasks.every((task) => !task.done))).toBe(true)

    // Thêm 1 chủ đề → 0/13
    await page.locator('#roadmap').getByRole('button', { name: 'Thêm chủ đề', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Thêm chủ đề' })
    await dialog.getByLabel('Tên chủ đề').fill('Chủ đề tự thêm')
    await dialog.getByRole('button', { name: 'Thêm chủ đề' }).click()
    await expectToast(page, 'Đã thêm chủ đề')
    await page.goto('/')
    await expect(page.getByTestId('stat-topics-value')).toHaveText('0/13')

    // Xóa 2 chủ đề → 0/11
    await page.goto('/#/roadmap')
    for (const title of ['Chủ đề tự thêm', 'Làm quen công cụ tự động hóa']) {
      await page.getByRole('button', { name: `Xóa "${title}"` }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Xóa chủ đề' }).click()
      await expectToast(page, `Đã xóa chủ đề "${title}".`)
    }
    await expect(page.getByTestId('roadmap-topic')).toHaveCount(11)
    await page.goto('/')
    await expect(page.getByTestId('stat-topics-value')).toHaveText('0/11')
  })

  test('đổi trạng thái chủ đề cập nhật Hôm nay (việc tiếp theo tick được), Tổng quan và hoạt động; sắp xếp lên/xuống', async ({ page }) => {
    await page.goto('/#/roadmap')
    await page.getByLabel(`Trạng thái của ${API_TOPIC}`).selectOption({ label: 'Đang học' })
    await expectToast(page, `Đã chuyển "${API_TOPIC}" sang Đang học.`)

    await page.goto('/')
    await expect(page.getByTestId('current-topic').getByRole('heading', { name: API_TOPIC })).toBeVisible()
    await expect(page.getByTestId('continue-caption')).toContainText(API_TOPIC)
    await expect(page.getByTestId('next-action')).toHaveText('Gọi thử một API công khai bằng curl và ghi lại response.')
    await expect(page.getByTestId('task-progress')).toContainText('0/3')
    // Tick việc tiếp theo ngay trên Hôm nay → việc kế tiếp hiện lên, có hoạt động "Xong việc".
    await page.getByRole('button', { name: 'Đánh dấu xong: Gọi thử một API công khai bằng curl và ghi lại response.' }).click()
    await expectToast(page, 'Đã xong: Gọi thử một API công khai bằng curl và ghi lại response.')
    await expect(page.getByTestId('next-action')).toHaveText('Gửi một request POST có body JSON.')
    await expect(page.getByTestId('task-progress')).toContainText('1/3')
    await expect(page.getByTestId('activity-list')).toContainText('Xong việc')
    // Hoàn thành mọi việc không tự đổi trạng thái chủ đề.
    expect((await readStore(page)).topics.find((t) => t.title === API_TOPIC)?.status).toBe('in_progress')

    await page.goto('/#/roadmap')
    await page.getByLabel(`Trạng thái của ${API_TOPIC}`).selectOption({ label: 'Hoàn thành' })
    await expectToast(page, `Đã chuyển "${API_TOPIC}" sang Hoàn thành.`)
    // Chuyển chủ đề 3 lên vị trí 2
    await page.getByRole('button', { name: `Chuyển "${API_TOPIC}" lên` }).click()
    await expect(page.getByTestId('roadmap-topic').nth(1)).toContainText(API_TOPIC)
    await page.reload()
    await expect(page.getByTestId('roadmap-topic').nth(1)).toContainText(API_TOPIC)

    await page.goto('/')
    await expect(page.getByTestId('stat-topics-value')).toHaveText('1/12')
    await expect(page.getByTestId('activity-list')).toContainText('Đổi trạng thái chủ đề')
    await expect(page.getByTestId('activity-list')).toContainText('Đang học → Hoàn thành')
  })
})

test.describe('Ghi chú', () => {
  test('tạo ghi chú có khối code, sửa, đọc lại và tải lại trang vẫn còn', async ({ page }) => {
    await openHome(page)
    const id = await createNote(page, {
      title: 'HTTP status code',
      topic: API_TOPIC,
      tags: 'http, api',
      body: '## Nội dung kiến thức\n\nMã **2xx** là thành công.\n\n## Ví dụ\n\n```bash\ncurl -i https://example.com\n```',
    })
    await expect(page.locator('pre code.hljs')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sao chép', exact: true })).toBeVisible()
    // Khung do <pre> lo (p-4); code bên trong không thêm đệm/nền/thanh cuộn riêng (CSS của highlight.js nạp sau không đè được).
    const codeStyle = await page.locator('pre code.hljs').evaluate((el) => {
      const s = getComputedStyle(el)
      return { padding: s.padding, overflowX: s.overflowX, background: s.backgroundColor }
    })
    expect(codeStyle).toEqual({ padding: '0px', overflowX: 'visible', background: 'rgba(0, 0, 0, 0)' })
    // Nút sao chép nằm trên thanh riêng, không đè lên dòng code.
    const copyBox = await page.getByRole('button', { name: 'Sao chép', exact: true }).boundingBox()
    const codeBox = await page.locator('pre code.hljs').boundingBox()
    expect(copyBox && codeBox && copyBox.y + copyBox.height <= codeBox.y).toBe(true)
    await expect(page.getByText('Mã 2xx là thành công.')).toBeVisible()

    await page.getByRole('link', { name: 'Sửa ghi chú' }).click()
    await page.getByLabel('Tiêu đề').fill('HTTP status code (đã sửa)')
    await page.getByLabel('Nội dung', { exact: true }).fill('Mã 4xx là lỗi phía người gọi.')
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'HTTP status code (đã sửa)' })).toBeVisible()
    await expect(page.getByText('Mã 4xx là lỗi phía người gọi.')).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'HTTP status code (đã sửa)' })).toBeVisible()
    expect(page.url()).toContain(`#/notes/${id}`)
    await page.goto('/')
    await expect(page.getByTestId('stat-notes-value')).toHaveText('1')
    await expect(page.getByTestId('activity-list')).toContainText('Cập nhật bài học')
  })

  test('mẫu ghi chú, ghi nhanh từ Hôm nay và từ nút "+" (dữ liệu thử)', async ({ page }) => {
    await page.goto('/#/notes/new')
    await page.getByTestId('note-templates').getByRole('button', { name: 'Bài học' }).click()
    await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue(/## Điều còn thắc mắc/)

    await page.goto('/')
    const form = page.getByTestId('today-capture-form')
    await form.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Ý ghi nhanh trên Hôm nay')
    await form.getByLabel('Tiêu đề').press('Enter')
    await expectToast(page, 'Đã ghi nhanh vào Ghi chú.')
    await expect(page.getByTestId('recent-notes')).toContainText('[Dữ liệu thử] Ý ghi nhanh trên Hôm nay')
    await expect(form.getByLabel('Tiêu đề')).toHaveValue('')

    // Nút "+" (thanh bên trái trên máy tính, nút tròn trên điện thoại) mở hộp thoại ghi nhanh.
    const plus = page.getByRole('button', { name: 'Ghi nhanh' }).filter({ visible: true }).first()
    await plus.click()
    const dialog = page.getByRole('dialog', { name: 'Ghi nhanh' })
    await dialog.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Ý ghi nhanh từ hộp thoại')
    await dialog.getByLabel('Ghi chú thêm').fill('Chi tiết')
    await dialog.getByLabel('Ghi chú thêm').press('Control+Enter')
    await expect(dialog).toBeHidden()
    const notes = (await readStore(page)).notes.map((n) => n.title)
    expect(notes).toEqual(expect.arrayContaining(['[Dữ liệu thử] Ý ghi nhanh trên Hôm nay', '[Dữ liệu thử] Ý ghi nhanh từ hộp thoại']))
  })

  test('xóa ghi chú vào thùng rác, khôi phục nguyên vẹn, xóa vĩnh viễn có xác nhận', async ({ page }) => {
    await page.goto('/')
    const id = await createNote(page, { title: '[Dữ liệu thử] Ghi chú sẽ xóa', body: 'Nội dung cần giữ' })
    await page.getByRole('button', { name: 'Xóa', exact: true }).click()
    await expectToast(page, 'Đã chuyển ghi chú vào thùng rác.')
    await expect(page.getByTestId('notes-list')).not.toContainText('[Dữ liệu thử] Ghi chú sẽ xóa')

    await page.goto('/#/trash')
    const list = page.getByTestId('trash-list')
    await expect(list).toContainText('[Dữ liệu thử] Ghi chú sẽ xóa')
    await list.getByRole('button', { name: 'Khôi phục' }).click()
    await expectToast(page, 'Đã khôi phục "[Dữ liệu thử] Ghi chú sẽ xóa".')
    await page.goto(`/#/notes/${id}`)
    await expect(page.getByText('Nội dung cần giữ')).toBeVisible()

    await page.getByRole('button', { name: 'Xóa', exact: true }).click()
    await page.goto('/#/trash')
    await page.getByTestId('trash-list').getByRole('button', { name: 'Xóa vĩnh viễn' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa vĩnh viễn' }).click()
    await expectToast(page, 'Đã xóa vĩnh viễn "[Dữ liệu thử] Ghi chú sẽ xóa".')
    await expect(page.getByText('Thùng rác trống')).toBeVisible()
    expect((await readStore(page)).notes.some((n) => n.id === id)).toBe(false)
  })

  test('tìm kiếm có dấu/không dấu và lọc theo chủ đề, thẻ, trạng thái, ghim', async ({ page }) => {
    await openHome(page)
    await createNote(page, { title: 'Học về chữ ký webhook', topic: API_TOPIC, tags: 'webhook, api', status: 'Cần ôn lại', body: 'Đường dẫn nhận sự kiện.' })
    await createNote(page, { title: 'JSON cơ bản', topic: 'Viết prompt và thiết kế đầu ra', tags: 'json', status: 'Đã hiểu', pinned: true })
    await createNote(page, { title: 'Prompt few-shot', tags: 'prompt' })
    await page.goto('/#/notes')
    const rows = page.getByTestId('note-row')
    const search = page.getByLabel('Tìm ghi chú theo tiêu đề và nội dung')
    await expect(rows).toHaveCount(4)

    await search.fill('chu ky')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Học về chữ ký webhook')
    await search.fill('chữ ký')
    await expect(rows).toHaveCount(1)
    await search.fill('đường dẫn')
    await expect(rows).toHaveCount(1)
    await search.fill('duong dan su kien')
    await expect(rows).toHaveCount(1)
    await search.fill('')

    await page.getByLabel('Lọc theo chủ đề').selectOption({ label: API_TOPIC })
    await expect(rows).toHaveCount(2)
    await page.getByLabel('Lọc theo chủ đề').selectOption({ label: 'Chưa phân loại' })
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Prompt few-shot')
    await page.getByLabel('Lọc theo chủ đề').selectOption('')

    await page.getByLabel('Lọc theo thẻ').selectOption('json')
    await expect(rows).toHaveCount(2)
    await page.getByLabel('Lọc theo thẻ').selectOption('')
    await page.getByLabel('Lọc theo trạng thái').selectOption({ label: 'Đã hiểu' })
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('JSON cơ bản')
    await page.getByLabel('Lọc theo trạng thái').selectOption('')
    await page.getByLabel('Chỉ ghi chú đã ghim').check()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('JSON cơ bản')

    await page.getByRole('button', { name: 'Xóa bộ lọc' }).first().click()
    await expect(page.getByTestId('notes-count')).toHaveText('Hiển thị 4/4 ghi chú')
    // Ghi chú ghim đứng đầu
    await expect(rows.first()).toContainText('JSON cơ bản')
  })

  test('ghi bài từ tài liệu (nhập tay, chưa kết nối AI): phải kiểm tra trước khi lưu', async ({ page }) => {
    await page.goto('/#/capture')
    await expect(page.locator('main').getByText('Chưa kết nối AI').first()).toBeVisible()
    await page.getByLabel('Tiêu đề bài học').fill('Webhook là gì')
    await page.getByLabel('Nội dung tài liệu', { exact: true }).fill('Webhook gửi HTTP POST tới URL đã đăng ký khi có sự kiện.')
    await page.getByLabel('Tóm tắt (bạn tự viết)', { exact: true }).fill('- Webhook gửi HTTP POST khi có sự kiện')
    await page.getByLabel('Thuật ngữ', { exact: true }).fill('webhook: cơ chế gọi ngược')
    await page.getByLabel('Câu hỏi ôn tập', { exact: true }).fill('Webhook khác polling thế nào?')
    await expect(page.getByRole('button', { name: 'Lưu bài học' })).toBeDisabled()
    await page.getByLabel('Tôi đã kiểm tra nội dung với tài liệu gốc').check()
    await page.getByLabel('Chủ đề', { exact: true }).selectOption({ label: API_TOPIC })
    await page.getByRole('button', { name: 'Lưu bài học' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Webhook là gì' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Thuật ngữ' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Câu hỏi ôn tập' })).toBeVisible()
    await expect(page.getByText('Nháp', { exact: true })).toBeVisible()
  })
})

test.describe('Lưu trữ khác thực thi', () => {
  test('không có nút chạy skill/workflow; ghi rõ bản sao lưu không phải gói skill', async ({ page }) => {
    await openHome(page)
    await expect(page.getByRole('button', { name: /chạy skill|chạy workflow/i })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /chạy skill|chạy workflow/i })).toHaveCount(0)
    await page.goto('/#/data')
    await expect(page.locator('#data')).toContainText('không phải gói skill để cài vào Claude')
    await page.goto('/#/skills')
    await page.locator('#skills').getByRole('link', { name: 'Tóm tắt tài liệu học tập' }).click()
    await expect(page.getByText('Ứng dụng không chạy skill.').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /chạy skill/i })).toHaveCount(0)
    await page.goto('/#/workflows')
    await page.locator('#workflows').getByRole('link', { name: 'Ghi bài học từ tài liệu' }).click()
    await expect(page.getByText('Ứng dụng không chạy workflow và không gọi API').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /chạy workflow/i })).toHaveCount(0)
    await expect(page.getByTestId('diagram-skill-chip')).toHaveCount(2)
  })

  test('skill: tạo, xem, sửa phiên bản; xóa vào thùng rác rồi khôi phục; lọc skill', async ({ page }) => {
    await openHome(page)
    const id = await createSkill(page, { name: 'Viết commit message', description: 'Viết commit theo chuẩn của nhóm.', platforms: 'Claude Code', instructions: '---\nname: writing-commit-messages\ndescription: Writes commit messages.\n---\n\n# Commit' })
    await expect(page.getByTestId('instructions-raw')).toContainText('writing-commit-messages')
    await page.getByRole('link', { name: 'Sửa skill' }).click()
    await page.getByLabel('Phiên bản (nhãn bạn tự ghi)').fill('0.2')
    await page.getByRole('button', { name: 'Thêm ví dụ' }).click()
    const example = page.getByTestId('example-editor').first()
    await example.getByLabel('Tên ví dụ').fill('Sửa lỗi đăng nhập')
    await example.getByLabel('Đầu vào').fill('diff: fix login bug')
    await example.getByLabel('Kết quả mong đợi').fill('fix(auth): …')
    await page.getByRole('button', { name: 'Lưu skill' }).click()
    await expect(page.getByText('Phiên bản 0.2').first()).toBeVisible()
    await expect(page.getByText('Ví dụ 1: Sửa lỗi đăng nhập')).toBeVisible()

    await page.goto('/#/skills')
    const rows = page.getByTestId('skill-row')
    await expect(rows).toHaveCount(2)
    await page.getByLabel('Tìm skill').fill('commit')
    await expect(rows).toHaveCount(1)
    await page.getByLabel('Tìm skill').fill('')
    await page.getByLabel('Lọc skill theo trạng thái').selectOption({ label: 'Đang viết' })
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Tóm tắt tài liệu học tập')
    await page.getByLabel('Lọc skill theo trạng thái').selectOption('')
    await page.getByLabel('Lọc skill theo nền tảng').selectOption('claude.ai')
    await expect(rows).toHaveCount(1)
    await page.getByLabel('Lọc skill theo nền tảng').selectOption('')

    await page.goto(`/#/skills/${id}`)
    await page.getByRole('button', { name: 'Xóa', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Chuyển vào thùng rác' }).click()
    await expectToast(page, 'Đã chuyển skill vào thùng rác.')
    await expect(page).toHaveURL(/#\/skills$/)
    await expect(page.getByTestId('skill-row')).toHaveCount(1)
    await page.goto('/#/trash')
    await page.getByTestId('trash-list').getByRole('button', { name: 'Khôi phục' }).click()
    await expectToast(page, 'Đã khôi phục "Viết commit message".')
    await page.goto('/#/skills')
    await expect(page.getByTestId('skill-row')).toHaveCount(2)
  })
})
