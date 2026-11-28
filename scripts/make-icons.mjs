// Tạo icon PWA (PNG) từ biểu tượng SVG của ứng dụng bằng Chrome qua Playwright — chạy tay khi đổi biểu tượng:
//   node scripts/make-icons.mjs
// Không tải gì từ mạng: SVG nằm ngay trong script, trình duyệt chỉ vẽ ra ảnh.
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

/** Hình bình thí nghiệm của favicon, vẽ trên ô 32×32. */
const GLYPH = `<path d="M12 7h8M14 7v7l-5.5 9.5A2.3 2.3 0 0 0 10.5 27h11a2.3 2.3 0 0 0 2-3.5L18 14V7" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M11.5 20h9" stroke="#99f6e4" stroke-width="2" stroke-linecap="round"/>`

/** any: nền bo góc như favicon. maskable: nền tràn viền, hình thu vào vùng an toàn 80% (hệ điều hành tự cắt khung). */
const svg = (kind) =>
  kind === 'maskable'
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#0f766e"/><g transform="translate(5.6 5.6) scale(0.65)">${GLYPH}</g></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0f766e"/>${GLYPH}</svg>`

const OUTPUT = [
  { file: 'icon-192.png', size: 192, kind: 'any' },
  { file: 'icon-512.png', size: 512, kind: 'any' },
  { file: 'maskable-512.png', size: 512, kind: 'maskable' },
  // iOS không dùng nền trong suốt cho icon màn hình chính.
  { file: 'apple-touch-icon.png', size: 180, kind: 'maskable' },
]

const channel = process.env.PW_CHANNEL ?? 'chrome'
const browser = await chromium.launch(channel === 'chromium' ? {} : { channel })
const page = await browser.newPage()
mkdirSync('public/icons', { recursive: true })
for (const { file, size, kind } of OUTPUT) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:transparent">${svg(kind).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  )
  await page.screenshot({ path: `public/icons/${file}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
  console.log(`public/icons/${file} (${size}×${size}, ${kind})`)
}
await browser.close()
