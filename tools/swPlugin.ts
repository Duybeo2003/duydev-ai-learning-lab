import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { SW_TEMPLATE } from './swTemplate.ts'

/** Mọi file trong thư mục build (trừ sw.js), đường dẫn dạng "assets/x.js", sắp xếp ổn định. */
export function listBuildFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const full = join(current, name)
      if (statSync(full).isDirectory()) walk(full)
      else out.push(relative(dir, full).split(sep).join('/'))
    }
  }
  walk(dir)
  return out.filter((f) => f !== 'sw.js' && !f.endsWith('.map')).sort()
}

/** Nội dung sw.js: phiên bản = hash nội dung mọi file đã build → đổi bất kỳ file nào cũng ra bản mới. */
export function buildServiceWorker(dir: string): { code: string; version: string; files: string[] } {
  const files = listBuildFiles(dir)
  const hash = createHash('sha256')
  // Mã service worker cũng là một phần của phiên bản (sửa mã sw mà file build không đổi vẫn ra phiên bản mới).
  hash.update(SW_TEMPLATE)
  for (const file of files) {
    hash.update(file)
    hash.update(readFileSync(join(dir, file)))
  }
  const version = hash.digest('hex').slice(0, 16)
  // Đường dẫn được mã hóa URL (tên file có ký tự đặc biệt); thay bằng hàm để "$&", "$'"… không bị hiểu là mẫu thay thế.
  const precache = ['./', ...files.map((f) => `./${f.split('/').map(encodeURIComponent).join('/')}`)]
  const code = SW_TEMPLATE.replace('__VERSION__', () => version).replace('__PRECACHE__', () => JSON.stringify(precache, null, 2))
  return { code, version, files }
}

/** Plugin Vite: sau khi ghi bản build, sinh sw.js trong thư mục build. Chỉ chạy khi build. */
export function serviceWorkerPlugin(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'ai-lab-sw',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    closeBundle(error?: Error) {
      const outDir = resolve(config.root, config.build.outDir)
      // Build lỗi (hoặc không có index.html): không sinh sw.js, để lỗi gốc hiện ra.
      if (error || !existsSync(join(outDir, 'index.html'))) {
        config.logger.warn('ai-lab-sw: bỏ qua, bản build không hoàn chỉnh')
        return
      }
      const { code, version, files } = buildServiceWorker(outDir)
      writeFileSync(join(outDir, 'sw.js'), code)
      config.logger.info(`ai-lab-sw: sw.js phiên bản ${version}, tải trước ${files.length + 1} đường dẫn`)
    },
  }
}
