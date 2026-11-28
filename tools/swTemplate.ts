/**
 * Mã service worker (M5), tự viết, không dùng thư viện. Plugin Vite `ai-lab-sw` (tools/swPlugin.ts) thay
 * __VERSION__ và __PRECACHE__ rồi ghi ra `dist/sw.js` sau khi build.
 *
 * - Cài đặt: tải trước MỌI file của bản build (kể cả trang tách gói, font, icon) vào cache theo phiên bản, bỏ qua
 *   cache HTTP (`cache: 'reload'`) để index.html luôn khớp các file có hash của chính phiên bản đó.
 * - Kích hoạt: giữ lại cache của phiên bản NGAY TRƯỚC (tab khác còn chạy mã cũ vẫn tải được trang tách gói cũ), xóa
 *   các bản cũ hơn. Tên cache có kèm phạm vi (scope) để hai bản cài ở hai đường dẫn cùng một tên miền không xóa của nhau.
 * - Điều hướng (mở trang): lấy từ mạng trước, nhưng chờ tối đa NAV_TIMEOUT_MS; mạng chậm hoặc mất thì dùng index.html
 *   đã cache.
 * - File khác cùng nguồn: lấy từ cache trước (tên file có hash; so khớp bỏ qua Vary), không có thì lấy mạng.
 * - Request tới nơi khác: không đụng tới (ứng dụng cũng không gửi request ra ngoài).
 * - Bản mới: chờ người dùng bấm "Tải lại" (trang gửi SKIP_WAITING), không tự thay giữa chừng.
 */
export const SW_TEMPLATE = `/* Service worker của Duy Dev — AI Learning Lab. Sinh tự động khi build, đừng sửa tay. */
const VERSION = '__VERSION__'
const PREFIX = 'duydev-ai-lab|' + self.registration.scope + '|'
const CACHE = PREFIX + VERSION
const PRECACHE = __PRECACHE__
const INDEX = new URL('./index.html', self.location).href
const NAV_TIMEOUT_MS = 4000
// Cache chỉ chứa file của chính bản build, khóa theo URL: bỏ qua Vary (vd. server trả "Vary: Origin" còn module script
// của trang gửi kèm Origin) để không trượt cache khi offline.
const MATCH = { ignoreVary: true }

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // caches.keys() theo thứ tự tạo: giữ bản hiện tại và bản ngay trước nó, xóa các bản cũ hơn.
      const mine = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE)
      for (const key of mine.slice(0, -1)) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

async function cachedIndex() {
  return (await (await caches.open(CACHE)).match(INDEX, MATCH)) || (await caches.match(INDEX, MATCH))
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const network = fetch(request)
        network.catch(() => undefined)
        const slow = new Promise((resolve) => setTimeout(resolve, NAV_TIMEOUT_MS)).then(async () => (await cachedIndex()) || network)
        try {
          return await Promise.race([network, slow])
        } catch (error) {
          const cached = await cachedIndex()
          if (cached) return cached
          throw error
        }
      })(),
    )
    return
  }
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      return (await cache.match(request, MATCH)) || (await caches.match(request, MATCH)) || fetch(request)
    })(),
  )
})
`
