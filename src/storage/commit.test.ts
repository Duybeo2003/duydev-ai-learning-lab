import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { stableStringify } from '../domain/hash'
import { newNote } from '../domain/factories'
import { createInitialData } from '../domain/seed'
import type { AppData } from '../domain/types'
import { reducer } from '../state/reducer'
import { createFakeLocks, createMemoryStorage, quotaError } from '../testing/fakes'
import { V1_FIXTURE } from '../testing/fixtures'
import { bootstrap, commit, readLatest, resetUnreadable, type CommitEnv } from './commit'
import { APP_KEY, RevisionMismatchError, createIdbStore, metaRecordOf, openDatabase, type RecordStore } from './idbStore'
import { DATA_KEY } from './localStore'
import { migrateV1ToV2 } from './migrations'
import { AppDataV1Schema } from './schema'

const NOW = '2026-11-25T08:00:00.000Z'
const initial = () => createInitialData(NOW, '2026-11-25', () => crypto.randomUUID())
const addNote = (title: string) => (latest: AppData) => reducer(latest, { type: 'note/create', note: newNote({ title }), activity: null })

/** Một "tab": kho riêng (bộ nhớ đệm riêng) trên cùng một IndexedDB, dùng chung khóa. */
function tab(factory: IDBFactory, locks: ReturnType<typeof createFakeLocks>, legacy: Storage | null = null): CommitEnv & { store: RecordStore } {
  return { store: createIdbStore(factory), locks, legacy, now: () => NOW, lockTimeoutMs: 300 }
}

async function setup() {
  const factory = new IDBFactory()
  const locks = createFakeLocks()
  const env = tab(factory, locks)
  const boot = await bootstrap(env, initial)
  return { factory, locks, env, boot }
}

/** Đọc thẳng từ IndexedDB bằng một kho mới (không có bộ nhớ đệm) — như một tab vừa mở. */
async function stored(factory: IDBFactory): Promise<AppData> {
  const state = await readLatest(tab(factory, createFakeLocks()))
  if (state.kind !== 'ok') throw new Error(`Kho không ở trạng thái ok: ${state.kind}`)
  return state.data
}

/** Ghi thẳng một giá trị vào IndexedDB (giả lập dữ liệu hỏng). */
async function putRaw(factory: IDBFactory, storeName: string, value: unknown, key?: string) {
  const db = await openDatabase(factory)
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite')
    if (key === undefined) tx.objectStore(storeName).put(value)
    else tx.objectStore(storeName).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

describe('bootstrap trên IndexedDB', () => {
  it('lần đầu: tạo dữ liệu khởi đầu (12 chủ đề có việc khởi đầu) và ghi revision 1', async () => {
    const { factory, boot } = await setup()
    expect(boot.writable).toBe(true)
    expect(boot.notices).toEqual([{ kind: 'seeded' }])
    const data = await stored(factory)
    expect(data.schemaVersion).toBe(3)
    expect(data.meta.revision).toBe(1)
    expect(data.topics).toHaveLength(12)
    expect(data.topics.every((t) => t.tasks.length >= 2 && t.tasks.every((task) => !task.done))).toBe(true)
  })
  it('thiếu Web Locks: chỉ đọc, không ghi gì vào kho', async () => {
    const factory = new IDBFactory()
    const env = { ...tab(factory, createFakeLocks()), locks: null }
    const boot = await bootstrap(env, initial)
    expect(boot.writable).toBe(false)
    expect(boot.notices[0].kind).toBe('readonly')
    expect(await createIdbStore(factory).readMeta()).toBeNull()
  })
  it('thiếu IndexedDB: chỉ đọc', async () => {
    const boot = await bootstrap({ store: null, locks: createFakeLocks(), legacy: null, now: () => NOW }, initial)
    expect(boot.writable).toBe(false)
    expect(boot.notices[0].kind).toBe('readonly')
  })
  it('dữ liệu v1 trong localStorage: chuyển sang kho mới, GIỮ NGUYÊN bản gốc trong localStorage, không mất nội dung', async () => {
    const raw = JSON.stringify(V1_FIXTURE)
    const mem = createMemoryStorage({ [DATA_KEY]: raw })
    const factory = new IDBFactory()
    const boot = await bootstrap(tab(factory, createFakeLocks(), mem.storage), initial)
    expect(boot.writable).toBe(true)
    expect(boot.notices[0]).toMatchObject({ kind: 'migrated', fromVersion: 1, backupKey: DATA_KEY })
    expect(mem.map.get(DATA_KEY)).toBe(raw)
    const data = await stored(factory)
    expect(data.notes.map((n) => n.id)).toEqual(['n-status-codes', 'n-json'])
    const v1Note = V1_FIXTURE.notes[0]
    for (const value of [v1Note.content, v1Note.examples, v1Note.questions].filter((v) => v.trim())) {
      expect(data.notes[0].body).toContain(value)
    }
    expect(data.workflows[0].testRuns).toHaveLength(1)
    expect(data.activity[0].kind).toBe('data_migrated')
  })
  it('dữ liệu v2 trong localStorage: bài "Cần ôn lại" vào hàng ôn, chủ đề thêm trường mới rỗng', async () => {
    const v2 = migrateV1ToV2(AppDataV1Schema.parse(V1_FIXTURE), NOW)
    v2.notes[0] = { ...v2.notes[0], status: 'review' }
    const mem = createMemoryStorage({ [DATA_KEY]: JSON.stringify(v2) })
    const factory = new IDBFactory()
    const boot = await bootstrap(tab(factory, createFakeLocks(), mem.storage), initial)
    expect(boot.notices[0]).toMatchObject({ kind: 'migrated', fromVersion: 2 })
    const data = await stored(factory)
    expect(data.notes[0].review).toMatchObject({ step: 1, lastReviewedOn: null })
    expect(data.topics.every((t) => t.goal === '' && t.tasks.length === 0)).toBe(true)
  })
  it('localStorage cũ bị hỏng: không ghi gì, chỉ đọc; "bắt đầu lại" ghi vào kho mới và vẫn giữ bản hỏng trong localStorage', async () => {
    const mem = createMemoryStorage({ [DATA_KEY]: '{"schemaVersion":2, hỏng' })
    const factory = new IDBFactory()
    const env = tab(factory, createFakeLocks(), mem.storage)
    const boot = await bootstrap(env, initial)
    expect(boot.writable).toBe(false)
    expect(boot.notices[0].kind).toBe('corrupt')
    expect(boot.unreadableRaw).toBe('{"schemaVersion":2, hỏng')
    expect(await env.store.readMeta()).toBeNull()
    const reset = await resetUnreadable(env, boot.revisionAtLoad, initial)
    expect(reset.ok).toBe(true)
    expect((await stored(factory)).topics).toHaveLength(12)
    expect(mem.map.get(DATA_KEY)).toBe('{"schemaVersion":2, hỏng')
  })
  it('bản ghi trong kho bị hỏng: không ghi đè, chép bản gốc sang store backups, chỉ đọc', async () => {
    const { factory } = await setup()
    await putRaw(factory, 'notes', { id: 'hong', title: '' })
    const env = tab(factory, createFakeLocks())
    const boot = await bootstrap(env, initial)
    expect(boot.writable).toBe(false)
    expect(boot.notices[0].kind).toBe('corrupt')
    const notice = boot.notices[0] as { backupKey: string }
    expect(await env.store.readBackup(notice.backupKey.replace('IndexedDB/backups/', ''))).toBe(boot.unreadableRaw)
    // commit cũng từ chối ghi khi kho hỏng.
    const result = await commit(env, addNote('x'))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure).toMatchObject({ kind: 'storage_state', state: 'corrupt' })
  })
  it('bắt đầu lại bị từ chối khi tab khác đã ghi kể từ lúc báo lỗi', async () => {
    const { factory, locks } = await setup()
    await putRaw(factory, 'notes', { id: 'hong', title: '' })
    const env = tab(factory, locks)
    const boot = await bootstrap(env, initial)
    // Tab khác đã sửa xong (ghi revision mới) trong lúc tab này còn hiện thông báo.
    const fixed = metaRecordOf({ ...initial(), meta: { revision: (boot.revisionAtLoad ?? 0) + 1, savedAt: NOW, lastBackupAt: null, lastBackupRevision: null } })
    await putRaw(factory, 'meta', fixed, APP_KEY)
    const result = await resetUnreadable(env, boot.revisionAtLoad, initial)
    expect(result.ok).toBe(false)
  })
  it('kho do phiên bản mới hơn ghi: không ghi đè', async () => {
    const { factory } = await setup()
    const meta = await createIdbStore(factory).readMeta()
    await putRaw(factory, 'meta', { ...meta, schemaVersion: 9 }, APP_KEY)
    const boot = await bootstrap(tab(factory, createFakeLocks()), initial)
    expect(boot.writable).toBe(false)
    expect(boot.notices[0]).toMatchObject({ kind: 'newer', version: 9 })
    expect((await createIdbStore(factory).readMeta())?.schemaVersion).toBe(9)
  })
})

describe('commit: ghi an toàn', () => {
  it('ghi thành công: tăng revision, đọc lại khớp; tab mới mở thấy đúng thứ tự lộ trình', async () => {
    const { factory, env } = await setup()
    const before = await stored(factory)
    const result = await commit(env, (d) => reducer(addNote('Bài 1')(d), { type: 'topic/move', id: d.topics[1].id, direction: -1, at: NOW }))
    expect(result.ok).toBe(true)
    const after = await stored(factory)
    expect(after.meta.revision).toBe(2)
    expect(after.notes.some((n) => n.title === 'Bài 1')).toBe(true)
    expect(after.topics.map((t) => t.id)).toEqual([before.topics[1].id, before.topics[0].id, ...before.topics.slice(2).map((t) => t.id)])
    if (result.ok) expect(stableStringify(after)).toBe(stableStringify(result.data))
  })
  it('hết dung lượng: không báo thành công, dữ liệu cũ giữ nguyên', async () => {
    const { factory, env } = await setup()
    const before = stableStringify(await stored(factory))
    const original = env.store.write
    env.store.write = async () => {
      throw quotaError()
    }
    const result = await commit(env, addNote('Bài lỗi'))
    env.store.write = original
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure).toMatchObject({ kind: 'write_failed', reason: 'quota' })
    expect(stableStringify(await stored(factory))).toBe(before)
  })
  it('put() ném lỗi giữa giao dịch: hủy cả giao dịch, không ghi dở dang', async () => {
    const { factory, env } = await setup()
    const before = stableStringify(await stored(factory))
    const original = env.store.write
    // Kho thật, nhưng bản ghi thứ hai không sao chép được → lỗi giữa chừng; bản ghi thứ nhất không được ghi.
    env.store.write = (change) =>
      original({ ...change, puts: [...change.puts, { collection: 'notes', value: { id: 'bad', fn: () => 1 } as never }] })
    const result = await commit(env, addNote('Bài A'))
    env.store.write = original
    expect(result.ok).toBe(false)
    expect(stableStringify(await stored(factory))).toBe(before)
  })
  it('bước đọc lại phát hiện dữ liệu không khớp: không báo thành công', async () => {
    const { env } = await setup()
    const original = env.store.readRecords
    env.store.readRecords = async (keys) => keys.map(() => undefined)
    const result = await commit(env, addNote('Bài mất'))
    env.store.readRecords = original
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure.kind).toBe('verify_failed')
  })
  it('thiếu Web Locks hoặc IndexedDB: không ghi (không có chế độ ghi không khóa)', async () => {
    const { env } = await setup()
    for (const broken of [{ ...env, locks: null }, { ...env, store: null }]) {
      const result = await commit(broken, addNote('x'))
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.failure.kind).toBe('readonly')
    }
  })
  it('chờ khóa quá lâu: báo lỗi, không ghi', async () => {
    const { factory, locks, env } = await setup()
    const release = await locks.hold()
    const result = await commit(env, addNote('x'))
    release()
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure.kind).toBe('lock_timeout')
    expect((await stored(factory)).meta.revision).toBe(1)
  })
  it('thao tác không hợp lệ (DomainError): không ghi', async () => {
    const { env } = await setup()
    const result = await commit(env, (d) => reducer(d, { type: 'trash/move', collection: 'notes', id: 'khong-ton-tai', at: NOW, activity: null }))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure.kind).toBe('invalid')
  })
  it('ghi so-rồi-ghi: revision trong DB khác revision đã đọc thì giao dịch bị hủy', async () => {
    const { factory } = await setup()
    const store = createIdbStore(factory)
    const data = await stored(factory)
    await expect(store.write({ expectedRevision: 99, meta: metaRecordOf(data), puts: [], deletes: [] })).rejects.toBeInstanceOf(RevisionMismatchError)
    expect((await store.readMeta())?.revision).toBe(1)
  })
  it('nhật ký hoạt động bị cắt bớt: bản ghi cũ bị xóa khỏi kho, không còn sót', async () => {
    const { factory, env } = await setup()
    await commit(env, (d) => ({ ...d, activity: Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, at: NOW, kind: 'note_created' as const, title: `t${i}` })) }))
    await commit(env, (d) => ({ ...d, activity: d.activity.slice(0, 2) }))
    expect((await stored(factory)).activity.map((a) => a.id)).toEqual(['a0', 'a1'])
  })
})

describe('commit: nhiều tab', () => {
  it('tab có bộ nhớ đệm cũ vẫn đọc bản mới nhất trước khi ghi: không mất bài của tab kia', async () => {
    const { factory, locks, env: tabA } = await setup()
    const tabB = tab(factory, locks)
    await readLatest(tabB) // tab B nạp bộ nhớ đệm ở revision 1
    expect((await commit(tabA, addNote('Bài X của tab A'))).ok).toBe(true)
    expect((await commit(tabB, addNote('Bài Y của tab B'))).ok).toBe(true)
    const data = await stored(factory)
    expect(data.notes.map((n) => n.title)).toEqual(expect.arrayContaining(['Bài X của tab A', 'Bài Y của tab B']))
    expect(data.meta.revision).toBe(3)
  })
  it('2 tab cùng chờ khóa rồi ghi: cả hai bài đều còn', async () => {
    const { factory, locks, env: tabA } = await setup()
    const tabB = tab(factory, locks)
    const release = await locks.hold()
    const a = commit(tabA, addNote('Bài của tab A'))
    const b = commit(tabB, addNote('Bài của tab B'))
    release()
    const [ra, rb] = await Promise.all([a, b])
    expect(ra.ok && rb.ok).toBe(true)
    const data = await stored(factory)
    expect(data.notes.map((n) => n.title)).toEqual(expect.arrayContaining(['Bài của tab A', 'Bài của tab B']))
    expect(data.meta.revision).toBe(3)
  })
  it('xung đột phát hiện bằng bản chụp, kể cả khi updatedAt trùng', async () => {
    const { factory, locks, env } = await setup()
    const note = newNote({ title: 'Gốc' })
    await commit(env, (d) => reducer(d, { type: 'note/create', note, activity: null }))
    const base = stableStringify((await stored(factory)).notes.find((n) => n.id === note.id))
    // Tab khác sửa nội dung nhưng giữ nguyên updatedAt.
    await commit(tab(factory, locks), (d) => ({ ...d, notes: d.notes.map((n) => (n.id === note.id ? { ...n, body: 'Tab khác sửa' } : n)) }))
    const result = await commit(env, (d) => reducer(d, { type: 'note/update', note: { ...note, body: 'Bản của tôi' }, activity: null }), {
      type: 'entity',
      collection: 'notes',
      id: note.id,
      base,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure.kind).toBe('conflict')
    expect((await stored(factory)).notes.find((n) => n.id === note.id)?.body).toBe('Tab khác sửa')
  })
  it('xác nhận ghi đè đã cũ bị từ chối nếu tab khác sửa tiếp', async () => {
    const { factory, locks, env } = await setup()
    const other = tab(factory, locks)
    const note = newNote({ title: 'A' })
    await commit(env, (d) => reducer(d, { type: 'note/create', note, activity: null }))
    const myBase = stableStringify((await stored(factory)).notes.find((n) => n.id === note.id))
    const edit = (body: string) => commit(other, (d) => ({ ...d, notes: d.notes.map((n) => (n.id === note.id ? { ...n, body } : n)) }))
    const mine = (base: string) =>
      commit(env, (d) => reducer(d, { type: 'note/update', note: { ...note, body: 'Của tôi' }, activity: null }), {
        type: 'entity',
        collection: 'notes',
        id: note.id,
        base,
      })
    await edit('Tab khác lần 1')
    const first = await mine(myBase)
    expect(first.ok).toBe(false)
    const seen = !first.ok && first.failure.kind === 'conflict' ? first.failure.currentSnapshot : ''
    await edit('Tab khác lần 2') // trong lúc hộp thoại còn mở
    const override = await mine(seen)
    expect(override.ok).toBe(false)
    if (!override.ok) expect(override.failure.kind).toBe('conflict')
    expect((await stored(factory)).notes.find((n) => n.id === note.id)?.body).toBe('Tab khác lần 2')
  })
  it('đối tượng đã bị xóa vĩnh viễn ở tab khác: báo "deleted"', async () => {
    const { factory, locks, env } = await setup()
    const note = newNote({ title: 'Sẽ bị xóa' })
    await commit(env, (d) => reducer(d, { type: 'note/create', note, activity: null }))
    const base = stableStringify((await stored(factory)).notes.find((n) => n.id === note.id))
    const other = tab(factory, locks)
    await commit(other, (d) => reducer(d, { type: 'trash/move', collection: 'notes', id: note.id, at: NOW, activity: null }))
    await commit(other, (d) => reducer(d, { type: 'trash/purge', collection: 'notes', id: note.id, expectedDeletedAt: NOW, at: NOW, activity: null }))
    const result = await commit(env, (d) => reducer(d, { type: 'note/update', note, activity: null }), { type: 'entity', collection: 'notes', id: note.id, base })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure.kind).toBe('deleted')
  })
  it('nhập/thay thế gắn với revision đã xem trước: tab khác ghi chen vào thì báo revision_changed', async () => {
    const { factory, locks, env } = await setup()
    await commit(tab(factory, locks), addNote('Tab khác vừa lưu'))
    const result = await commit(env, (d) => reducer(d, { type: 'data/clearAll' }), { type: 'revision', expected: 1 })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure.kind).toBe('revision_changed')
  })
  it('báo các tab khác sau khi ghi thành công (notify), không báo khi thất bại', async () => {
    const { env } = await setup()
    const seen: number[] = []
    const withNotify = { ...env, notify: (revision: number) => seen.push(revision) }
    await commit(withNotify, addNote('ok'))
    await commit(withNotify, (d) => reducer(d, { type: 'trash/move', collection: 'notes', id: 'khong-co', at: NOW, activity: null }))
    expect(seen).toEqual([2])
  })
})

describe('sửa sau code-review M1', () => {
  it('bộ nhớ đệm theo epoch: kho bị ghi lại từ đầu với CÙNG revision thì tab cũ vẫn đọc lại, không ghi đè bằng bản cũ', async () => {
    const { factory, locks } = await setup()
    const tabB = tab(factory, locks)
    await readLatest(tabB) // tab B nhớ đệm revision 1 (bản khởi tạo cũ)
    const oldTopicIds = tabB.store.cache!.data.topics.map((t) => t.id)
    // Kho bị xóa sạch (vd. người dùng xóa dữ liệu trang) rồi một tab khác khởi tạo lại: lại là revision 1.
    const db = await openDatabase(factory)
    await new Promise<void>((resolve) => {
      const t = db.transaction(['meta', 'topics', 'notes', 'skills', 'workflows', 'resources'], 'readwrite')
      for (const name of ['meta', 'topics', 'notes', 'skills', 'workflows', 'resources']) t.objectStore(name).clear()
      t.oncomplete = () => resolve()
    })
    db.close()
    await bootstrap(tab(factory, locks), initial)
    const reseeded = await stored(factory)
    expect(reseeded.meta.revision).toBe(1)
    expect((await commit(tabB, addNote('Bài sau khi khởi tạo lại'))).ok).toBe(true)
    const after = await stored(factory)
    expect(after.topics.map((t) => t.id)).toEqual(reseeded.topics.map((t) => t.id))
    expect(after.topics.map((t) => t.id)).not.toEqual(oldTopicIds)
  })
  it('dữ liệu hỏng: tải lại nhiều lần chỉ giữ MỘT bản sao trong store backups', async () => {
    const { factory } = await setup()
    await putRaw(factory, 'notes', { id: 'hong', title: '' })
    for (let i = 0; i < 3; i++) await bootstrap(tab(factory, createFakeLocks()), initial)
    const db = await openDatabase(factory)
    const keys = await new Promise<IDBValidKey[]>((resolve) => {
      const req = db.transaction('backups', 'readonly').objectStore('backups').getAllKeys()
      req.onsuccess = () => resolve(req.result)
    })
    db.close()
    expect(keys).toHaveLength(1)
  })
  it('"bắt đầu lại" vẫn được khi revision trong meta bị hỏng (không phải số nguyên)', async () => {
    const { factory } = await setup()
    const meta = await createIdbStore(factory).readMeta()
    await putRaw(factory, 'meta', { ...meta, revision: '5' }, APP_KEY)
    const env = tab(factory, createFakeLocks())
    const boot = await bootstrap(env, initial)
    expect(boot.notices[0].kind).toBe('corrupt')
    const reset = await resetUnreadable(env, boot.revisionAtLoad, initial)
    expect(reset.ok).toBe(true)
    expect((await stored(factory)).meta.revision).toBe(1)
  })
  it('IndexedDB tạm không đọc được: chỉ đọc và KHÔNG hiện bản localStorage cũ như dữ liệu hiện tại', async () => {
    const mem = createMemoryStorage({ [DATA_KEY]: JSON.stringify(V1_FIXTURE) })
    const broken = createIdbStore(new IDBFactory())
    broken.readMeta = async () => {
      throw new Error('bị chặn')
    }
    const boot = await bootstrap({ store: broken, locks: createFakeLocks(), legacy: mem.storage, now: () => NOW }, initial)
    expect(boot.writable).toBe(false)
    expect(boot.data.notes).toHaveLength(0)
    // Trình duyệt không có IndexedDB (chưa từng chuyển): hiện bản localStorage để đọc và xuất.
    const noStore = await bootstrap({ store: null, locks: createFakeLocks(), legacy: mem.storage, now: () => NOW }, initial)
    expect(noStore.data.notes).toHaveLength(2)
  })
})
