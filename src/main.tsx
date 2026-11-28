import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Font tự host (không gọi CDN). File theo độ đậm có unicode-range cho tiếng Việt + Latin.
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/700.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import './index.css'
import App from './App'
import { applyTheme, readThemePref } from './storage/prefs'
import { registerServiceWorker } from './pwa/register'

// Đặt chế độ sáng/tối trước khi vẽ để không nháy màu.
applyTheme(readThemePref())
// Chế độ 'Theo hệ điều hành': đổi theo khi người dùng đổi giao diện của máy.
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme(readThemePref()))

// Bản build: service worker để cài thành ứng dụng và mở được khi offline (M5).
registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
