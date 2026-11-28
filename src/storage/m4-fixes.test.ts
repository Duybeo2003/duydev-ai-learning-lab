import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { newNote } from '../domain/factories'
import { assetIdsIn, referencedAssetIds, rewriteAssetLinks } from '../domain/library'
import { createInitialData } from '../domain/seed'
import type { AppData } from '../domain/types'
import { reducer } from '../state/reducer'
import { actions } from '../state/actions'
import { createFakeLocks } from '../testing/fakes'
import { writeAutoBackup, type AutoBackupRecord } from './autoBackup'
import { MAX_IMPORT_BYTES, parseImportText } from './backup'
import { bootstrap, commitAssets, commitDeleteAssets } from './commit'
import { createIdbStore, type RecordStore, type StoredAsset } from './idbStore'

/** Các lỗi do code-review mốc M4 phát hiện (đánh số theo nhật ký docs/skill-usage.md). */
const NOW = '2026-11-28T08:00:00.000Z'
const seeded = (): AppData => createInitialData(NOW, '2026-11-28', () => crypto.randomUUID())
const asset = (id: string): StoredAsset => ({ id, type: 'image/webp', size: 3, width: 1, height: 1, createdAt: NOW, blob: { size: 3 } as unknown as Blob })

/** Kho tối thiểu cho tự sao lưu: handle có hàm nên không lưu qua fake-indexeddb được. */
function memoryStore(): RecordStore & { device: Map<string, unknown> } {
  const device = new Map<string, unknown>()
  return {
    device,
    readDevice: async (key: string) => device.get(key),
    putDevice: async (key: string, value: unknown) => {
      device.set(key, value)
    },
    readAssets: async (ids: string[]) => ids.map(() => undefined),
  } as unknown as RecordStore & { device: Map<string, unknown> }
}

function fakeHandle(onWrite: (text: string) => void, permission: PermissionState = 'granted') {
  return {
    name: 'tu-dong.json',
    queryPermission: async () => permission,
    createWritable: async () => ({ write: async (text: string) => onWrite(text), close: async () => undefined }),
  }
}

describe('sửa lỗi code-review M4', () => {
  it('#1 tắt hoặc đổi file trong lúc đang ghi: lần ghi dở không bật lại / không ghi đè lựa chọn mới', async () => {
    const store = memoryStore()
    const data = { ...seeded(), meta: { ...seeded().meta, revision: 5 } }
    let written = ''
    const record: AutoBackupRecord = { id: 'r1', name: 'tu-dong.json', lastAt: null, revision: null, handle: fakeHandle((t) => (written = t)) }
    store.device.set('autoBackup', record)
    const normal = await writeAutoBackup(store, data, NOW)
    expect(normal.kind).toBe('written')
    expect(JSON.parse(written)).toMatchObject({ kind: 'website-backup' })
    expect((store.device.get('autoBackup') as AutoBackupRecord).revision).toBe(5)
    // Cùng revision → không ghi lại.
    expect((await writeAutoBackup(store, data, NOW)).kind).toBe('skipped')

    // Người dùng bấm "Tắt" trong lúc file đang được ghi.
    const racing: AutoBackupRecord = {
      ...record,
      revision: null,
      handle: fakeHandle(() => store.device.set('autoBackup', null)),
    }
    store.device.set('autoBackup', racing)
    expect((await writeAutoBackup(store, data, NOW)).kind).toBe('skipped')
    expect(store.device.get('autoBackup')).toBeNull()

    // Mất quyền ghi → báo, không ghi.
    store.device.set('autoBackup', { ...record, revision: null, handle: fakeHandle(() => (written = 'SAI'), 'prompt') })
    expect((await writeAutoBackup(store, data, NOW)).kind).toBe('needs_permission')
    expect(written).not.toBe('SAI')
  })

  it('#2 file lớn hơn giới hạn thường đọc được khi người dùng xác nhận (giới hạn cứng lớn hơn)', () => {
    const file = JSON.stringify({ app: 'duy-dev-ai-learning-lab', kind: 'website-backup', schemaVersion: 3, exportedAt: NOW, data: seeded() })
    expect(parseImportText(file, NOW, 100).ok).toBe(false)
    expect(parseImportText(file, NOW, 100)).toEqual({ ok: false, errors: ['File lớn hơn 0 MB.'] })
    expect(parseImportText(file, NOW, MAX_IMPORT_BYTES).ok).toBe(true)
  })

  it('#4 ảnh có chú thích, ngoặc nhọn, định nghĩa kiểu tham chiếu đều được tính và đổi đường dẫn khi xuất', () => {
    const body = [
      '![a](asset:p1 "Hình 1")',
      '![b](<asset:p2>)',
      '![c][ref]',
      '[ref]: asset:p3',
      '  [r2]: <asset:p4> "chú thích"',
      'Chữ thường asset:khong-phai-anh',
      '`![x](asset:p1)` trong code vẫn tính (an toàn: chỉ thêm ảnh vào sao lưu)',
    ].join('\n')
    expect(assetIdsIn(body)).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(referencedAssetIds([newNote({ title: 'N', body })])).toHaveLength(4)
    const out = rewriteAssetLinks(body, (id) => `../assets/${id}.webp`)
    expect(out).toContain('![a](../assets/p1.webp "Hình 1")')
    expect(out).toContain('![b](<../assets/p2.webp>)')
    expect(out).toContain('[ref]: ../assets/p3.webp')
    expect(out).toContain('[r2]: <../assets/p4.webp> "chú thích"')
    expect(out).toContain('Chữ thường asset:khong-phai-anh')
  })

  it('#5 xóa ảnh dưới khóa ghi: tất cả (xóa toàn bộ) hoặc chỉ ảnh không còn ghi chú nào nhắc tới (kể cả thùng rác)', async () => {
    const factory = new IDBFactory()
    const env = { store: createIdbStore(factory), locks: createFakeLocks(), legacy: null, now: () => NOW, lockTimeoutMs: 300 }
    await bootstrap(env, () => ({
      ...seeded(),
      notes: [newNote({ title: 'A', body: '![](asset:dung)' }), { ...newNote({ title: 'B', body: '![](asset:thung-rac)' }), deletedAt: NOW }],
    }))
    await commitAssets(env, [asset('dung'), asset('thung-rac'), asset('thua')])
    const pruned = await commitDeleteAssets(env, (latest, ids) => {
      const used = new Set(referencedAssetIds(latest.notes))
      return ids.filter((id) => !used.has(id))
    })
    expect(pruned).toEqual({ ok: true, deleted: 1 })
    expect((await env.store.listAssetIds()).sort()).toEqual(['dung', 'thung-rac'])
    expect(await commitDeleteAssets(env, (_l, ids) => ids)).toEqual({ ok: true, deleted: 2 })
    expect(await env.store.listAssetIds()).toEqual([])
  })

  it('#6 mốc sao lưu: bản xuất là bản mới nhất → revision của lần ghi mốc; tab khác đã ghi thêm → revision đã xuất', () => {
    const base = { ...seeded(), meta: { ...seeded().meta, revision: 10 } }
    expect(reducer(base, actions.recordBackup(10)).meta.lastBackupRevision).toBe(11)
    expect(reducer({ ...base, meta: { ...base.meta, revision: 12 } }, actions.recordBackup(10)).meta.lastBackupRevision).toBe(10)
  })
})
