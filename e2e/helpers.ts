import { test as base, expect, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

export const DATA_KEY = 'duydev-ai-lab:data'
export const ORIGIN = 'http://localhost:4173'
/** Máy chủ đồng bộ thử của e2e/sync-m6.spec.ts (chạy trên máy, không phải dịch vụ ngoài). */
export const SYNC_TEST_ORIGIN = 'http://localhost:4176'

/**
 * Gắn bộ theo dõi cho một trang:
 * - ghi lại mọi vi phạm CSP (securitypolicyviolation);
 * - ghi lại mọi request để kiểm tra không có request ra ngoài localhost.
 */
export async function watch(page: Page, requests: string[]) {
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] }
    w.__csp = []
    document.addEventListener('securitypolicyviolation', (e) => {
      w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)
    })
  })
  page.on('request', (req) => requests.push(req.url()))
}

export async function expectClean(page: Page, requests: string[]) {
  const csp = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])
  expect(csp, 'không có vi phạm CSP').toEqual([])
  const external = requests.filter(
    (url) => !url.startsWith(ORIGIN) && !url.startsWith(SYNC_TEST_ORIGIN) && !url.startsWith('data:') && !url.startsWith('blob:'),
  )
  expect(external, 'không có request ra ngoài localhost').toEqual([])
}

export const AUTOSAVE_KEY = 'duydev-ai-lab:autosave'

/** Bật tự lưu cho một trang (mặc định E2E tắt tự lưu để các ca nhiều tab không phụ thuộc thời gian gõ). */
export async function enableAutosave(page: Page) {
  await page.addInitScript((key) => localStorage.setItem(key, 'on'), AUTOSAVE_KEY)
}

/** Mở phần "Chủ đề, thẻ, trạng thái, nguồn, skill liên quan" của trình soạn ghi chú (thu gọn khi sửa ghi chú có sẵn). */
export async function openNoteMeta(page: Page) {
  const details = page.locator('details', { has: page.getByText('Chủ đề, thẻ, trạng thái, nguồn, skill liên quan') })
  if (!(await details.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await details.getByText('Chủ đề, thẻ, trạng thái, nguồn, skill liên quan').click()
  }
}

/**
 * Test có sẵn:
 * - bộ theo dõi CSP + mạng cho trang chính (tự bật cho mọi test);
 * - tự lưu TẮT cho mọi tab trong context (ca nào cần thì gọi enableAutosave(page) — chạy sau nên thắng).
 */
export const test = base.extend<{ requests: string[]; autosaveOff: void }>({
  autosaveOff: [
    async ({ context }, use) => {
      await context.addInitScript((key) => localStorage.setItem(key, 'off'), AUTOSAVE_KEY)
      await use()
    },
    { auto: true },
  ],
  requests: [
    async ({ page }, use) => {
      const requests: string[] = []
      await watch(page, requests)
      await use(requests)
      if (!page.isClosed()) await expectClean(page, requests)
    },
    { auto: true },
  ],
})
export { expect }

export async function openHome(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Học AI qua từng dự án thực tế' })).toBeVisible()
}

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.locator('[data-toast="success"]').filter({ hasText: text }).first()).toBeVisible()
}

export async function stat(page: Page, id: 'notes' | 'topics' | 'skills' | 'workflows') {
  return page.getByTestId(`stat-${id}-value`)
}

/** Tạo ghi chú qua trình soạn. */
export async function createNote(
  page: Page,
  note: { title: string; body?: string; tags?: string; topic?: string; status?: string; pinned?: boolean },
) {
  await page.goto('/#/notes/new')
  await page.getByLabel('Tiêu đề').fill(note.title)
  if (note.topic) await page.getByLabel('Chủ đề', { exact: true }).selectOption({ label: note.topic })
  if (note.status) await page.getByLabel('Trạng thái', { exact: true }).selectOption({ label: note.status })
  if (note.tags) await page.getByLabel('Thẻ').fill(note.tags)
  if (note.pinned) await page.getByLabel('Ghim lên đầu danh sách ghi chú').check()
  if (note.body) await page.getByLabel('Nội dung', { exact: true }).fill(note.body)
  await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
  await expect(page.getByRole('heading', { level: 1, name: note.title })).toBeVisible()
  await expectToast(page, 'Đã lưu ghi chú.')
  return page.url().split('#/notes/')[1]
}

/** Tạo skill qua trình soạn. */
export async function createSkill(page: Page, skill: { name: string; instructions?: string; description?: string; platforms?: string }) {
  await page.goto('/#/skills/new')
  await page.getByLabel('Tên skill').fill(skill.name)
  if (skill.description) await page.getByLabel('Mô tả', { exact: true }).fill(skill.description)
  if (skill.platforms) await page.getByLabel('Nền tảng hoặc môi trường sử dụng').fill(skill.platforms)
  if (skill.instructions) await page.getByLabel('Nội dung hướng dẫn (SKILL.md)', { exact: true }).fill(skill.instructions)
  await page.getByRole('button', { name: 'Lưu skill' }).click()
  await expect(page.getByRole('heading', { level: 1, name: skill.name })).toBeVisible()
  return page.url().split('#/skills/')[1]
}

/** Ghi một lần thử skill trên trang skill. */
export async function recordSkillRun(page: Page, run: { mode: 'Có dùng skill' | 'Đối chứng (không dùng skill)'; outcome: 'Đạt' | 'Đạt một phần' | 'Không đạt'; result: string }) {
  await page.getByRole('button', { name: 'Ghi lần thử' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Ghi lần thử skill' })
  await dialog.getByLabel('Loại lần thử').selectOption({ label: run.mode })
  await dialog.getByLabel('Đánh giá').selectOption({ label: run.outcome })
  await dialog.getByLabel('Môi trường thử').fill('Claude Code')
  await dialog.getByLabel('Model').fill('Model thử nghiệm')
  await dialog.getByLabel('Kết quả thực tế').fill(run.result)
  await dialog.getByRole('button', { name: 'Ghi lần thử' }).click()
  await expect(dialog).toBeHidden()
  await expectToast(page, 'Đã ghi lần thử.')
}

/** Dữ liệu đang lưu trong IndexedDB của trang (ghép theo thứ tự đã lưu). */
export interface StoredSnapshot {
  meta: { revision: number; lastBackupAt: string | null }
  topics: Array<{ id: string; title: string; status: string; tasks: Array<{ id: string; title: string; done: boolean }> }>
  notes: Array<{ id: string; title: string; body: string; kind: string; journalDate: string | null; status: string; review: { step: number; dueOn: string; lastReviewedOn: string | null } | null; skillIds: string[]; deletedAt: string | null; isSample: boolean; topicId: string | null }>
  skills: Array<{ id: string; name: string; status: string; deletedAt: string | null }>
  workflows: Array<{ id: string; name: string; deletedAt: string | null; steps: Array<{ title: string; prompt: string; skillIds: string[] }> }>
  resources: Array<{ id: string; title: string; deletedAt: string | null }>
  sessions: Array<{ id: string; topicId: string | null; startedAt: string; endedAt: string | null; minutes: number; note: string }>
  cards: Array<{ id: string; noteId: string; step: number; dueOn: string; lastReviewedOn: string | null }>
  activity: Array<{ id: string; kind: string; entityId?: string; title: string }>
}

export async function readStore(page: Page): Promise<StoredSnapshot> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('duydev-ai-lab')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const names = ['topics', 'notes', 'skills', 'workflows', 'resources', 'sessions', 'cards', 'activity'] as const
    const tx = db.transaction(['meta', ...names], 'readonly')
    const get = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    const meta = (await get(tx.objectStore('meta').get('app'))) as { revision: number; lastBackupAt: string | null; order: Record<string, string[]> }
    const out: Record<string, unknown> = { meta }
    for (const name of names) {
      const items = (await get(tx.objectStore(name).getAll())) as Array<{ id: string }>
      const byId = new Map(items.map((i) => [i.id, i]))
      out[name] = (meta.order[name] ?? []).map((id) => byId.get(id)).filter(Boolean)
    }
    db.close()
    return out as unknown as StoredSnapshot
  })
}

/** Ghi thẳng một bản ghi hỏng vào kho (giả lập dữ liệu không đọc được). */
export async function corruptStore(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('duydev-ai-lab')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('notes', 'readwrite')
      tx.objectStore('notes').put({ id: 'du-lieu-thu-hong', title: '' })
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })
}

/** Giả lập IndexedDB hết dung lượng: mọi put() vào kho ném QuotaExceededError. Trả về hàm khôi phục. */
export async function failStoreWrites(page: Page) {
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    ;(window as unknown as { __restorePut: () => void }).__restorePut = () => {
      IDBObjectStore.prototype.put = original
    }
    IDBObjectStore.prototype.put = function () {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    }
  })
  return () => page.evaluate(() => (window as unknown as { __restorePut: () => void }).__restorePut())
}

export function screenshotPath(name: string) {
  mkdirSync('docs/evidence/screenshots', { recursive: true })
  return `docs/evidence/screenshots/${name}.png`
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, 'trang không tràn ngang').toBeLessThanOrEqual(1)
}
