import { createServer, type Server } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { test as plain } from '@playwright/test'
import { createNote, expect, expectToast, screenshotPath, test } from './helpers.ts'

/** Mốc M5: cài thành ứng dụng (manifest, icon), service worker tự viết, mở được khi offline. Spec khác chặn service worker. */
test.use({ serviceWorkers: 'allow' })

test.describe('M5 · PWA và offline', () => {
  test('manifest, icon; service worker cài xong và điều khiển trang; mất mạng vẫn mở app, đọc ghi chú, sang trang tách gói và ghi được', async ({ page, context }, info) => {
    await page.goto('/')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    const manifestUrl = new URL(href!, page.url()).href
    const res = await page.request.get(manifestUrl)
    expect(res.ok()).toBe(true)
    const manifest = await res.json()
    expect(manifest).toMatchObject({ name: 'Duy Dev — AI Learning Lab', short_name: 'AI Lab', display: 'standalone', start_url: './', scope: './', lang: 'vi' })
    expect(manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
    for (const icon of manifest.icons as Array<{ src: string }>) {
      const r = await page.request.get(new URL(icon.src, manifestUrl).href)
      expect(r.ok(), icon.src).toBe(true)
      expect(r.headers()['content-type']).toContain('image/png')
    }

    // Service worker: cài, kích hoạt, điều khiển trang sau khi tải lại; cache chứa index.html và các gói JS.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    const cached = await page.evaluate(async () => {
      const key = (await caches.keys()).find((k) => k.startsWith('duydev-ai-lab|'))!
      return (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname)
    })
    expect(cached).toContain('/index.html')
    expect(cached.filter((p) => p.endsWith('.js')).length).toBeGreaterThan(5)
    expect(cached).toContain('/manifest.webmanifest')

    const id = await createNote(page, { title: '[Dữ liệu thử] Ghi chú đọc offline', body: '## Mục\n\nNội dung đọc khi mất mạng' })

    // Mất mạng.
    await context.setOffline(true)
    // Chứng minh mạng thật sự mất (cả với service worker): request không có trong cache thì lỗi.
    expect(await page.evaluate(() => fetch(`./khong-co-trong-cache?${Date.now()}`).then(() => 'online', () => 'offline'))).toBe('offline')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: '[Dữ liệu thử] Ghi chú đọc offline' })).toBeVisible()
    await expect(page.getByText('Nội dung đọc khi mất mạng')).toBeVisible()
    expect(page.url()).toContain(`#/notes/${id}`)

    // Trang tách gói (chưa mở lần nào trong phiên này) vẫn mở được từ cache.
    await page.evaluate(() => (location.hash = '#/resources'))
    await expect(page.getByRole('heading', { level: 1, name: 'Tài liệu' })).toBeVisible()
    await page.evaluate(() => (location.hash = '#/review'))
    await expect(page.getByRole('heading', { level: 1, name: 'Ôn tập' })).toBeVisible()

    // Ghi khi offline: dữ liệu nằm trong trình duyệt nên vẫn lưu được.
    await page.evaluate(() => (location.hash = '#/notes/new'))
    await page.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Viết khi mất mạng')
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expectToast(page, 'Đã lưu ghi chú.')
    await page.evaluate(() => (location.hash = '#/'))
    await expect(page.getByTestId('recent-notes')).toContainText('[Dữ liệu thử] Viết khi mất mạng')
    await page.screenshot({ path: screenshotPath(`offline-${info.project.name}`), fullPage: false })
    await context.setOffline(false)
  })
})

/** Static server tối thiểu phục vụ dist/ dưới một đường dẫn con (như GitHub Pages /<repo>/). Chỉ dùng trong test. */
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}
function serveSubpath(port: number, base: string): Promise<Server> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
    if (!path.startsWith(base)) {
      res.writeHead(404).end()
      return
    }
    const rel = normalize(path.slice(base.length) || 'index.html').replace(/^[/\\]+/, '')
    const file = join('dist', rel)
    if (rel.startsWith('..') || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
  })
  return new Promise((resolve) => server.listen(port, () => resolve(server)))
}

plain.describe('M5 · Chạy dưới đường dẫn con (như GitHub Pages)', () => {
  plain.use({ serviceWorkers: 'allow' })
  plain('manifest, service worker, cache và chế độ offline đúng phạm vi /duydev-ai-lab/; không request ra ngoài, không vi phạm CSP', async ({ page, context }) => {
    const BASE = '/duydev-ai-lab/'
    const ORIGIN = 'http://localhost:4175'
    const server = await serveSubpath(4175, BASE)
    try {
      const requests: string[] = []
      page.on('request', (r) => requests.push(r.url()))
      await page.addInitScript(() => {
        const w = window as unknown as { __csp: string[] }
        w.__csp = []
        document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
      })
      await page.goto(ORIGIN + BASE)
      await expect(page.getByRole('heading', { level: 1, name: 'Học AI qua từng dự án thực tế' })).toBeVisible()
      const manifestHref = await page.locator('link[rel=manifest]').evaluate((l: HTMLLinkElement) => l.href)
      expect(manifestHref).toBe(ORIGIN + BASE + 'manifest.webmanifest')
      const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
      expect(scope).toBe(ORIGIN + BASE)
      await page.reload()
      await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
      const cached = await page.evaluate(async () => {
        const key = (await caches.keys()).find((k) => k.startsWith('duydev-ai-lab|'))!
        return { key, paths: (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname) }
      })
      expect(cached.key).toContain(ORIGIN + BASE)
      expect(cached.paths).toContain(BASE + 'index.html')
      expect(cached.paths.every((p) => p.startsWith(BASE))).toBe(true)

      await context.setOffline(true)
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Học AI qua từng dự án thực tế' })).toBeVisible()
      await page.evaluate(() => (location.hash = '#/notes'))
      await expect(page.getByRole('heading', { level: 1, name: 'Ghi chú' })).toBeVisible()
      await context.setOffline(false)

      expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([])
      expect(requests.filter((u) => !u.startsWith(ORIGIN) && !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([])
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
