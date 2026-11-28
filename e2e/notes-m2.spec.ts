import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { createNote, enableAutosave, expect, expectToast, readStore, test } from './helpers.ts'

/** Mốc M2: trình soạn, tự lưu, liên kết, bảng lệnh, danh sách, xuất. Mọi nội dung dùng tiền tố "[Dữ liệu thử]". */
test.describe('M2 · Trình soạn ghi chú', () => {
  test('thanh công cụ, menu "/" chèn bảng, "[[" chèn liên kết; ghi chú đích hiện "Được nhắc đến trong"; xem trước', async ({ page }, info) => {
    await page.goto('/')
    const targetId = await createNote(page, { title: '[Dữ liệu thử] Webhook là gì', body: 'Ghi chú đích' })

    await page.goto('/#/notes/new')
    await page.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Ghi chú nguồn')
    const body = page.locator('#note-body')
    await body.fill('Chữ')
    await body.press('Control+a')
    await page.getByRole('button', { name: 'Đậm (Ctrl+B)' }).click()
    await expect(body).toHaveValue('**Chữ**')

    await body.press('Control+End')
    await body.press('Enter')
    await body.pressSequentially('/bang')
    await expect(page.getByTestId('slash-menu')).toContainText('Bảng')
    await body.press('Enter')
    await expect(body).toHaveValue(/\| Cột 1 \| Cột 2 \|/)

    await body.press('Control+End')
    await body.press('Enter')
    await body.pressSequentially('Xem [[webh')
    await expect(page.getByTestId('link-menu')).toContainText('[Dữ liệu thử] Webhook là gì')
    await body.press('Enter')
    await expect(body).toHaveValue(new RegExp(`\\]\\(#/notes/${targetId}\\)`))
    await expect(page.getByTestId('note-body-words')).not.toHaveText('0 từ')

    // Xem trước: cạnh bên trên máy tính, theo tab trên điện thoại.
    if (info.project.name === 'desktop') {
      await page.getByRole('button', { name: 'Xem trước bên cạnh' }).click()
      await expect(body).toBeVisible()
    } else {
      await page.getByRole('tab', { name: 'Xem trước' }).click()
    }
    await expect(page.getByTestId('note-body-preview').locator('table')).toBeVisible()

    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expectToast(page, 'Đã lưu ghi chú.')
    await expect(page.getByRole('table')).toBeVisible()
    await page.getByRole('link', { name: 'Dữ liệu thử  Webhook là gì' }).click()
    await expect(page).toHaveURL(new RegExp(`#/notes/${targetId}$`))
    await expect(page.getByTestId('note-backlinks')).toContainText('[Dữ liệu thử] Ghi chú nguồn')
  })

  test('tự lưu: ghi chú mới được tạo khi ngừng gõ, sửa tiếp thì tự lưu tiếp, không làm ngập nhật ký, rời trang không bị hỏi', async ({ page }) => {
    await enableAutosave(page)
    let prompted = false
    page.on('dialog', (d) => {
      prompted = true
      void d.accept()
    })
    await page.goto('/#/notes/new')
    const title = '[Dữ liệu thử] Tự lưu'
    await page.getByLabel('Tiêu đề').fill(title)
    await page.locator('#note-body').fill('Lần 1')
    const status = page.getByTestId('autosave-status')
    await expect(status).toHaveText(/Đã tự lưu lúc/, { timeout: 10_000 })
    let notes = (await readStore(page)).notes.filter((n) => n.title === title)
    expect(notes).toHaveLength(1)
    expect(notes[0].body).toBe('Lần 1')
    // Ghi chú vừa được tạo: URL thành trang sửa của nó, nhưng vẫn là trình soạn đang mở (chữ còn nguyên, ô vẫn đang được chọn).
    await expect(page).toHaveURL(new RegExp(`#/notes/${notes[0].id}/edit$`))
    await expect(page.locator('#note-body')).toHaveValue('Lần 1')
    await expect(page.locator('#note-body')).toBeFocused()

    for (const text of ['Lần 2', 'Lần 3']) {
      await page.locator('#note-body').fill(text)
      await expect(status).toHaveText('Sẽ tự lưu khi bạn ngừng gõ')
      await expect(status).toHaveText(/Đã tự lưu lúc/, { timeout: 10_000 })
    }
    const store = await readStore(page)
    notes = store.notes.filter((n) => n.title === title)
    expect(notes).toHaveLength(1)
    expect(notes[0].body).toBe('Lần 3')
    // 1 lần tạo + nhiều nhất 1 dòng "cập nhật" cho cả chuỗi tự lưu liên tiếp.
    expect(store.activity.filter((a) => a.entityId === notes[0].id).length).toBeLessThanOrEqual(2)

    // Tải lại: mở đúng ghi chú đã lưu; trang "Ghi chú mới" không còn bản nháp cũ (khôi phục sẽ tạo bản trùng).
    await page.reload()
    await expect(page.locator('#note-body')).toHaveValue('Lần 3')
    await page.goto('/#/notes/new')
    await expect(page.getByLabel('Tiêu đề')).toHaveValue('')
    await expect(page.getByText('Có bản nháp chưa lưu')).toHaveCount(0)

    await page.goto('/#/notes')
    await expect(page.getByTestId('notes-list')).toContainText(title)
    expect(prompted, 'không hỏi "rời trang?" khi mọi thay đổi đã tự lưu').toBe(false)
  })

  test('bấm Ctrl+S trong lúc đang tự lưu: lưu tay chạy sau đó với bản mới nhất, không tạo ghi chú trùng, không báo xung đột giả', async ({ page, context }) => {
    // Mở tab giữ khóa TRƯỚC (script của context đặt "tắt tự lưu" khi tab đó tải), rồi mới mở trình soạn có tự lưu.
    const holder = await context.newPage()
    await holder.goto('/')
    await expect(holder.getByRole('heading', { level: 1 })).toBeVisible()
    await enableAutosave(page)
    await page.goto('/#/notes/new')
    await expect(page.getByTestId('autosave-status')).toHaveText('Chưa có thay đổi')
    // Tab khác giữ khóa ghi → lần tự lưu phải chờ.
    await holder.evaluate(() => {
      void navigator.locks.request('duydev-ai-lab:write', () => new Promise<void>((resolve) => ((window as unknown as { __release: () => void }).__release = resolve)))
    })
    const title = '[Dữ liệu thử] Lưu tay giữa lúc tự lưu'
    await page.getByLabel('Tiêu đề').fill(title)
    await page.locator('#note-body').fill('Nội dung')
    await expect(page.getByTestId('autosave-status')).toHaveText('Đang tự lưu…', { timeout: 10_000 })
    await page.locator('#note-body').press('Control+s')
    await holder.evaluate(() => (window as unknown as { __release: () => void }).__release())
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const notes = (await readStore(page)).notes.filter((n) => n.title === title)
    expect(notes, 'đúng một ghi chú').toHaveLength(1)
    expect(notes[0].body).toBe('Nội dung')
  })

  test('menu "[[" đang mở mà con trỏ di chuyển đi chỗ khác (Home) thì Enter không chèn nhầm', async ({ page }) => {
    await page.goto('/')
    await createNote(page, { title: '[Dữ liệu thử] Đích liên kết' })
    await page.goto('/#/notes/new')
    const body = page.locator('#note-body')
    await body.pressSequentially('abc [[dich')
    await expect(page.getByTestId('link-menu')).toBeVisible()
    await body.press('Home')
    await expect(page.getByTestId('link-menu')).toHaveCount(0)
    await body.press('Enter')
    await expect(body).toHaveValue('\nabc [[dich')
  })
})

test.describe('M2 · Tìm nhanh, phím tắt, danh sách, xuất', () => {
  test('Ctrl+K tìm không dấu ra ghi chú và lệnh; phím N mở ghi nhanh; ? mở danh sách phím tắt', async ({ page }) => {
    await page.goto('/')
    const id = await createNote(page, { title: '[Dữ liệu thử] Chữ ký webhook', body: 'Xác thực chữ ký bằng HMAC' })
    await page.goto('/')
    await page.locator('body').press('Control+k')
    const palette = page.getByRole('dialog', { name: 'Tìm nhanh' })
    await expect(palette).toBeVisible()
    await palette.getByRole('combobox').fill('hmac xac thuc')
    await expect(palette.getByTestId('palette-results')).toContainText('[Dữ liệu thử] Chữ ký webhook')
    await palette.getByRole('combobox').press('Enter')
    await expect(page).toHaveURL(new RegExp(`#/notes/${id}$`))

    await page.locator('body').press('Control+k')
    await palette.getByRole('combobox').fill('thung rac')
    await expect(palette.getByRole('option').first()).toContainText('Mở Thùng rác')
    await palette.getByRole('combobox').press('Enter')
    await expect(page).toHaveURL(/#\/trash$/)

    await page.goto('/')
    await page.locator('body').press('n')
    await expect(page.getByRole('dialog', { name: 'Ghi nhanh' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Ghi nhanh' })).toBeHidden()
    await page.locator('body').press('Shift+Slash')
    await expect(page.getByRole('dialog', { name: 'Phím tắt' })).toContainText('Ghi nhanh')
  })

  test('danh sách ghi chú: lọc yêu thích, sắp xếp tên, xem dạng thẻ; giữ lựa chọn trên URL khi tải lại', async ({ page }) => {
    await page.goto('/')
    await createNote(page, { title: '[Dữ liệu thử] Zeta Bê' })
    await page.getByRole('button', { name: 'Yêu thích' }).click()
    await expectToast(page, 'Đã thêm vào Yêu thích.')
    await createNote(page, { title: '[Dữ liệu thử] Zeta An' })

    await page.goto('/#/notes')
    const rows = page.getByTestId('note-row')
    await page.getByLabel('Tìm ghi chú theo tiêu đề và nội dung').fill('zeta')
    await expect(rows).toHaveCount(2)
    await page.getByLabel('Chỉ yêu thích').check()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('[Dữ liệu thử] Zeta Bê')
    await page.getByLabel('Chỉ yêu thích').uncheck()
    await page.getByLabel('Sắp xếp ghi chú').selectOption({ label: 'Tên A–Z' })
    await expect(rows.first()).toContainText('[Dữ liệu thử] Zeta An')
    await page.getByRole('button', { name: 'Xem dạng thẻ' }).click()
    await expect(page.getByTestId('notes-list')).toHaveAttribute('data-view', 'grid')
    await expect(page).toHaveURL(/sort=title/)
    await page.reload()
    await expect(page.getByTestId('notes-list')).toHaveAttribute('data-view', 'grid')
    await expect(page.getByLabel('Sắp xếp ghi chú')).toHaveValue('title')
  })

  test('xuất: .md của một ghi chú (có frontmatter), .zip toàn bộ ghi chú; bản in chỉ còn nội dung', async ({ page }) => {
    await page.goto('/')
    const title = '[Dữ liệu thử] Xuất Markdown'
    await createNote(page, { title, body: '## Mục\n\nNội dung xuất', tags: 'xuat' })
    const mdPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Tải .md' }).click()
    const md = await mdPromise
    expect(md.suggestedFilename()).toBe('du-lieu-thu-xuat-markdown.md')
    const mdText = readFileSync(await md.path(), 'utf8')
    expect(mdText.startsWith('---\ntitle: "[Dữ liệu thử] Xuất Markdown"')).toBe(true)
    expect(mdText).toContain('## Mục\n\nNội dung xuất')

    // Bản in: không có thanh điều hướng hay nút thao tác, chỉ nội dung.
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByRole('link', { name: 'Sửa ghi chú' })).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toBeHidden()
    await expect(page.getByText('Nội dung xuất')).toBeVisible()
    await page.emulateMedia({ media: 'screen' })

    await page.goto('/#/data')
    const zipPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Xuất ghi chú (.zip Markdown)' }).click()
    const zip = await zipPromise
    expect(zip.suggestedFilename()).toMatch(/^duydev-ai-lab-ghi-chu-\d{4}-\d{2}-\d{2}\.zip$/)
    const entries = unzipSync(new Uint8Array(readFileSync(await zip.path())))
    expect(Object.keys(entries)).toContain('chua-phan-loai/du-lieu-thu-xuat-markdown.md')
    expect(strFromU8(entries['chua-phan-loai/du-lieu-thu-xuat-markdown.md'])).toContain('Nội dung xuất')
    // Ghi chú mẫu nằm trong thư mục theo chủ đề của nó.
    expect(Object.keys(entries).some((p) => p.startsWith('api-http-json-va-webhook/'))).toBe(true)
  })
})
