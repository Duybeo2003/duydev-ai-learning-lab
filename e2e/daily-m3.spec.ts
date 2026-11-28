import type { Page } from '@playwright/test'
import { createNote, expect, expectNoHorizontalOverflow, expectToast, readStore, screenshotPath, test } from './helpers.ts'

/** Mốc M3: lộ trình gọn, trang chủ đề, phiên học, nhật ký, ôn tập, thống kê tuần. Nội dung tự tạo có tiền tố "[Dữ liệu thử]". */
const API_TOPIC = 'API, HTTP, JSON và webhook'
const START = new Date('2026-11-27T09:00:00+07:00')

test.use({ timezoneId: 'Asia/Ho_Chi_Minh' })

async function openTopic(page: Page, title: string) {
  await page.goto('/#/roadmap')
  await page.getByTestId('roadmap-topic').filter({ hasText: title }).getByRole('link', { name: title }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  return page.url().split('#/roadmap/')[1]
}

const indicator = (page: Page) => page.getByTestId('session-indicator').filter({ visible: true })

test.describe('M3 · Học hằng ngày', () => {
  test('lộ trình gọn mở trang chủ đề; checklist thêm/đổi tên/sắp xếp/tick/xóa; xong hết chỉ GỢI Ý hoàn thành', async ({ page }, info) => {
    await page.clock.install({ time: START })
    const topicId = await openTopic(page, API_TOPIC)
    expect(page.url()).toContain(`#/roadmap/${topicId}`)
    const tasks = page.getByTestId('topic-task')
    await expect(tasks).toHaveCount(3)

    await page.getByLabel('Việc mới').fill('[Dữ liệu thử] Việc mới')
    await page.getByRole('button', { name: 'Thêm việc' }).click()
    await expect(tasks).toHaveCount(4)
    await page.getByRole('button', { name: 'Đổi tên việc "[Dữ liệu thử] Việc mới"' }).click()
    await page.getByLabel('Tên mới cho việc "[Dữ liệu thử] Việc mới"').fill('[Dữ liệu thử] Việc đã đổi tên')
    await page.getByLabel('Tên mới cho việc "[Dữ liệu thử] Việc mới"').press('Enter')
    await expect(tasks.nth(3)).toContainText('[Dữ liệu thử] Việc đã đổi tên')
    await page.getByRole('button', { name: 'Chuyển việc "[Dữ liệu thử] Việc đã đổi tên" lên' }).click()
    await expect(tasks.nth(2)).toContainText('[Dữ liệu thử] Việc đã đổi tên')

    // Tick hết → gợi ý, trạng thái KHÔNG tự đổi.
    for (let i = 0; i < 4; i++) {
      const box = tasks.nth(i).getByRole('checkbox')
      // Giao diện chỉ đổi sau khi ghi thành công → bấm rồi chờ trạng thái mới.
      await box.click()
      await expect(box).toBeChecked()
    }
    await expect(page.getByTestId('topic-task-progress')).toContainText('4/4 việc')
    await expect(page.getByText('Đã xong mọi việc trong checklist')).toBeVisible()
    expect((await readStore(page)).topics.find((t) => t.id === topicId)?.status).toBe('not_started')
    await expectNoHorizontalOverflow(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: screenshotPath(`topic-${info.project.name}`), fullPage: true })

    await page.getByRole('button', { name: 'Đánh dấu hoàn thành' }).click()
    await expectToast(page, `Đã chuyển "${API_TOPIC}" sang Hoàn thành.`)
    await expect(page.getByText('Đã xong mọi việc trong checklist')).toHaveCount(0)

    await page.getByRole('button', { name: 'Xóa việc "[Dữ liệu thử] Việc đã đổi tên"' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa việc' }).click()
    await expectToast(page, 'Đã xóa việc.')
    await page.reload()
    await expect(tasks).toHaveCount(3)
    await expect(page.getByLabel(`Trạng thái của ${API_TOPIC}`)).toHaveValue('done')

    await page.goto('/#/roadmap')
    const row = page.getByTestId('roadmap-topic').filter({ hasText: API_TOPIC })
    await expect(row).toContainText('3/3 việc')
    await expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
    await expectNoHorizontalOverflow(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: screenshotPath(`roadmap-m3-${info.project.name}`), fullPage: true })
    // Đường dẫn cũ #/roadmap?topic=… vẫn mở Lộ trình.
    await page.goto(`/#/roadmap?topic=${topicId}`)
    await expect(page.getByTestId('roadmap-topic')).toHaveCount(12)
  })

  test('phiên học: bắt đầu, đồng hồ chạy, tải lại vẫn còn, dừng ghi phút; thêm/sửa/xóa tay; không ghi tương lai', async ({ page }) => {
    await page.clock.install({ time: START })
    await openTopic(page, API_TOPIC)
    const main = page.locator('main')
    await main.getByRole('button', { name: 'Bắt đầu học' }).click()
    await expectToast(page, `Đã bắt đầu phiên học: ${API_TOPIC}.`)
    await expect(indicator(page)).toBeVisible()
    await page.clock.fastForward('25:00')
    await expect(indicator(page)).toContainText('25:0')

    // Phiên đang chạy nằm trong kho → tải lại trang vẫn chạy, đồng hồ vẫn tính từ lúc bắt đầu.
    await page.reload()
    await expect(indicator(page)).toBeVisible()
    await expect(main.getByRole('button', { name: 'Dừng phiên học' })).toBeVisible()
    let stored = await readStore(page)
    expect(stored.sessions).toHaveLength(1)
    expect(stored.sessions[0].endedAt).toBeNull()

    await page.clock.fastForward('05:00')
    await main.getByRole('button', { name: 'Dừng phiên học' }).click()
    await expectToast(page, /Đã ghi 3\d phút học\./)
    await expect(indicator(page)).toHaveCount(0)
    stored = await readStore(page)
    const minutes = stored.sessions[0].minutes
    expect(minutes).toBeGreaterThanOrEqual(30)
    expect(stored.activity.some((e) => e.kind === 'session_recorded')).toBe(true)
    await expect(page.getByTestId('topic-minutes')).toHaveText(`${minutes} phút`)

    // Thêm tay.
    await main.getByRole('button', { name: 'Thêm phiên học' }).click()
    let dialog = page.getByRole('dialog', { name: 'Thêm phiên học' })
    await dialog.getByLabel('Số phút').fill('40')
    await dialog.getByLabel('Ghi chú ngắn').fill('[Dữ liệu thử] đọc tài liệu')
    await dialog.getByLabel('Ngày').fill('2026-11-28')
    await dialog.getByRole('button', { name: 'Lưu phiên học' }).click()
    await expect(dialog.getByText(/Không ghi phiên học ở tương lai/)).toBeVisible()
    await dialog.getByLabel('Ngày').fill('2026-11-26')
    await dialog.getByRole('button', { name: 'Lưu phiên học' }).click()
    await expectToast(page, 'Đã thêm phiên học 40 phút.')
    await expect(page.getByTestId('topic-minutes')).toHaveText(`1 giờ ${minutes + 40 - 60} phút`)

    // Sửa phiên thêm tay (dòng có ghi chú).
    const manual = page.getByTestId('session-row').filter({ hasText: '[Dữ liệu thử] đọc tài liệu' })
    await manual.getByRole('button', { name: /^Sửa phiên học/ }).click()
    dialog = page.getByRole('dialog', { name: 'Sửa phiên học' })
    await dialog.getByLabel('Số phút').fill('50')
    await dialog.getByRole('button', { name: 'Lưu phiên học' }).click()
    await expectToast(page, 'Đã lưu phiên học.')
    await expect(manual).toContainText('50 phút')

    await manual.getByRole('button', { name: /^Xóa phiên học/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa phiên học' }).click()
    await expectToast(page, 'Đã xóa phiên học.')
    await expect(page.getByTestId('topic-minutes')).toHaveText(`${minutes} phút`)
    expect((await readStore(page)).sessions).toHaveLength(1)
  })

  test('ôn tập: "Cần ôn lại" đến hạn ngay, thẻ "::" hiện đáp án, Nhớ rồi/Chưa nhớ đẩy lịch, ngày sau đến hạn lại, bỏ khỏi ôn tập; câu hỏi còn mở', async ({ page }, info) => {
    await page.clock.install({ time: START })
    await page.goto('/')
    const id = await createNote(page, {
      title: '[Dữ liệu thử] Mã lỗi HTTP',
      status: 'Cần ôn lại',
      body: '401 nghĩa là gì? :: Chưa xác thực\n- 403 nghĩa là gì? :: Không có quyền\n\n## Điều còn thắc mắc\n- [Dữ liệu thử] Khi nào trả 409?',
    })
    let note = (await readStore(page)).notes.find((n) => n.id === id)!
    expect(note.review).toEqual({ step: 1, dueOn: '2026-11-27', lastReviewedOn: null })

    await page.goto('/')
    await expect(page.getByTestId('review-due')).toHaveText('2 thẻ và 1 ghi chú đến hạn.')
    await page.getByTestId('review-summary').getByRole('link', { name: 'Bắt đầu ôn' }).click()
    await expect(page).toHaveURL(/#\/review$/)
    await expect(page.getByTestId('open-questions')).toContainText('[Dữ liệu thử] Khi nào trả 409?')
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: screenshotPath(`review-${info.project.name}`), fullPage: true })

    const card = page.getByTestId('review-card')
    await expect(page.getByTestId('card-question')).toHaveText('401 nghĩa là gì?')
    await expect(page.getByTestId('card-answer')).toHaveCount(0)
    await card.getByRole('button', { name: 'Hiện đáp án' }).click()
    await expect(page.getByTestId('card-answer')).toHaveText('Chưa xác thực')
    await card.getByRole('button', { name: 'Nhớ rồi' }).click()
    await expect(page.getByTestId('card-question')).toHaveText('403 nghĩa là gì?')
    await card.getByRole('button', { name: 'Hiện đáp án' }).click()
    await card.getByRole('button', { name: 'Chưa nhớ' }).click()
    await expect(card).toHaveCount(0)

    await page.getByRole('button', { name: 'Nhớ rồi: [Dữ liệu thử] Mã lỗi HTTP' }).click()
    await expect(page.getByText('Đã ôn xong cho hôm nay')).toBeVisible()
    await expect(page.getByTestId('next-review')).toHaveText('Lần ôn tiếp theo: 28/11/2026.')
    let stored = await readStore(page)
    note = stored.notes.find((n) => n.id === id)!
    expect(note.review).toEqual({ step: 2, dueOn: '2026-11-30', lastReviewedOn: '2026-11-27' })
    expect(stored.cards.map((c) => [c.step, c.dueOn])).toEqual([
      [1, '2026-11-28'],
      [1, '2026-11-28'],
    ])
    // Ôn thẻ không ghi mỗi thẻ một dòng hoạt động; mọi lần ôn được đếm theo ngày (còn sau khi tải lại).
    expect(stored.activity.filter((e) => e.kind === 'note_reviewed')).toHaveLength(1)
    await page.goto('/')
    await expect(page.getByTestId('week-reviews-value')).toHaveText('3')
    await page.reload()
    await expect(page.getByTestId('week-reviews-value')).toHaveText('3')
    await page.goto('/#/review')

    // Ngày hôm sau: hai thẻ đến hạn lại, ghi chú chưa.
    await page.clock.fastForward(24 * 3600_000)
    await page.reload()
    await expect(page.getByRole('heading', { name: /Thẻ hỏi–đáp/ })).toContainText('2 thẻ đến hạn')
    await expect(page.getByTestId('due-note')).toHaveCount(0)

    // 30/11: ghi chú đến hạn (bậc 2) → bỏ khỏi ôn tập.
    await page.clock.fastForward(72 * 3600_000)
    await page.reload()
    const due = page.getByTestId('due-note')
    await expect(due).toContainText('Bậc 2/5')
    await page.getByRole('button', { name: 'Bỏ khỏi ôn tập: [Dữ liệu thử] Mã lỗi HTTP' }).click()
    await expectToast(page, 'Đã bỏ "[Dữ liệu thử] Mã lỗi HTTP" khỏi hàng ôn và chuyển sang "Đã hiểu".')
    await expect(due).toHaveCount(0)
    stored = await readStore(page)
    expect(stored.notes.find((n) => n.id === id)).toMatchObject({ review: null, status: 'understood' })
    await expectNoHorizontalOverflow(page)
  })

  test('nhật ký hôm nay: tạo một lần theo mẫu rồi mở lại (cả từ Ctrl+K); lọc "Nhật ký" trong Ghi chú', async ({ page }) => {
    await page.clock.install({ time: START })
    await page.goto('/')
    const card = page.getByTestId('journal-card')
    await card.getByRole('button', { name: 'Viết nhật ký hôm nay' }).click()
    await expectToast(page, 'Đã tạo nhật ký hôm nay.')
    await expect(page).toHaveURL(/#\/notes\/[^/]+\/edit$/)
    const id = page.url().split('#/notes/')[1].replace('/edit', '')
    await expect(page.getByLabel('Tiêu đề')).toHaveValue('Nhật ký 27/11/2026')
    await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue(/## Hôm nay học gì/)

    await page.goto('/')
    await card.getByRole('button', { name: 'Mở nhật ký hôm nay' }).click()
    await expect(page).toHaveURL(new RegExp(`#/notes/${id}$`))

    await page.goto('/')
    await page.locator('body').press('Control+k')
    await page.getByRole('combobox', { name: 'Tìm ghi chú, chủ đề, skill, workflow hoặc lệnh' }).fill('nhat ky hom nay')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`#/notes/${id}$`))

    await page.goto('/#/notes')
    await page.getByLabel('Loại ghi chú').selectOption({ label: 'Nhật ký' })
    await expect(page.getByTestId('note-row')).toHaveCount(1)
    await expect(page.getByTestId('note-row')).toContainText('Nhật ký 27/11/2026')
    await expect(page).toHaveURL(/kind=journal/)
    const journals = (await readStore(page)).notes.filter((n) => n.kind === 'journal')
    expect(journals).toHaveLength(1)
    expect(journals[0].journalDate).toBe('2026-11-27')
  })

  test('Hôm nay: "Tuần này" và lịch nhiệt chỉ tính dữ liệu thật; phím mũi tên xem từng ngày; bảng dữ liệu; Ôn tập trên thanh điều hướng', async ({ page }, info) => {
    await page.clock.install({ time: START })
    await page.goto('/')
    const stats = page.getByTestId('week-stats')
    // Dữ liệu ban đầu chỉ có nội dung minh họa → mọi số liệu 0.
    await expect(page.getByTestId('week-minutes-value')).toHaveText('0 phút')
    await expect(page.getByTestId('week-days-value')).toHaveText('0/7')
    await expect(page.getByTestId('week-streak-value')).toHaveText('0 ngày')
    await expect(page.getByTestId('week-notes-value')).toHaveText('0')
    await expect(page.locator('[data-testid="heatmap"] [data-level]:not([data-level="0"])')).toHaveCount(0)

    await stats.getByRole('button', { name: 'Thêm phiên học' }).click()
    const dialog = page.getByRole('dialog', { name: 'Thêm phiên học' })
    await dialog.getByLabel('Số phút').fill('45')
    await dialog.getByLabel('Giờ bắt đầu').fill('07:00')
    await dialog.getByRole('button', { name: 'Lưu phiên học' }).click()
    await expectToast(page, 'Đã thêm phiên học 45 phút.')
    await expect(page.getByTestId('week-minutes-value')).toHaveText('45 phút')
    await expect(page.getByTestId('week-days-value')).toHaveText('1/7')
    await expect(page.getByTestId('week-streak-value')).toHaveText('1 ngày')
    await expect(page.locator('[data-testid="heatmap"] [data-date="2026-11-27"]')).toHaveAttribute('data-level', '2')
    await expect(page.getByTestId('heatmap-readout')).toContainText('27/11/2026 (hôm nay)')
    await expect(page.getByTestId('heatmap-readout')).toContainText('45 phút')

    await page.getByTestId('heatmap').focus()
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByTestId('heatmap-readout')).toContainText('Thứ Sáu, 20/11/2026')
    await page.keyboard.press('End')
    await expect(page.getByTestId('heatmap-readout')).toContainText('(hôm nay)')
    await page.getByText('Xem dạng bảng').click()
    await expect(page.getByTestId('heatmap-table').locator('tbody tr').first()).toContainText('23/11/2026')
    await expect(page.getByTestId('heatmap-table').locator('tbody tr').first().locator('td').nth(1)).toHaveText('45')

    // "Ôn tập" trên thanh điều hướng; điện thoại: Lộ trình nằm trong "Thêm".
    const sidebar = page.getByRole('navigation', { name: 'Điều hướng chính' })
    if (await sidebar.isVisible()) {
      await sidebar.getByRole('link', { name: 'Ôn tập' }).click()
    } else {
      const tabs = page.getByRole('navigation', { name: 'Điều hướng', exact: true })
      await tabs.getByRole('button', { name: 'Thêm' }).click()
      await expect(page.getByRole('dialog', { name: 'Các mục khác' }).getByRole('link', { name: 'Lộ trình' })).toBeVisible()
      await page.getByRole('dialog', { name: 'Các mục khác' }).getByRole('button', { name: 'Đóng' }).click()
      await tabs.getByRole('link', { name: 'Ôn tập' }).click()
    }
    await expect(page).toHaveURL(/#\/review$/)

    await page.goto('/')
    await expectNoHorizontalOverflow(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: screenshotPath(`today-m3-${info.project.name}`), fullPage: true })
    await stats.scrollIntoViewIfNeeded()
    await stats.screenshot({ path: screenshotPath(`week-stats-${info.project.name}`) })
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await stats.screenshot({ path: screenshotPath(`week-stats-dark-${info.project.name}`) })
  })
})
