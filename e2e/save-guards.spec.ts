import type { Page } from '@playwright/test'
import { corruptStore, createNote, expect, expectClean, expectToast, openHome, readStore, test, watch } from './helpers.ts'

/**
 * Ca nghiệm thu F11 cho 2 lỗi code-review:
 * - #4: Ctrl+S khi đang lưu hoặc ở chế độ chỉ đọc không được gửi thêm lệnh ghi;
 * - #7: tab khác lưu → tab đang chỉ đọc cập nhật trạng thái ghi và thông báo, bản nháp còn, không ghi đè dữ liệu mới.
 *
 * "Lệnh ghi" được đếm trực tiếp: mỗi lần commit()/bootstrap() đều xin khóa Web Locks `duydev-ai-lab:write`,
 * nên bộ đếm bọc LockManager.prototype.request đếm đúng số lần ứng dụng cố ghi.
 * Mọi nội dung dùng tiền tố "[Dữ liệu thử]".
 */
const WRITE_LOCK = 'duydev-ai-lab:write'

async function countWriteLocks(page: Page) {
  await page.addInitScript((lockName) => {
    const w = window as unknown as { __writeLockRequests: number }
    w.__writeLockRequests = 0
    const original = LockManager.prototype.request as (...args: unknown[]) => Promise<unknown>
    LockManager.prototype.request = function (this: LockManager, ...args: unknown[]) {
      if (args[0] === lockName) w.__writeLockRequests++
      return original.apply(this, args)
    } as LockManager['request']
  }, WRITE_LOCK)
}
const writeLocks = (page: Page) => page.evaluate(() => (window as unknown as { __writeLockRequests: number }).__writeLockRequests)

const stored = readStore
/** Bản ghi hỏng thử nghiệm còn nguyên trong kho (không bị ghi đè hay xóa). */
const corruptRecordKept = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('duydev-ai-lab')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const value = await new Promise((resolve) => {
      const req = db.transaction('notes', 'readonly').objectStore('notes').get('du-lieu-thu-hong')
      req.onsuccess = () => resolve(req.result)
    })
    db.close()
    return value !== undefined
  })

/** Tab khác giữ khóa ghi để lần lưu của tab đang thử phải chờ (trạng thái "đang lưu" kéo dài). */
async function holdWriteLock(holder: Page) {
  await holder.evaluate((lockName) => {
    void navigator.locks.request(lockName, () => new Promise<void>((resolve) => ((window as unknown as { __release: () => void }).__release = resolve)))
  }, WRITE_LOCK)
  await expect.poll(() => holder.evaluate(async () => (await navigator.locks.query()).held?.length ?? 0)).toBe(1)
}
const releaseWriteLock = (holder: Page) => holder.evaluate(() => (window as unknown as { __release: () => void }).__release())

/** Mở trình soạn ghi chú mới khi kho có bản ghi hỏng → ứng dụng ở chế độ chỉ đọc, giữ nguyên bản hỏng. */
async function openReadonlyEditor(page: Page) {
  await openHome(page) // khởi tạo dữ liệu
  await corruptStore(page)
  await page.goto('/#/notes/new')
  await page.reload()
  await expect(page.getByText('Dữ liệu đang lưu không đọc được')).toBeVisible()
  await expect(page.locator('[data-storage-notices]')).toHaveAttribute('data-writable', 'false')
  await expect(page.getByText('Ứng dụng đang không ghi được dữ liệu')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu ghi chú' })).toBeDisabled()
}

test.describe('Chốt lưu: Ctrl+S và tab khác lưu (F11)', () => {
  test('Ctrl+S nhiều lần khi đang lưu: chỉ 1 lệnh ghi, không tạo bài trùng', async ({ page, context }) => {
    await countWriteLocks(page)
    await page.goto('/#/notes/new')
    await expect(page.getByRole('button', { name: 'Lưu ghi chú' })).toBeEnabled()
    const title = '[Dữ liệu thử] Ctrl+S khi đang lưu'
    await page.getByLabel('Tiêu đề').fill(title)
    await page.getByLabel('Nội dung', { exact: true }).fill('[Dữ liệu thử] nội dung')
    const revisionBefore = (await stored(page)).meta.revision

    const reqHolder: string[] = []
    const holder = await context.newPage()
    await watch(holder, reqHolder)
    await holder.goto('/')
    await expect(holder.getByRole('heading', { level: 1 })).toBeVisible()
    await holdWriteLock(holder)

    const before = await writeLocks(page)
    await page.getByLabel('Tiêu đề').press('Control+s')
    await expect.poll(() => writeLocks(page)).toBe(before + 1)
    await expect(page.getByRole('button', { name: 'Đang lưu…' })).toBeDisabled() // đang lưu (chờ khóa)
    await page.getByLabel('Tiêu đề').press('Control+s')
    await page.getByLabel('Nội dung', { exact: true }).press('Control+s')
    await page.keyboard.press('Control+s')
    await page.waitForTimeout(400)
    expect(await writeLocks(page), 'Ctrl+S trong lúc đang lưu không gửi thêm lệnh ghi').toBe(before + 1)

    await releaseWriteLock(holder)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expectToast(page, 'Đã lưu ghi chú.')
    await page.waitForTimeout(300)
    expect(await writeLocks(page)).toBe(before + 1)
    const data = await stored(page)
    expect(data.notes.filter((n) => n.title === title), 'không có bài trùng').toHaveLength(1)
    expect(data.meta.revision).toBe(revisionBefore + 1)
    await expectClean(holder, reqHolder)
  })

  test('chế độ chỉ đọc: Ctrl+S không gửi lệnh ghi, bản hỏng giữ nguyên, nội dung đang soạn còn', async ({ page }) => {
    await countWriteLocks(page)
    await openReadonlyEditor(page)
    await page.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Soạn khi chỉ đọc')
    await page.getByLabel('Nội dung', { exact: true }).fill('[Dữ liệu thử] không được mất')
    const before = await writeLocks(page)
    await page.getByLabel('Tiêu đề').press('Control+s')
    await page.keyboard.press('Control+s')
    await page.waitForTimeout(500)
    expect(await writeLocks(page), 'chỉ đọc: không gửi lệnh ghi').toBe(before)
    expect(await corruptRecordKept(page)).toBe(true)
    await expect(page.locator('[data-toast="success"]')).toHaveCount(0)
    await expect(page).toHaveURL(/#\/notes\/new$/)
    await expect(page.getByLabel('Tiêu đề')).toHaveValue('[Dữ liệu thử] Soạn khi chỉ đọc')
    await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue('[Dữ liệu thử] không được mất')
  })

  test('tab khác lưu: tab đang chỉ đọc cập nhật trạng thái ghi và thông báo, bản nháp còn, lưu không ghi đè dữ liệu mới', async ({ page, context }) => {
    await openReadonlyEditor(page)
    const titleA = '[Dữ liệu thử] Bài soạn ở tab A lúc chỉ đọc'
    await page.getByLabel('Tiêu đề').fill(titleA)
    await page.getByLabel('Nội dung', { exact: true }).fill('[Dữ liệu thử] nội dung tab A')
    await page.waitForTimeout(600) // để bản nháp tạm kịp lưu vào sessionStorage
    expect(await page.evaluate(() => Object.keys(sessionStorage).some((k) => k.endsWith('draft:notes:new')))).toBe(true)

    // Tab B: khôi phục dữ liệu rồi lưu một bài mới.
    const reqB: string[] = []
    const pageB = await context.newPage()
    await watch(pageB, reqB)
    await pageB.goto('/')
    await pageB.getByRole('button', { name: 'Bắt đầu lại với dữ liệu mới' }).click()
    await pageB.getByRole('dialog', { name: 'Bắt đầu lại với dữ liệu mới?' }).getByRole('button', { name: 'Bắt đầu lại' }).click()
    await expectToast(pageB, 'Đã bắt đầu lại với dữ liệu mới.')
    const titleB = '[Dữ liệu thử] Bài tab B lưu sau khi khôi phục'
    await createNote(pageB, { title: titleB, body: '[Dữ liệu thử] nội dung tab B' })
    const afterB = await stored(pageB)

    // Tab A: hết chỉ đọc, thông báo dữ liệu hỏng biến mất, nội dung đang soạn còn nguyên.
    await expect(page.getByText('Ứng dụng đang không ghi được dữ liệu')).toBeHidden()
    await expect(page.getByText('Dữ liệu đang lưu không đọc được')).toBeHidden()
    await expect(page.locator('[data-storage-notices]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Lưu ghi chú' })).toBeEnabled()
    await expect(page.getByLabel('Tiêu đề')).toHaveValue(titleA)
    await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue('[Dữ liệu thử] nội dung tab A')

    // Tab A lưu: dữ liệu tab B vừa ghi vẫn còn (không ghi đè bằng bản cũ trong bộ nhớ).
    await page.getByLabel('Tiêu đề').press('Control+s')
    await expect(page.getByRole('heading', { level: 1, name: titleA })).toBeVisible()
    await expectToast(page, 'Đã lưu ghi chú.')
    const final = await stored(page)
    expect(final.notes.map((n) => n.title)).toEqual(expect.arrayContaining([titleA, titleB]))
    expect(final.notes.find((n) => n.title === titleB)?.body).toBe('[Dữ liệu thử] nội dung tab B')
    expect(final.topics).toHaveLength(afterB.topics.length)
    expect(final.meta.revision).toBe(afterB.meta.revision + 1)
    await expectClean(pageB, reqB)
  })
})
