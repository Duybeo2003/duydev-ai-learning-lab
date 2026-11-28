/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { serviceWorkerPlugin } from './tools/swPlugin.ts'

/**
 * CSP chỉ là lớp phòng thủ bổ sung (xem docs/mvp-plan.md mục 7b).
 * - Chỉ chèn khi build: chế độ dev cần script nội tuyến và WebSocket cho HMR.
 * - `connect-src` chỉ chặn fetch/XHR/WebSocket; ảnh, link và form được xử lý ở mức component.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  // M5: service worker cùng nguồn (sw.js) để cài thành ứng dụng và chạy offline. Lý do ghi ở CLAUDE.md quy tắc 10.
  "worker-src 'self'",
].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'ai-lab-csp',
    apply: 'build',
    transformIndexHtml(html) {
      // Đặt ngay sau <meta charset> và trước mọi script/style.
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
      )
    },
  }
}

export default defineConfig({
  base: './',
  // Không nhúng asset thành data: URL (font nhỏ) để giữ CSP font-src 'self'.
  build: { assetsInlineLimit: 0 },
  plugins: [react(), tailwindcss(), contentSecurityPolicy(), serviceWorkerPlugin()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    css: false,
    environment: 'node',
  },
})
