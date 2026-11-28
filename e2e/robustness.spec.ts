import { readFileSync } from 'node:fs'
import { createNote, expect, expectClean, expectToast, failStoreWrites, readStore, test, watch } from './helpers.ts'

test.describe('Lỗi lưu', () => {
  test('hết dung lượng: không báo "Đã lưu", giữ nội dung đang soạn, dữ liệu cũ nguyên vẹn, bản nháp khôi phục được', async ({ page }) => {
    await page.goto('/#/notes/new')
    await page.getByLabel('Tiêu đề').fill('Bài sẽ lỗi khi lưu')
    await page.getByLabel('Nội dung', { exact: true }).fill('Nội dung quan trọng không được mất')
    await page.waitForTimeout(600) // để bản nháp tạm kịp lưu vào sessionStorage
    const before = await readStore(page)
    const restore = await failStoreWrites(page)
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(page.getByText('Bộ nhớ trình duyệt đã đầy').first()).toBeVisible()
    await expect(page.locator('[data-toast="success"]')).toHaveCount(0)
    await expect(page.getByLabel('Tiêu đề')).toHaveValue('Bài sẽ lỗi khi lưu')
    await expect(page).toHaveURL(/#\/notes\/new$/)
    await restore()
    const after = await readStore(page)
    expect(after.notes.map((n) => n.title)).not.toContain('Bài sẽ lỗi khi lưu')
    expect(after.meta.revision).toBe(before.meta.revision)

    page.on('dialog', (d) => void d.accept())
    await page.reload()
    await expect(page.getByText('Có bản nháp chưa lưu')).toBeVisible()
    await page.getByRole('button', { name: 'Khôi phục bản nháp' }).click()
    await expect(page.getByLabel('Tiêu đề')).toHaveValue('Bài sẽ lỗi khi lưu')
    await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue('Nội dung quan trọng không được mất')
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Bài sẽ lỗi khi lưu' })).toBeVisible()
    await expectToast(page, 'Đã lưu ghi chú.')
  })
})

test.describe('Nhiều tab', () => {
  test('2 tab cùng chờ khóa ghi rồi lưu 2 bài khác nhau: tab sau đọc bản mới nhất, cả hai bài đều còn', async ({ page, context }) => {
    const reqB: string[] = []
    const reqC: string[] = []
    const pageB = await context.newPage()
    const pageC = await context.newPage()
    await watch(pageB, reqB)
    await watch(pageC, reqC)
    await page.goto('/#/notes/new')
    await pageB.goto('/#/notes/new')
    await pageC.goto('/')
    await expect(pageC.getByRole('heading', { level: 1 })).toBeVisible()
    await page.getByLabel('Tiêu đề').fill('Bài từ tab A')
    await pageB.getByLabel('Tiêu đề').fill('Bài từ tab B')

    // Tab C giữ khóa ghi để hai tab A, B bắt đầu ghi cùng lúc.
    await pageC.evaluate(() => {
      void navigator.locks.request('duydev-ai-lab:write', () => new Promise<void>((resolve) => ((window as unknown as { __release: () => void }).__release = resolve)))
    })
    await expect.poll(() => pageC.evaluate(async () => (await navigator.locks.query()).held?.length ?? 0)).toBe(1)
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await pageB.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect.poll(() => pageC.evaluate(async () => (await navigator.locks.query()).pending?.length ?? 0)).toBe(2)
    await pageC.evaluate(() => (window as unknown as { __release: () => void }).__release())

    await expect(page.getByRole('heading', { level: 1, name: 'Bài từ tab A' })).toBeVisible()
    await expect(pageB.getByRole('heading', { level: 1, name: 'Bài từ tab B' })).toBeVisible()
    const titles = (await readStore(page)).notes.map((n) => n.title)
    expect(titles).toEqual(expect.arrayContaining(['Bài từ tab A', 'Bài từ tab B']))
    await page.reload()
    await page.goto('/#/notes')
    await expect(page.getByTestId('notes-list')).toContainText('Bài từ tab A')
    await expect(page.getByTestId('notes-list')).toContainText('Bài từ tab B')
    // Tab C (mở từ trước) nhận được thay đổi qua BroadcastChannel mà không cần tải lại.
    await pageC.goto('/#/notes')
    await expect(pageC.getByTestId('notes-list')).toContainText('Bài từ tab B')
    await expectClean(pageB, reqB)
    await expectClean(pageC, reqC)
  })

  test('cùng sửa một ghi chú: báo xung đột, không ghi đè ngầm; xác nhận ghi đè đã cũ bị từ chối khi tab kia sửa tiếp', async ({ page, context }) => {
    await page.goto('/')
    const id = await createNote(page, { title: 'Bài dùng chung', body: 'Bản gốc' })
    const body = async () => (await readStore(page)).notes.find((n) => n.title === 'Bài dùng chung')?.body
    const reqB: string[] = []
    const pageB = await context.newPage()
    await watch(pageB, reqB)
    await page.goto(`/#/notes/${id}/edit`)
    await pageB.goto(`/#/notes/${id}/edit`)
    await page.getByLabel('Nội dung', { exact: true }).fill('Bản của tab A')
    await pageB.getByLabel('Nội dung', { exact: true }).fill('Bản của tab B lần 1')
    await pageB.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(pageB.getByText('Bản của tab B lần 1')).toBeVisible()
    await expect(page.getByText('Ghi chú vừa được thay đổi ở tab khác')).toBeVisible()

    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    const conflict = page.getByRole('dialog', { name: 'Ghi chú vừa được sửa ở tab khác' })
    await expect(conflict).toBeVisible()
    expect(await body()).toBe('Bản của tab B lần 1')

    // Trong lúc hộp thoại của tab A đang mở, tab B sửa tiếp.
    await pageB.getByRole('link', { name: 'Sửa ghi chú' }).click()
    await pageB.getByLabel('Nội dung', { exact: true }).fill('Bản của tab B lần 2')
    await pageB.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(pageB.getByText('Bản của tab B lần 2')).toBeVisible()

    // Xác nhận ghi đè dựa trên bản đã cũ → bị từ chối, báo xung đột mới.
    await conflict.getByRole('button', { name: 'Ghi đè bằng bản của tôi' }).click()
    await expect(page.getByRole('dialog', { name: 'Ghi chú vừa được sửa ở tab khác' })).toBeVisible()
    expect(await body()).toBe('Bản của tab B lần 2')
    await page.getByRole('dialog').getByRole('button', { name: 'Tiếp tục sửa' }).click()
    await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue('Bản của tab A')

    // Lần này không ai sửa tiếp: ghi đè thành công.
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await page.getByRole('dialog', { name: 'Ghi chú vừa được sửa ở tab khác' }).getByRole('button', { name: 'Ghi đè bằng bản của tôi' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Bài dùng chung' })).toBeVisible()
    expect(await body()).toBe('Bản của tab A')
    await expectClean(pageB, reqB)
  })

  test('ghi chú bị chuyển vào thùng rác rồi xóa vĩnh viễn ở tab khác: báo rõ từng bước, có lựa chọn lưu thành bản mới', async ({ page, context }) => {
    await page.goto('/')
    const id = await createNote(page, { title: 'Bài sẽ bị xóa', body: 'Gốc' })
    const pageB = await context.newPage()
    await page.goto(`/#/notes/${id}/edit`)
    await page.getByLabel('Nội dung', { exact: true }).fill('Nội dung tôi đang soạn')
    await pageB.goto(`/#/notes/${id}`)
    await pageB.getByRole('button', { name: 'Xóa', exact: true }).click()
    await expect(pageB).toHaveURL(/#\/notes$/)
    await expect(page.getByText('Ghi chú vừa được chuyển vào thùng rác ở tab khác')).toBeVisible()

    await pageB.goto('/#/trash')
    await pageB.getByTestId('trash-list').getByRole('button', { name: 'Xóa vĩnh viễn' }).click()
    await pageB.getByRole('dialog').getByRole('button', { name: 'Xóa vĩnh viễn' }).click()
    await expect(page.getByText('Ghi chú đã bị xóa ở tab khác')).toBeVisible()
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await page.getByRole('dialog', { name: 'Ghi chú đã bị xóa ở tab khác' }).getByRole('button', { name: 'Lưu thành bản mới' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Bài sẽ bị xóa' })).toBeVisible()
    expect(page.url()).not.toContain(id)
    expect((await readStore(page)).notes.find((n) => n.title === 'Bài sẽ bị xóa')?.body).toBe('Nội dung tôi đang soạn')
  })

  test('thay thế dữ liệu khi tab khác vừa lưu: từ chối, tính lại bản xem trước, xác nhận lại mới ghi', async ({ page, context }) => {
    await page.goto('/#/data')
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Xuất bản sao lưu (JSON)' }).click()
    const file = await (await downloadPromise).path()
    expect(JSON.parse(readFileSync(file, 'utf8')).kind).toBe('website-backup')
    await expectToast(page, 'Đã tạo file sao lưu')
    await page.getByTestId('import-file').setInputFiles(file)
    await page.getByLabel(/^Thay thế:/).check()
    await page.getByTestId('import-preview').getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Thay thế toàn bộ dữ liệu?' })
    await expect(dialog).toBeVisible()

    const pageB = await context.newPage()
    await createNote(pageB, { title: 'Bài lưu chen giữa' })

    await dialog.getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    await expect(page.getByText('Dữ liệu vừa thay đổi ở tab khác trong lúc bạn xem trước')).toBeVisible()
    expect((await readStore(page)).notes.map((n) => n.title)).toContain('Bài lưu chen giữa')

    await page.getByTestId('import-preview').getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    await page.getByRole('dialog', { name: 'Thay thế toàn bộ dữ liệu?' }).getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    await expectToast(page, 'Đã thay thế dữ liệu.')
    expect((await readStore(page)).notes.map((n) => n.title)).not.toContain('Bài lưu chen giữa')
  })

  test('bản nháp còn sau khi tải lại trong cùng phiên tab', async ({ page }) => {
    await page.goto('/#/skills/new')
    await page.getByLabel('Tên skill').fill('Skill đang soạn dở')
    await page.waitForTimeout(600)
    page.on('dialog', (d) => void d.accept())
    await page.reload()
    await expect(page.getByText('Có bản nháp chưa lưu')).toBeVisible()
    await page.getByRole('button', { name: 'Khôi phục bản nháp' }).click()
    await expect(page.getByLabel('Tên skill')).toHaveValue('Skill đang soạn dở')
  })
})
