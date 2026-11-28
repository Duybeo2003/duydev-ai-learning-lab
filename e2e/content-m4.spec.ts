import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { createNote, expect, expectNoHorizontalOverflow, expectToast, readStore, screenshotPath, test } from './helpers.ts'

/** Mốc M4: ảnh trong ghi chú, sao lưu kèm ảnh, thư viện tài liệu, tự sao lưu vào file, nhắc sao lưu. Tiền tố "[Dữ liệu thử]". */

/** Ảnh PNG vẽ bằng canvas ngay trong trình duyệt (không tải gì từ mạng). */
async function makePng(page: Page, width: number, height: number): Promise<Buffer> {
  const b64 = await page.evaluate(
    ([w, h]) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const x = c.getContext('2d')!
      x.fillStyle = '#0f766e'
      x.fillRect(0, 0, w, h)
      x.fillStyle = '#ffffff'
      x.fillRect(w / 8, h / 8, w / 2, h / 2)
      return c.toDataURL('image/png').split(',')[1]
    },
    [width, height],
  )
  return Buffer.from(b64, 'base64')
}

async function readAssets(page: Page): Promise<Array<{ id: string; type: string; size: number; width: number; height: number }>> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('duydev-ai-lab')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const all = await new Promise<Array<{ id: string; type: string; size: number; width: number; height: number }>>((resolve, reject) => {
      const r = db.transaction('assets', 'readonly').objectStore('assets').getAll()
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    db.close()
    return all.map(({ id, type, size, width, height }) => ({ id, type, size, width, height }))
  })
}

async function clearAssetStore(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('duydev-ai-lab')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('assets', 'readwrite')
      tx.objectStore('assets').clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })
}

async function download(page: Page, click: () => Promise<void>) {
  const pending = page.waitForEvent('download')
  await click()
  const file = await pending
  return { name: file.suggestedFilename(), path: (await file.path())! }
}

/** Ảnh hiển thị thật (đã nạp xong từ blob:). */
async function expectImagesLoaded(page: Page, count: number) {
  const images = page.locator('main img[data-asset-id]')
  await expect(images).toHaveCount(count)
  for (let i = 0; i < count; i++) {
    await expect(images.nth(i)).toHaveAttribute('src', /^blob:/)
    await expect.poll(() => images.nth(i).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
  }
}

test.describe('M4 · Ảnh trong ghi chú và sao lưu kèm ảnh', () => {
  test('chọn file ảnh (nén ≤1600px, WebP) và dán ảnh → hiển thị bằng blob:, không request ngoài; sao lưu, .zip và nhập lại đều có ảnh', async ({ page }, info) => {
    await page.goto('/#/notes/new')
    await page.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Ghi chú có ảnh')
    const body = page.locator('#note-body')
    await body.fill('Sơ đồ:\n')
    await page.getByTestId('note-body-image-input').setInputFiles({ name: 'so-do he thong.png', mimeType: 'image/png', buffer: await makePng(page, 2400, 1200) })
    await expect(body).toHaveValue(/!\[so-do he thong\]\(asset:[A-Za-z0-9_-]+\)/)
    let assets = await readAssets(page)
    expect(assets).toHaveLength(1)
    expect(assets[0]).toMatchObject({ type: 'image/webp', width: 1600, height: 800 })

    // Dán HAI ảnh liền nhau từ clipboard (ảnh thứ hai đến khi ảnh đầu còn đang nén → được xếp hàng, không bị bỏ).
    await body.evaluate(async (el: HTMLTextAreaElement) => {
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
      const c = document.createElement('canvas')
      c.width = 60
      c.height = 40
      c.getContext('2d')!.fillRect(0, 0, 30, 20)
      const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b!), 'image/png'))
      for (const name of ['anh dan.png', 'anh dan 2.png']) {
        const dt = new DataTransfer()
        dt.items.add(new File([blob], name, { type: 'image/png' }))
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
      }
    })
    await expect(body).toHaveValue(/!\[anh dan\]\(asset:[A-Za-z0-9_-]+\)/)
    await expect(body).toHaveValue(/!\[anh dan 2\]\(asset:[A-Za-z0-9_-]+\)/)
    // GIF (có thể là ảnh động) được giữ nguyên, không vẽ lại thành ảnh tĩnh.
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')
    await page.getByTestId('note-body-image-input').setInputFiles({ name: 'dong.gif', mimeType: 'image/gif', buffer: gif })
    await expect(body).toHaveValue(/!\[dong\]\(asset:[A-Za-z0-9_-]+\)/)
    assets = await readAssets(page)
    expect(assets).toHaveLength(4)
    expect(assets.find((a) => a.type === 'image/gif')).toMatchObject({ size: gif.length })

    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expectToast(page, 'Đã lưu ghi chú.')
    const noteId = page.url().split('#/notes/')[1]
    await expectImagesLoaded(page, 4)
    await page.screenshot({ path: screenshotPath(`note-images-${info.project.name}`), fullPage: true })

    // Sao lưu JSON kèm ảnh.
    await page.goto('/#/data')
    const backup = await download(page, () => page.getByRole('button', { name: 'Xuất bản sao lưu (JSON)' }).click())
    await expectToast(page, /kèm 4 ảnh/)
    const json = JSON.parse(readFileSync(backup.path, 'utf8'))
    expect(Object.keys(json.assets).sort()).toEqual(assets.map((a) => a.id).sort())
    for (const url of Object.values(json.assets) as string[]) expect(url).toMatch(/^data:image\/(webp|png|gif);base64,/)

    // .zip Markdown: ảnh nằm trong assets/, link trong .md trỏ đường dẫn tương đối.
    const zip = await download(page, () => page.getByRole('button', { name: 'Xuất ghi chú (.zip Markdown)' }).click())
    const files = unzipSync(readFileSync(zip.path))
    const webp = assets.find((a) => a.type === 'image/webp')!
    expect(files[`assets/${webp.id}.webp`]?.length).toBe(webp.size)
    const md = Object.entries(files).find(([path]) => path.endsWith('.md') && strFromU8(files[path]).includes('Ghi chú có ảnh'))!
    expect(strFromU8(md[1])).toContain(`](../assets/${webp.id}.webp)`)

    // Mất kho ảnh rồi nhập lại (thay thế): ảnh được ghi lại từ file sao lưu.
    await clearAssetStore(page)
    await page.goto(`/#/notes/${noteId}`)
    await expect(page.locator('[data-asset-missing]')).toHaveCount(4)
    await page.goto('/#/data')
    await page.getByTestId('import-file').setInputFiles(backup.path)
    await expect(page.getByTestId('import-preview')).toContainText('4 ảnh')
    await page.getByLabel(/^Thay thế:/).check()
    await page.getByTestId('import-preview').getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    await expectToast(page, 'Đã thay thế dữ liệu.')
    expect(await readAssets(page)).toHaveLength(4)
    await page.goto(`/#/notes/${noteId}`)
    await expectImagesLoaded(page, 4)

    // "Xóa toàn bộ dữ liệu" xóa cả ảnh trong kho.
    await page.goto('/#/data')
    await page.locator('#data').getByRole('button', { name: 'Xóa toàn bộ dữ liệu' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa toàn bộ' }).click()
    await expectToast(page, 'Đã xóa toàn bộ dữ liệu.')
    expect(await readAssets(page)).toEqual([])
  })
})

test.describe('M4 · Thư viện tài liệu', () => {
  test('thêm (chỉ link http/https), lọc, đổi trạng thái, tạo ghi chú tóm tắt từ tài liệu, thùng rác; không tải gì từ link', async ({ page }, info) => {
    await page.goto('/#/resources')
    await page.locator('#resources').getByRole('button', { name: 'Thêm tài liệu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Thêm tài liệu' })
    await dialog.getByLabel('Tên tài liệu').fill('[Dữ liệu thử] Agent Skills overview')
    await dialog.getByLabel('Link').fill('javascript:alert(1)')
    await dialog.getByRole('button', { name: 'Lưu tài liệu' }).click()
    await expect(dialog.getByText(/Link phải bắt đầu bằng http/)).toBeVisible()
    await dialog.getByLabel('Link').fill('https://example.com/agent-skills')
    await dialog.getByLabel('Loại').selectOption({ label: 'Tài liệu kỹ thuật' })
    await dialog.getByLabel('Trạng thái đọc').selectOption({ label: 'Đang đọc' })
    await dialog.getByLabel('Chủ đề').selectOption({ label: 'Claude Skills là gì và khi nào cần sử dụng' })
    await dialog.getByLabel('Đánh giá').selectOption('4')
    await dialog.getByLabel('Đoạn trích').fill('Skill là một thư mục có SKILL.md\n\nClaude chỉ nạp khi cần')
    await dialog.getByRole('button', { name: 'Lưu tài liệu' }).click()
    await expectToast(page, 'Đã thêm "[Dữ liệu thử] Agent Skills overview".')

    const rows = page.getByTestId('resource-row')
    const row = rows.filter({ hasText: '[Dữ liệu thử] Agent Skills overview' })
    await expect(row).toContainText('Đang đọc')
    await expect(row).toContainText('2 đoạn trích')
    await expect(row.getByLabel('Đánh giá 4/5')).toBeVisible()
    await expect(row.getByRole('link', { name: /^\[Dữ liệu thử\] Agent Skills overview/ })).toHaveAttribute('href', 'https://example.com/agent-skills')

    await page.getByLabel('Lọc theo trạng thái đọc').selectOption({ label: 'Xong' })
    await expect(row).toHaveCount(0)
    await page.getByLabel('Lọc theo trạng thái đọc').selectOption('')
    await page.getByLabel('Tìm tài liệu').fill('example.com/agent')
    await expect(rows).toHaveCount(1)
    await page.getByLabel('Tìm tài liệu').fill('')

    await row.getByLabel('Trạng thái đọc của [Dữ liệu thử] Agent Skills overview').selectOption({ label: 'Xong' })
    await expectToast(page, 'Đã chuyển "[Dữ liệu thử] Agent Skills overview" sang Xong.')
    await expectNoHorizontalOverflow(page)
    await page.screenshot({ path: screenshotPath(`resources-${info.project.name}`), fullPage: true })

    // Ctrl+K khi đang ở trang Tài liệu: chọn một tài liệu thì ô tìm được điền theo tài liệu đó.
    await page.locator('body').press('Control+k')
    await page.getByRole('combobox', { name: 'Tìm ghi chú, chủ đề, skill, workflow hoặc lệnh' }).fill('example.com/agent')
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Tìm tài liệu')).toHaveValue('[Dữ liệu thử] Agent Skills overview')
    await expect(rows).toHaveCount(1)
    await page.getByLabel('Tìm tài liệu').fill('')

    // Ghi chú tóm tắt từ tài liệu: khung có sẵn, người dùng tự viết.
    await row.getByRole('link', { name: 'Tạo ghi chú từ "[Dữ liệu thử] Agent Skills overview"' }).click()
    await expect(page).toHaveURL(/#\/notes\/new\?resource=/)
    await expect(page.getByLabel('Tiêu đề')).toHaveValue('Tóm tắt: [Dữ liệu thử] Agent Skills overview')
    await expect(page.locator('#note-body')).toHaveValue(/> Skill là một thư mục có SKILL\.md/)
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expectToast(page, 'Đã lưu ghi chú.')
    const note = (await readStore(page)).notes.find((n) => n.title === 'Tóm tắt: [Dữ liệu thử] Agent Skills overview')!
    expect(note.topicId).not.toBeNull()
    await page.goto('/#/resources')
    await expect(row).toContainText('1 ghi chú')

    // Trang chủ đề liệt kê tài liệu; thùng rác.
    await page.goto(`/#/roadmap/${note.topicId}`)
    await expect(page.getByRole('link', { name: '[Dữ liệu thử] Agent Skills overview', exact: true })).toBeVisible()
    await expect(page.getByTestId('topic-notes')).toContainText('Tóm tắt: [Dữ liệu thử] Agent Skills overview')
    await page.goto('/#/resources')
    await row.getByRole('button', { name: 'Xóa "[Dữ liệu thử] Agent Skills overview"' }).click()
    await expectToast(page, 'Đã chuyển "[Dữ liệu thử] Agent Skills overview" vào thùng rác.')
    await expect(row).toHaveCount(0)
    await page.goto('/#/trash')
    await expect(page.getByTestId('trash-list')).toContainText('[Dữ liệu thử] Agent Skills overview')
    await page.getByTestId('trash-list').getByRole('button', { name: 'Khôi phục' }).click()
    await page.goto('/#/resources')
    await expect(row).toHaveCount(1)

    // Điện thoại: Tài liệu nằm trong "Thêm".
    const sidebar = page.getByRole('navigation', { name: 'Điều hướng chính' })
    if (!(await sidebar.isVisible())) {
      await page.goto('/')
      await page.getByRole('navigation', { name: 'Điều hướng', exact: true }).getByRole('button', { name: 'Thêm' }).click()
      await page.getByRole('dialog', { name: 'Các mục khác' }).getByRole('link', { name: 'Tài liệu' }).click()
      await expect(page).toHaveURL(/#\/resources$/)
    }
  })
})

test.describe('M4 · Tự sao lưu vào file và nhắc sao lưu', () => {
  test('chọn file (giả lập hộp chọn bằng file thật trong OPFS): ghi ngay, ghi lại sau mỗi lần lưu; mất quyền thì báo và cho phép lại', async ({ page }) => {
    // Hộp chọn file của hệ điều hành không tự động hóa được: thay bằng một file thật trong Origin Private File System.
    await page.addInitScript(() => {
      ;(window as unknown as { showSaveFilePicker: () => Promise<FileSystemFileHandle> }).showSaveFilePicker = async () =>
        (await navigator.storage.getDirectory()).getFileHandle('tu-dong.json', { create: true })
    })
    const readFile = () =>
      page.evaluate(async () => {
        const dir = await navigator.storage.getDirectory()
        try {
          return await (await (await dir.getFileHandle('tu-dong.json')).getFile()).text()
        } catch {
          return ''
        }
      })

    await page.goto('/#/data')
    await page.getByRole('button', { name: 'Chọn file tự sao lưu…' }).click()
    await expectToast(page, 'Đã bật tự sao lưu vào "tu-dong.json".')
    await expect(page.getByTestId('auto-backup-status')).toContainText('tu-dong.json')
    await expect(page.getByTestId('auto-backup-status')).toContainText('Lần ghi gần nhất')
    const first = JSON.parse(await readFile())
    expect(first).toMatchObject({ kind: 'website-backup', schemaVersion: 3 })
    await expect(page.getByTestId('persist-status')).toContainText('Lưu trữ lâu dài')

    await createNote(page, { title: '[Dữ liệu thử] Sau khi bật tự sao lưu', body: 'x' })
    await expect.poll(readFile, { timeout: 15_000 }).toContain('[Dữ liệu thử] Sau khi bật tự sao lưu')

    // Mất quyền ghi (như sau khi mở lại trình duyệt): báo trên Hôm nay, bấm cho phép thì ghi tiếp.
    await page.evaluate(() => {
      const w = window as unknown as { __granted: boolean }
      w.__granted = false
      const proto = FileSystemHandle.prototype as unknown as Record<string, unknown>
      proto.queryPermission = async () => (w.__granted ? 'granted' : 'prompt')
      proto.requestPermission = async () => {
        w.__granted = true
        return 'granted'
      }
    })
    await page.evaluate(() => (location.hash = '#/notes/new'))
    await page.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Khi mất quyền')
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expectToast(page, 'Đã lưu ghi chú.')
    await page.evaluate(() => (location.hash = '#/'))
    await expect(page.getByTestId('auto-backup-paused')).toBeVisible({ timeout: 15_000 })
    expect(await readFile()).not.toContain('[Dữ liệu thử] Khi mất quyền')
    await page.getByRole('button', { name: 'Cho phép ghi "tu-dong.json"' }).click()
    await expect.poll(readFile, { timeout: 15_000 }).toContain('[Dữ liệu thử] Khi mất quyền')
    await expect(page.getByTestId('auto-backup-paused')).toHaveCount(0)
  })

  test('nhắc sao lưu: chỉ khi có dữ liệu thật đã quá 7 ngày chưa sao lưu; xuất xong thì hết nhắc', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-01T09:00:00+07:00') })
    await page.goto('/')
    await expect(page.getByTestId('backup-reminder')).toHaveCount(0)
    await createNote(page, { title: '[Dữ liệu thử] Ghi chú cần sao lưu', body: 'x' })
    await page.goto('/')
    await expect(page.getByTestId('backup-reminder')).toHaveCount(0)
    await page.clock.fastForward(8 * 86_400_000)
    await page.reload()
    const reminder = page.getByTestId('backup-reminder')
    await expect(reminder).toContainText('Bạn chưa sao lưu lần nào')
    const file = await download(page, () => reminder.getByRole('button', { name: 'Xuất sao lưu ngay' }).click())
    expect(file.name).toMatch(/^duydev-ai-lab-backup-2026-11-09\.json$/)
    await expect(reminder).toHaveCount(0)
    expect((await readStore(page)).meta.lastBackupAt).not.toBeNull()
  })
})
