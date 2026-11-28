import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { Page } from '@playwright/test'
import { handle, type Env } from '../server/src/handler.ts'
import { createSqliteD1 } from '../server/testing/sqliteD1.ts'
import { SYNC_TEST_ORIGIN, expect, expectToast, readStore, screenshotPath, test } from './helpers.ts'

/**
 * Mốc M6: đồng bộ giữa hai máy qua máy chủ riêng. Máy chủ ở đây là CHÍNH handler của Worker, chạy trên Node với SQLite
 * (D1 cũng là SQLite) ở cổng 4176 — không gọi dịch vụ ngoài. Hai "máy" là hai bối cảnh trình duyệt có kho riêng.
 */
const TOKEN = 'ma-dong-bo-thu-e2e-dai-hon-24-ky-tu'

async function readBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return chunks.length ? Buffer.concat(chunks) : undefined
}

function startSyncServer(): Promise<{ server: Server; env: Env }> {
  const env: Env = { DB: createSqliteD1(), SYNC_TOKEN: TOKEN, ALLOWED_ORIGINS: 'http://localhost:4173' }
  const server = createServer(async (req, res) => {
    const headers = new Headers()
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
    const body = req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? undefined : await readBody(req)
    const response = await handle(new Request(`${SYNC_TEST_ORIGIN}${req.url}`, { method: req.method, headers, body: body ? new Uint8Array(body) : undefined }), env)
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  })
  return new Promise((resolve) => server.listen(4176, () => resolve({ server, env })))
}

async function connect(page: Page, token: string) {
  await page.goto('/#/data')
  const panel = page.getByTestId('sync-panel')
  await expect(panel.getByLabel('Địa chỉ máy chủ đồng bộ')).toHaveValue(SYNC_TEST_ORIGIN)
  await panel.getByLabel('Mã đồng bộ').fill(token)
  await panel.getByRole('button', { name: 'Kết nối máy này' }).click()
}

async function pngBuffer(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 120
    c.height = 80
    const x = c.getContext('2d')!
    x.fillStyle = '#0f766e'
    x.fillRect(0, 0, 120, 80)
    return c.toDataURL('image/png').split(',')[1]
  })
  return Buffer.from(b64, 'base64')
}

test.describe('M6 · Đồng bộ giữa các máy', () => {
  test('máy A đẩy lên (kèm ảnh); máy B dùng dữ liệu máy chủ (không trùng chủ đề gợi ý); sửa ở B → A nhận; xóa vào thùng rác lan sang máy kia', async ({
    page,
    browser,
  }, info) => {
    const { server } = await startSyncServer()
    const contextB = await browser.newContext({ ...info.project.use, baseURL: 'http://localhost:4173' })
    try {
      // Máy A: một ghi chú có ảnh.
      await page.goto('/#/notes/new')
      await page.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Ghi chú từ máy A')
      await page.locator('#note-body').fill('Nội dung viết trên máy A\n')
      await page.getByTestId('note-body-image-input').setInputFiles({ name: 'so do.png', mimeType: 'image/png', buffer: await pngBuffer(page) })
      await expect(page.locator('#note-body')).toHaveValue(/asset:/)
      await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
      await expectToast(page, 'Đã lưu ghi chú.')
      const noteId = page.url().split('#/notes/')[1]

      // Sai mã → báo lỗi, chưa lưu kết nối.
      await connect(page, 'ma-sai-nhung-du-dai-24-ky-tu-xx')
      await expect(page.getByTestId('sync-panel')).toContainText('Mã đồng bộ không đúng.')
      // Đúng mã, máy chủ trống → đẩy toàn bộ.
      await page.getByTestId('sync-panel').getByLabel('Mã đồng bộ').fill(TOKEN)
      await page.getByTestId('sync-panel').getByRole('button', { name: 'Kết nối máy này' }).click()
      await expectToast(page, /Đã đồng bộ: nhận 0 mục, gửi \d+ mục, ảnh: gửi 1, nhận 0/)
      await expect(page.getByTestId('sync-status')).toContainText('localhost:4176')
      const status = (await (await fetch(`${SYNC_TEST_ORIGIN}/v1/status`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as { records: number }
      expect(status.records).toBeGreaterThan(12)

      // Máy B (kho riêng): máy chủ có dữ liệu → chọn dùng dữ liệu trên máy chủ.
      const pageB = await contextB.newPage()
      await pageB.goto('/')
      await connect(pageB, TOKEN)
      await pageB.getByRole('dialog', { name: 'Máy chủ đã có dữ liệu' }).getByRole('button', { name: 'Dùng dữ liệu trên máy chủ' }).click()
      await expect(pageB.getByText(/Đã đồng bộ: nhận \d+ mục/).first()).toBeVisible({ timeout: 15_000 })
      const storeB = await readStore(pageB)
      expect(storeB.topics).toHaveLength(12)
      expect(storeB.notes.find((n) => n.id === noteId)?.title).toBe('[Dữ liệu thử] Ghi chú từ máy A')
      await pageB.goto(`/#/notes/${noteId}`)
      await expect(pageB.locator('main img[data-asset-id]')).toHaveAttribute('src', /^blob:/)
      await pageB.screenshot({ path: screenshotPath(`sync-device-b-${info.project.name}`), fullPage: false })

      // Sửa ở B → tự đồng bộ (sau vài giây) → A bấm "Đồng bộ ngay" thì nhận.
      await pageB.goto(`/#/notes/${noteId}/edit`)
      await pageB.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Đã sửa trên máy B')
      await pageB.getByRole('button', { name: 'Lưu ghi chú' }).click()
      await expect(pageB.getByRole('heading', { level: 1, name: '[Dữ liệu thử] Đã sửa trên máy B' })).toBeVisible()
      await expect
        .poll(
          async () => {
            const res = await fetch(`${SYNC_TEST_ORIGIN}/v1/pull?since=0&limit=200`, { headers: { authorization: `Bearer ${TOKEN}` } })
            const body = (await res.json()) as { items: Array<{ id: string; b: string }> }
            return body.items.find((i) => i.id === noteId)?.b ?? ''
          },
          { timeout: 20_000 },
        )
        .toContain('Đã sửa trên máy B')
      await page.goto('/#/data')
      await page.getByTestId('sync-panel').getByRole('button', { name: 'Đồng bộ ngay' }).click()
      await expectToast(page, /Đã đồng bộ: nhận [1-9]\d* mục/)
      expect((await readStore(page)).notes.find((n) => n.id === noteId)?.title).toBe('[Dữ liệu thử] Đã sửa trên máy B')
      await page.getByTestId('sync-panel').screenshot({ path: screenshotPath(`sync-panel-${info.project.name}`) })

      // A chuyển ghi chú vào thùng rác → B đồng bộ → ghi chú nằm trong thùng rác của B (khôi phục được).
      await page.goto(`/#/notes/${noteId}`)
      await page.getByRole('button', { name: 'Xóa', exact: true }).click()
      await page.goto('/#/data')
      await page.getByTestId('sync-panel').getByRole('button', { name: 'Đồng bộ ngay' }).click()
      await expectToast(page, /Đã đồng bộ/)
      await pageB.goto('/#/data')
      await pageB.getByTestId('sync-panel').getByRole('button', { name: 'Đồng bộ ngay' }).click()
      await expect(pageB.getByText(/Đã đồng bộ: nhận [1-9]\d* mục/).first()).toBeVisible({ timeout: 15_000 })
      expect((await readStore(pageB)).notes.find((n) => n.id === noteId)?.deletedAt).not.toBeNull()
    } finally {
      await contextB.close()
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
