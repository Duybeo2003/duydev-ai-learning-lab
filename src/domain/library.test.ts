import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { newNote, newResource, newSession } from './factories'
import {
  EMPTY_RESOURCE_FILTERS,
  assetIdOf,
  assetIdsIn,
  backupReminder,
  filterResources,
  noteDraftFromResource,
  referencedAssetIds,
  rewriteAssetLinks,
} from './library'
import { createInitialData } from './seed'
import type { AppData } from './types'
import { classifyImageSrc, markdownUrlTransform } from './safeUrl'
import { notesToFiles } from './exportMd'
import { createFakeLocks } from '../testing/fakes'
import { bootstrap, commitAssets } from '../storage/commit'
import { createIdbStore } from '../storage/idbStore'
import { assetsFromBackup, blobToDataUrl, buildBackupJson, dataUrlToAsset } from '../storage/assetsIo'
import { parseImportText } from '../storage/backup'

const NOW = '2026-11-28T03:00:00.000Z'
const seeded = (): AppData => createInitialData(NOW, '2026-11-28', () => crypto.randomUUID())
const DAY = 86_400_000

describe('thư viện tài liệu', () => {
  it('lọc theo trạng thái, loại, chủ đề, từ khóa không dấu; bỏ mục trong thùng rác; "Đang đọc" trước', () => {
    const a = newResource({ title: 'Hướng dẫn webhook', status: 'to_read', kind: 'docs', topicId: 't1', updatedAt: '2026-11-27T00:00:00.000Z' })
    const b = newResource({ title: 'Video prompt', status: 'reading', kind: 'video', updatedAt: '2026-11-20T00:00:00.000Z' })
    const c = newResource({ title: 'Sách AI', status: 'done', kind: 'book', highlights: ['đoạn về webhook'] })
    const d = { ...newResource({ title: 'Đã xóa webhook' }), deletedAt: NOW }
    const all = [a, b, c, d]
    expect(filterResources(all, EMPTY_RESOURCE_FILTERS).map((r) => r.title)).toEqual(['Video prompt', 'Hướng dẫn webhook', 'Sách AI'])
    expect(filterResources(all, { ...EMPTY_RESOURCE_FILTERS, q: 'webhook' }).map((r) => r.title)).toEqual(['Hướng dẫn webhook', 'Sách AI'])
    expect(filterResources(all, { ...EMPTY_RESOURCE_FILTERS, q: 'huong dan' }).map((r) => r.title)).toEqual(['Hướng dẫn webhook'])
    expect(filterResources(all, { ...EMPTY_RESOURCE_FILTERS, topicId: 'none' }).map((r) => r.title)).toEqual(['Video prompt', 'Sách AI'])
    expect(filterResources(all, { ...EMPTY_RESOURCE_FILTERS, kind: 'book' }).map((r) => r.title)).toEqual(['Sách AI'])
    expect(filterResources(all, { ...EMPTY_RESOURCE_FILTERS, status: 'reading' }).map((r) => r.title)).toEqual(['Video prompt'])
  })

  it('ghi chú từ tài liệu: tiêu đề, nguồn, chủ đề, mẫu Tóm tắt và đoạn trích (không có nội dung do máy tạo)', () => {
    const r = newResource({ title: 'Agent Skills', url: 'https://example.com/a', topicId: 't1', highlights: ['Skill là thư mục', 'dòng 1\ndòng 2'] })
    const draft = noteDraftFromResource(r)
    expect(draft).toMatchObject({ title: 'Tóm tắt: Agent Skills', topicId: 't1', sources: ['https://example.com/a'] })
    expect(draft.body).toContain('## Đoạn trích đã lưu')
    expect(draft.body).toContain('> dòng 1\n> dòng 2')
    expect(noteDraftFromResource(newResource({ title: 'Sách giấy' })).sources).toEqual([])
  })
})

describe('nhắc sao lưu', () => {
  const now = Date.parse(NOW)
  const withNote = (createdAt: string, extra: Partial<AppData['meta']> = {}): AppData => {
    const base = seeded()
    return { ...base, meta: { ...base.meta, revision: 10, ...extra }, notes: [...base.notes, newNote({ title: 'Thật', createdAt })] }
  }
  it('chỉ có nội dung mẫu: không nhắc', () => {
    expect(backupReminder(seeded(), now, null).show).toBe(false)
  })
  it('chưa từng sao lưu: nhắc khi dữ liệu thật đầu tiên đã quá 7 ngày', () => {
    expect(backupReminder(withNote(new Date(now - 3 * DAY).toISOString()), now, null).show).toBe(false)
    expect(backupReminder(withNote(new Date(now - 8 * DAY).toISOString()), now, null)).toMatchObject({ show: true, lastAt: null })
  })
  it('đã sao lưu: nhắc khi quá 7 ngày VÀ dữ liệu đã đổi; tự sao lưu vào file cũng tính', () => {
    const old = new Date(now - 9 * DAY).toISOString()
    expect(backupReminder(withNote(old, { lastBackupAt: old, lastBackupRevision: 10 }), now, null).show).toBe(false)
    expect(backupReminder(withNote(old, { lastBackupAt: old, lastBackupRevision: 8 }), now, null)).toMatchObject({ show: true, days: 9 })
    const recent = new Date(now - 1 * DAY).toISOString()
    expect(backupReminder(withNote(old, { lastBackupAt: old, lastBackupRevision: 8 }), now, { at: recent, revision: 9 }).show).toBe(false)
    expect(backupReminder({ ...seeded(), sessions: [newSession({ createdAt: old })] }, now, null).show).toBe(true)
  })
})

describe('ảnh trong ghi chú', () => {
  it('nhận asset:<id> hợp lệ, chặn id lạ; urlTransform giữ asset:, vẫn chặn javascript:', () => {
    expect(assetIdOf('asset:abc-123_X')).toBe('abc-123_X')
    expect(assetIdOf('asset:../x')).toBeNull()
    expect(classifyImageSrc('asset:abc')).toEqual({ kind: 'asset', id: 'abc' })
    expect(classifyImageSrc('asset:a/b').kind).toBe('blocked')
    expect(markdownUrlTransform('asset:abc', 'src')).toBe('asset:abc')
    expect(markdownUrlTransform('asset:abc', 'href')).toBe('')
    expect(markdownUrlTransform('javascript:alert(1)', 'src')).toBe('')
  })
  it('tìm ảnh được nhắc tới (kể cả ghi chú trong thùng rác), đổi link khi xuất zip', () => {
    const body = 'A ![một](asset:a1) và ![hai](asset:a2) và lại ![một](asset:a1) và ![ngoài](https://x.y/z.png)'
    expect(assetIdsIn(body)).toEqual(['a1', 'a2'])
    const trashed = { ...newNote({ title: 'T', body: '![x](asset:a3)' }), deletedAt: NOW }
    expect(referencedAssetIds([newNote({ title: 'N', body }), trashed])).toEqual(['a1', 'a2', 'a3'])
    expect(rewriteAssetLinks(body, (id) => (id === 'a1' ? '../assets/a1.webp' : null))).toBe(
      'A ![một](../assets/a1.webp) và ![hai](asset:a2) và lại ![một](../assets/a1.webp) và ![ngoài](https://x.y/z.png)',
    )
    const files = notesToFiles([newNote({ title: 'Ảnh', body })], [], (b) => rewriteAssetLinks(b, () => '../assets/x.png'))
    expect(Object.values(files)[0]).toContain('](../assets/x.png)')
  })
  it('data URL ↔ ảnh: giữ nguyên byte; dữ liệu hoặc id không hợp lệ bị bỏ', async () => {
    const blob = new Blob([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], { type: 'image/png' })
    const url = await blobToDataUrl(blob)
    expect(url).toMatch(/^data:image\/png;base64,/)
    const back = dataUrlToAsset('p1', url, NOW)!
    expect(back).toMatchObject({ id: 'p1', type: 'image/png', size: 7 })
    expect([...new Uint8Array(await back.blob.arrayBuffer())]).toEqual([137, 80, 78, 71, 1, 2, 3])
    expect(dataUrlToAsset('p2', 'data:text/html;base64,PGI+', NOW)).toBeNull()
    expect(dataUrlToAsset('../p3', url, NOW)).toBeNull()
    expect(assetsFromBackup({ ok: url, bad: 'data:image/png;base64,***' }, NOW)).toMatchObject({ invalid: ['bad'] })
  })
  it('sao lưu kèm ảnh rồi đọc lại file: ảnh đi cùng, ghi chú vẫn trỏ đúng id', async () => {
    const factory = new IDBFactory()
    const env = { store: createIdbStore(factory), locks: createFakeLocks(), legacy: null, now: () => NOW }
    await bootstrap(env, seeded)
    const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' })
    // Blob thật không sao chép được qua fake-indexeddb trong Node: lưu bản ghi có blob là Blob của Node qua kho giả.
    const asset = { id: 'img1', type: 'image/webp', size: 4, width: 2, height: 2, createdAt: NOW, blob }
    const fakeStore = { ...env.store, readAssets: async (ids: string[]) => ids.map((id) => (id === 'img1' ? asset : undefined)) }
    const data: AppData = { ...seeded(), notes: [newNote({ title: 'Có ảnh', body: '![](asset:img1) ![](asset:mat)' })] }
    const { json, images, missing } = await buildBackupJson(data, fakeStore, NOW)
    expect(images).toBe(1)
    expect(missing).toEqual(['mat'])
    const parsed = parseImportText(json, NOW)
    expect(parsed.ok && Object.keys(parsed.assets)).toEqual(['img1'])
    if (!parsed.ok) throw new Error('không đọc được')
    const { assets } = assetsFromBackup(parsed.assets, NOW)
    expect([...new Uint8Array(await assets[0].blob.arrayBuffer())]).toEqual([1, 2, 3, 4])
    expect(await commitAssets(env, [{ ...assets[0], blob: { size: 4 } as unknown as Blob }])).toEqual({ ok: true })
  })
})
