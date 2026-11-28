#!/usr/bin/env node
/**
 * Chạy Vitest với chữ ổ đĩa viết hoa.
 * Trên Windows, nếu thư mục hiện tại là "g:\..." (VS Code hay mở như vậy) còn Vitest chuẩn hóa thành "G:/...",
 * module vitest bị nạp 2 lần và mọi test lỗi "Cannot read properties of undefined (reading 'config')".
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const cwd = process.cwd()
const fixed = cwd.replace(/^([a-z]):/, (_, drive) => `${drive.toUpperCase()}:`)
if (fixed !== cwd) process.chdir(fixed)
// Nạp CLI bằng đường dẫn tuyệt đối đã viết hoa để mọi module vitest dùng cùng một đường dẫn.
await import(pathToFileURL(join(fixed, 'node_modules', 'vitest', 'vitest.mjs')).href)
