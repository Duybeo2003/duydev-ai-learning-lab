import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { createInitialData } from '../domain/seed'
import { createFakeLocks } from '../testing/fakes'
import { bootstrap, commitAssets, readLatest, type CommitEnv } from './commit'
import { createIdbStore, type RecordStore, type StoredAsset } from './idbStore'

const NOW = '2026-11-28T08:00:00.000Z'
const initial = () => createInitialData(NOW, '2026-11-28', () => crypto.randomUUID())

function tab(factory: IDBFactory, locks = createFakeLocks()): CommitEnv & { store: RecordStore } {
  return { store: createIdbStore(factory), locks, legacy: null, now: () => NOW, lockTimeoutMs: 300 }
}

/** Blob giả (fake-indexeddb trong Node sao chép đối tượng thường; logic không phụ thuộc kiểu Blob thật). */
const asset = (id: string, size = 10): StoredAsset => ({
  id,
  type: 'image/webp',
  size,
  width: 4,
  height: 3,
  createdAt: NOW,
  blob: { size, type: 'image/webp' } as unknown as Blob,
})

describe('ảnh trong kho (M4)', () => {
  it('ghi dưới khóa ghi, đọc lại được; không đổi revision dữ liệu', async () => {
    const factory = new IDBFactory()
    const env = tab(factory)
    await bootstrap(env, initial)
    const before = await readLatest(env)
    const result = await commitAssets(env, [asset('a1'), asset('a2', 20)])
    expect(result).toEqual({ ok: true })
    const other = tab(factory)
    const back = await other.store.readAssets(['a1', 'a2', 'khong-co'])
    expect(back.map((a) => a?.size)).toEqual([10, 20, undefined])
    expect((await other.store.listAssetIds()).sort()).toEqual(['a1', 'a2'])
    const after = await readLatest(env)
    expect(after.kind === 'ok' && before.kind === 'ok' && after.data.meta.revision).toBe(before.kind === 'ok' && before.data.meta.revision)
  })

  it('chờ khóa khi tab khác đang ghi; hết thời gian chờ thì báo lỗi, không ghi gì', async () => {
    const factory = new IDBFactory()
    const locks = createFakeLocks()
    const env = tab(factory, locks)
    await bootstrap(env, initial)
    const release = await locks.hold()
    const result = await commitAssets(env, [asset('b1')])
    expect(result).toEqual({ ok: false, failure: { kind: 'lock_timeout' } })
    release()
    expect(await env.store.readAssets(['b1'])).toEqual([undefined])
  })

  it('thiếu Web Locks: chỉ đọc, không ghi ảnh', async () => {
    const factory = new IDBFactory()
    const env = { ...tab(factory), locks: null }
    const result = await commitAssets(env, [asset('c1')])
    expect(result.ok).toBe(false)
    expect(!result.ok && result.failure.kind).toBe('readonly')
  })

  it('thiết lập của thiết bị nằm ở khóa riêng, không lẫn vào dữ liệu học', async () => {
    const factory = new IDBFactory()
    const env = tab(factory)
    await bootstrap(env, initial)
    await env.store.putDevice('autoBackup', { name: 'sao-luu.json', lastAt: NOW })
    expect(await tab(factory).store.readDevice('autoBackup')).toEqual({ name: 'sao-luu.json', lastAt: NOW })
    const state = await readLatest(tab(factory))
    expect(state.kind).toBe('ok')
  })
})
