import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { createNote, createSkill, DATA_KEY, expect, expectToast, openNoteMeta, readStore, recordSkillRun, test } from './helpers.ts'
import { V1_FIXTURE } from './fixtures/data-v1.ts'

/** Xuất bản sao lưu qua giao diện, trả về đường dẫn và nội dung file. */
async function exportFile(page: Page) {
  await page.goto('/#/data')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất bản sao lưu (JSON)' }).click()
  const download = await downloadPromise
  const path = await download.path()
  return { name: download.suggestedFilename(), path, json: JSON.parse(readFileSync(path, 'utf8')) }
}

test.describe('Xuất, nhập, hợp nhất', () => {
  test('xuất rồi xóa toàn bộ rồi nhập lại (thay thế) khôi phục đủ; hợp nhất cùng file không nhân đôi; ghi mốc sao lưu', async ({ page }) => {
    await page.goto('/')
    const noteId = await createNote(page, { title: 'Bài để sao lưu', body: 'Nội dung sao lưu', tags: 'backup' })
    const skillId = await createSkill(page, { name: 'Skill sao lưu', instructions: 'Hướng dẫn sao lưu' })
    await recordSkillRun(page, { mode: 'Có dùng skill', outcome: 'Đạt', result: 'Đạt yêu cầu' })
    await page.getByRole('button', { name: 'Dùng lần thử này để kiểm chứng' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Kiểm chứng bằng lần thử này' }).click()
    await expect(page.getByTestId('verification-ok')).toBeVisible()
    await page.goto(`/#/notes/${noteId}/edit`)
    await openNoteMeta(page)
    await page.getByLabel('Skill liên quan', { exact: true }).selectOption({ label: 'Skill sao lưu' })
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(page.getByTestId('note-skills')).toContainText('Skill sao lưu')

    const original = await readStore(page)
    expect(original.meta.lastBackupAt).toBeNull()
    const exported = await exportFile(page)
    expect(exported.name).toMatch(/^duydev-ai-lab-backup-\d{4}-\d{2}-\d{2}\.json$/)
    expect(exported.json).toMatchObject({ kind: 'website-backup', app: 'duy-dev-ai-learning-lab', schemaVersion: 3 })
    await expectToast(page, `Đã tạo file sao lưu ${exported.name}.`)
    await expect(page.getByTestId('last-backup')).not.toHaveText('Chưa sao lưu lần nào')
    expect((await readStore(page)).meta.lastBackupAt).not.toBeNull()

    // Xóa toàn bộ.
    await page.locator('#data').getByRole('button', { name: 'Xóa toàn bộ dữ liệu' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa toàn bộ' }).click()
    await expectToast(page, 'Đã xóa toàn bộ dữ liệu.')
    await page.goto('/')
    await expect(page.getByTestId('stat-notes-value')).toHaveText('0')
    await expect(page.getByTestId('stat-topics-value')).toHaveText('Chưa có chủ đề')

    // Nhập lại kiểu Thay thế.
    await page.goto('/#/data')
    await page.getByTestId('import-file').setInputFiles(exported.path)
    await expect(page.getByTestId('import-preview')).toContainText('12 chủ đề, 2 ghi chú, 1 tài liệu, 2 skill, 1 workflow')
    await page.getByLabel(/^Thay thế:/).check()
    await page.getByTestId('import-preview').getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Thay thế dữ liệu' }).click()
    await expectToast(page, 'Đã thay thế dữ liệu.')
    const restored = await readStore(page)
    for (const key of ['topics', 'notes', 'skills', 'workflows', 'resources'] as const) {
      expect(restored[key]).toEqual(original[key])
    }
    await page.goto(`/#/skills/${skillId}`)
    await expect(page.getByTestId('verification-ok')).toBeVisible()
    await expect(page.getByTestId('skill-linked-notes')).toContainText('Bài để sao lưu')

    // Hợp nhất cùng file: không thêm, không nhân đôi.
    await page.goto('/#/data')
    await page.getByTestId('import-file').setInputFiles(exported.path)
    await expect(page.getByTestId('merge-preview')).toContainText('ghi chú: thêm 0, cập nhật 0, giữ nguyên 2')
    await page.getByTestId('import-preview').getByRole('button', { name: 'Hợp nhất dữ liệu' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Hợp nhất', exact: true }).click()
    await expectToast(page, 'Đã hợp nhất dữ liệu.')
    const merged = await readStore(page)
    expect(merged.notes).toHaveLength(2)
    expect(merged.skills).toHaveLength(2)
  })

  test('từ chối file sai định dạng và báo lỗi kèm vị trí', async ({ page }) => {
    await page.goto('/#/data')
    await page.getByTestId('import-file').setInputFiles({ name: 'hong.json', mimeType: 'application/json', buffer: Buffer.from('{ không phải json') })
    await expect(page.getByTestId('import-errors')).toContainText('File không phải JSON hợp lệ')
    const bad = { app: 'duy-dev-ai-learning-lab', kind: 'website-backup', schemaVersion: 2, exportedAt: new Date().toISOString(), data: { schemaVersion: 2, meta: { revision: 1, savedAt: new Date().toISOString() }, topics: [{ id: 't1', title: '' }], notes: [], skills: [], workflows: [], activity: [] } }
    await page.getByTestId('import-file').setInputFiles({ name: 'sai.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) })
    await expect(page.getByTestId('import-errors')).toContainText('topics[0]')
  })
})

test.describe('Dữ liệu phiên bản cũ (v1, thời localStorage)', () => {
  test('mở app với dữ liệu v1 trong localStorage: chuyển sang IndexedDB v3, bản gốc trong localStorage giữ nguyên, không mất nội dung', async ({ page }) => {
    const raw = JSON.stringify(V1_FIXTURE)
    await page.addInitScript(
      ([key, value]) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value)
      },
      [DATA_KEY, raw],
    )
    await page.goto('/')
    await expect(page.getByText('Đã chuyển dữ liệu từ phiên bản 1 sang phiên bản 3')).toBeVisible()
    await expect(page.getByTestId('stat-notes-value')).toHaveText('2')
    await expect(page.getByTestId('stat-topics-value')).toHaveText('1/2')
    // Bản gốc vẫn nằm nguyên trong localStorage (không bị ghi đè hay xóa).
    expect(await page.evaluate((k) => localStorage.getItem(k), DATA_KEY)).toBe(raw)
    const stored = await readStore(page)
    expect(stored.notes.map((n) => n.title)).toEqual(V1_FIXTURE.notes.map((n) => n.title))
    expect(stored.notes[0].body).toContain(V1_FIXTURE.notes[0].content)
    await page.goto('/#/notes')
    await expect(page.getByTestId('notes-list')).toContainText('HTTP status code (dữ liệu v1 kiểm thử)')
    await page.goto('/#/workflows')
    await expect(page.getByTestId('workflows-list')).toContainText('Lưu email hóa đơn (dữ liệu v1 kiểm thử)')
    // Chuyển đổi không tự thêm chủ đề gợi ý (v1 có sẵn 2 chủ đề trùng tên gợi ý → còn thiếu 10): người dùng tự chọn.
    await page.goto('/#/roadmap')
    await expect(page.getByTestId('roadmap-topic')).toHaveCount(2)
    await expect(page.getByRole('button', { name: /Thêm chủ đề gợi ý còn thiếu \(10\)/ })).toBeVisible()
    // Tải lại: đọc từ IndexedDB, không chuyển đổi lần nữa.
    await page.reload()
    await expect(page.getByText('Đã chuyển dữ liệu từ phiên bản 1')).toHaveCount(0)
    await expect(page.getByTestId('roadmap-topic')).toHaveCount(2)
  })

  test('nhập file sao lưu định dạng v1', async ({ page }) => {
    await page.goto('/#/data')
    const file = { app: 'duy-dev-ai-learning-lab', kind: 'website-backup', schemaVersion: 1, exportedAt: '2026-10-10T00:00:00.000Z', data: V1_FIXTURE }
    await page.getByTestId('import-file').setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    await expect(page.getByTestId('import-preview')).toContainText('định dạng phiên bản 1 (đã chuyển đổi)')
    await page.getByTestId('import-preview').getByRole('button', { name: 'Hợp nhất dữ liệu' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Hợp nhất', exact: true }).click()
    await expectToast(page, 'Đã hợp nhất dữ liệu.')
    await page.goto('/#/notes')
    await expect(page.getByTestId('notes-list')).toContainText('JSON cơ bản (dữ liệu v1 kiểm thử)')
  })
})

test.describe('An toàn nội dung', () => {
  const PAYLOAD = '![pixel](https://tracker.example/p.png)\n\n[bấm vào đây](javascript:alert(1))\n\n<img src=x onerror="window.__xss=1"> chữ sau thẻ'

  test('ảnh ngoài không được tải, link javascript: thành chữ, HTML thô không thành phần tử (nhập tay và nhập từ JSON)', async ({ page }) => {
    await page.goto('/')
    await createNote(page, { title: 'Kiểm tra an toàn', body: PAYLOAD })
    const check = async () => {
      await expect(page.locator('[data-external-image]')).toContainText('Ảnh bên ngoài không được tự tải')
      await expect(page.locator('img[src*="tracker.example"]')).toHaveCount(0)
      await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0)
      await expect(page.getByText('bấm vào đây')).toBeVisible()
      await expect(page.getByText('<img src=x onerror="window.__xss=1"> chữ sau thẻ')).toBeVisible()
      expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
    }
    await check()

    // Cùng nội dung đi vào qua file JSON (sửa một bản sao lưu thật của ứng dụng).
    const exported = await exportFile(page)
    const data = exported.json.data
    data.notes.push({ ...data.notes[0], id: 'note-tu-json', title: 'Bài nhập từ JSON', body: PAYLOAD })
    await page.getByTestId('import-file').setInputFiles({ name: 'payload.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported.json)) })
    await page.getByTestId('import-preview').getByRole('button', { name: 'Hợp nhất dữ liệu' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Hợp nhất', exact: true }).click()
    await expectToast(page, 'Đã hợp nhất dữ liệu.')
    await page.goto('/#/notes/note-tu-json')
    await expect(page.getByRole('heading', { level: 1, name: 'Bài nhập từ JSON' })).toBeVisible()
    await check()
  })
})
