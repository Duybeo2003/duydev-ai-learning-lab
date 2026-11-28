import { defineConfig, devices } from '@playwright/test'

/**
 * E2E chạy trên bản build (có CSP) qua `vite preview`.
 * Dùng trình duyệt đã cài sẵn: mặc định Chrome; đặt PW_CHANNEL=msedge để dùng Edge.
 * Nếu máy không có cả hai: `npx playwright install chromium` rồi đặt PW_CHANNEL=chromium.
 */
const channel = process.env.PW_CHANNEL ?? 'chrome'
const browser = channel === 'chromium' ? {} : { channel }

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'vi-VN',
    // Bản build có service worker (M5). Các spec khác chặn để không phụ thuộc cache; e2e/pwa-m5.spec.ts bật lại.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...browser, viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...browser, viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    // Máy chủ đồng bộ thử (e2e/sync-m6.spec.ts tự chạy ở cổng 4176): CSP của bản build cho phép đúng origin này.
    env: { VITE_SYNC_URL: 'http://localhost:4176' },
    timeout: 180_000,
  },
})
