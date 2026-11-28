import { IDBFactory } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newNote, newTopic } from '../domain/factories'
import { createInitialData } from '../domain/seed'
import type { AppData } from '../domain/types'
import { reducer, type Action } from '../state/reducer'
import { actions } from '../state/actions'
import { createFakeLocks } from '../testing/fakes'
import { handle, type Env } from '../../server/src/handler.ts'
import { createSqliteD1 } from '../../server/testing/sqliteD1.ts'
import { bootstrap, commit, commitAssets, readLatest, type CommitEnv } from './commit'
import { createIdbStore, type RecordStore } from './idbStore'
import { newSyncConfig, readSyncConfig, runSync, updateSyncConfig, writeSyncConfig, type SyncDeps } from './syncClient'
import type { SyncItem } from './syncMerge'

/**
 * Bộ đồng bộ phía app chạy với CHÍNH handler của máy chủ (SQLite trong tiến trình); fetch được nối thẳng vào handler.
 * File *.int.test.ts có kiểu Node (tsconfig.int.json) vì dùng node:sqlite.
 */
const TOKEN = 'ma-dong-bo-unit-test-dai-hon-24-ky-tu'
const URL_BASE = 'http://sync.test'
const NOW = '2026-11-28T08:00:00.000Z'

/** Đồng hồ giả tăng dần (sau NOW): các lần sửa và bản ghi xóa luôn mới hơn dữ liệu khởi đầu, như khi dùng thật. */
let tick = 0
const clock = () => new Date(Date.parse('2026-11-28T09:00:00.000Z') + ++tick * 1000).toISOString()

function server(): Env {
  return { DB: createSqliteD1(), SYNC_TOKEN: TOKEN }
}

function useServer(env: Env, hook?: (req: Request) => void) {
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const req = new Request(input, init)
    hook?.(req)
    return handle(req, env)
  })
}

async function device(seed: (d: AppData) => AppData = (d) => d): Promise<{ env: CommitEnv & { store: RecordStore }; deps: SyncDeps }> {
  const env = { store: createIdbStore(new IDBFactory()), locks: createFakeLocks(), legacy: null, now: () => NOW }
  await bootstrap(env, () => seed(createInitialData(NOW, '2026-11-28', () => crypto.randomUUID())))
  const deps: SyncDeps = {
    store: env.store,
    readLatest: async () => {
      const s = await readLatest(env)
      if (s.kind !== 'ok') throw new Error(s.kind)
      return s.data
    },
    apply: (action: Action) => commit(env, (latest) => reducer(latest, action)),
    applySync: (items, replace, keepLocalOrder) => ({ ...(actions.applySync(items, replace, keepLocalOrder) as Extract<Action, { type: 'sync/apply' }>), at: clock() }),
    putAssets: (assets) => commitAssets(env, assets),
    now: clock,
  }
  await writeSyncConfig(env.store, newSyncConfig(URL_BASE, TOKEN))
  return { env, deps }
}

const status = async (env: Env) =>
  (await (await handle(new Request(`${URL_BASE}/v1/status`, { headers: { authorization: `Bearer ${TOKEN}` } }), env)).json()) as { records: number; rev: number }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('đồng bộ phía app với máy chủ thật (M6)', () => {
  it('hai máy: A đẩy, B dùng dữ liệu máy chủ (giữ nội dung minh họa của B, không trùng chủ đề), sửa ở B về tới A', async () => {
    const srv = server()
    useServer(srv)
    const a = await device((d) => ({ ...d, notes: [...d.notes, newNote({ id: 'n1', title: 'Từ A', updatedAt: NOW })] }))
    expect((await runSync(a.deps)).kind).toBe('ok')
    const b = await device()
    const samplesB = (await b.deps.readLatest()).notes.filter((n) => n.isSample).length
    expect(samplesB).toBeGreaterThan(0)
    expect(await runSync(b.deps, { mode: 'replace-local' })).toMatchObject({ kind: 'ok', pushed: 0 })
    const dataB = await b.deps.readLatest()
    expect(dataB.topics).toHaveLength(12)
    expect(dataB.notes.find((n) => n.id === 'n1')?.title).toBe('Từ A')
    expect(dataB.notes.filter((n) => n.isSample)).toHaveLength(samplesB)
    const note = dataB.notes.find((n) => n.id === 'n1')!
    expect((await b.deps.apply(actions.updateNote({ ...note, title: 'Sửa ở B', updatedAt: clock() }))).ok).toBe(true)
    // Ghi chú + dòng hoạt động "sửa ghi chú".
    expect(await runSync(b.deps)).toMatchObject({ kind: 'ok', pushed: 2 })
    await runSync(a.deps)
    expect((await a.deps.readLatest()).notes.find((n) => n.id === 'n1')?.title).toBe('Sửa ở B')
  })

  it('#2 ngắt kết nối trong lúc đang đồng bộ: lần đồng bộ dở không ghi lại mã đã quên', async () => {
    const srv = server()
    const a = await device()
    let disconnected = false
    useServer(srv, (req) => {
      if (!disconnected && new URL(req.url).pathname === '/v1/push') {
        disconnected = true
        void writeSyncConfig(a.env.store, null)
      }
    })
    expect((await runSync(a.deps)).kind).toBe('not-configured')
    expect(await readSyncConfig(a.env.store)).toBeNull()
    await writeSyncConfig(a.env.store, newSyncConfig(URL_BASE, TOKEN))
    expect((await updateSyncConfig(a.env.store, (c) => (c ? { ...c, auto: false } : null)))?.auto).toBe(false)
  })

  it('#5 lựa chọn "dùng dữ liệu máy chủ" còn nguyên nếu lần đồng bộ đầu lỗi', async () => {
    const srv = server()
    useServer(srv)
    const a = await device((d) => ({ ...d, notes: [...d.notes, newNote({ id: 'n1', title: 'Từ A', updatedAt: NOW })] }))
    await runSync(a.deps)
    const b = await device()
    await writeSyncConfig(b.env.store, newSyncConfig(URL_BASE, TOKEN, 'replace-local'))
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('mất mạng')
    })
    await expect(runSync(b.deps)).rejects.toThrow(/Không kết nối được/)
    expect((await readSyncConfig(b.env.store))?.pendingMode).toBe('replace-local')
    useServer(srv)
    expect((await runSync(b.deps)).kind).toBe('ok')
    expect((await b.deps.readLatest()).topics).toHaveLength(12)
    expect((await readSyncConfig(b.env.store))?.pendingMode).toBeUndefined()
  })

  it('#9 máy chủ bị tạo lại (rev về 0): máy đẩy lại đủ dữ liệu', async () => {
    useServer(server())
    const a = await device((d) => ({ ...d, notes: [...d.notes, newNote({ id: 'n1', title: 'Từ A', updatedAt: NOW })] }))
    await runSync(a.deps)
    const fresh = server()
    useServer(fresh)
    const result = await runSync(a.deps)
    expect(result.kind === 'ok' && result.pushed).toBeGreaterThan(12)
    expect((await status(fresh)).records).toBeGreaterThan(12)
  })

  it('#4 xóa nhiều bất thường phải hỏi, kể cả khi bản đồ có nhiều khóa hoạt động; đồng ý thì xóa trên máy chủ', async () => {
    const srv = server()
    useServer(srv)
    const a = await device()
    await runSync(a.deps)
    const config = (await readSyncConfig(a.env.store))!
    const padded = { ...config.synced }
    for (let i = 0; i < 1000; i++) padded[`activity/cu-${i}`] = 'h'
    await writeSyncConfig(a.env.store, { ...config, synced: padded })
    await a.deps.apply(actions.clearAll())
    expect(await runSync(a.deps)).toMatchObject({ kind: 'confirm-deletions', count: 12 })
    expect(Object.keys((await readSyncConfig(a.env.store))!.synced).some((k) => k.startsWith('activity/cu-'))).toBe(false)
    expect(await runSync(a.deps, { confirmDeletions: true })).toMatchObject({ kind: 'ok', pushed: 12 })
    // Máy mới tải về: không còn chủ đề nào.
    const b = await device()
    await runSync(b.deps, { mode: 'replace-local' })
    expect((await b.deps.readLatest()).topics).toEqual([])
  })

  it('#6 ghi chú nhiều ký tự phải thoát (", \\n): đo đúng kích thước gửi đi, bỏ qua và báo, không làm hỏng cả lần đồng bộ', async () => {
    useServer(server())
    // Nội dung ~600 nghìn ký tự (trong giới hạn của ứng dụng); JSON gửi đi bị thoát hai lần nên ~1,8 MB > giới hạn 1,4 MB.
    const body = '"x"\n'.repeat(150_000)
    const a = await device((d) => ({ ...d, notes: [...d.notes, newNote({ id: 'lon', title: 'Lớn', body, updatedAt: NOW })] }))
    expect(await runSync(a.deps)).toMatchObject({ kind: 'ok', tooLarge: ['notes/lon'] })
  })

  it('#8 thứ tự chủ đề vừa đổi trên máy này không bị thứ tự từ máy chủ ghi đè', async () => {
    useServer(server())
    const a = await device()
    await runSync(a.deps)
    const b = await device()
    await runSync(b.deps, { mode: 'replace-local' })
    await b.deps.apply(actions.createTopic(newTopic({ title: 'Chủ đề của B' }, clock())))
    await runSync(b.deps)
    const dataA = await a.deps.readLatest()
    await a.deps.apply(actions.moveTopic(dataA.topics[1].id, -1))
    const movedOrder = (await a.deps.readLatest()).topics.map((t) => t.id)
    await runSync(a.deps)
    const after = (await a.deps.readLatest()).topics.map((t) => t.id)
    expect(after.slice(0, 12)).toEqual(movedOrder)
    expect(after).toHaveLength(13)
    await runSync(b.deps)
    expect((await b.deps.readLatest()).topics.map((t) => t.id).slice(0, 2)).toEqual(movedOrder.slice(0, 2))
  })

  it('#7 cùng thời điểm sửa: hai phía chọn cùng một bản (nội dung lớn hơn), không đẩy qua đẩy lại mãi', async () => {
    useServer(server())
    const a = await device((d) => ({ ...d, notes: [...d.notes, newNote({ id: 'n1', title: 'AAA', updatedAt: NOW })] }))
    await runSync(a.deps)
    const b = await device((d) => ({ ...d, notes: [...d.notes, newNote({ id: 'n1', title: 'ZZZ', updatedAt: NOW })] }))
    await runSync(b.deps)
    await runSync(a.deps)
    expect((await a.deps.readLatest()).notes.find((n) => n.id === 'n1')?.title).toBe('ZZZ')
    expect((await b.deps.readLatest()).notes.find((n) => n.id === 'n1')?.title).toBe('ZZZ')
    expect(await runSync(a.deps)).toMatchObject({ kind: 'ok', pushed: 0 })
    expect(await runSync(b.deps)).toMatchObject({ kind: 'ok', pushed: 0 })
  })
})

describe('máy chủ: mốc kéo không bỏ sót lần đẩy chen giữa (#1)', () => {
  it('lần đẩy ghi xen giữa lúc chụp rev và lúc đọc bản ghi được trả ở lần kéo sau', async () => {
    const env = server()
    const call = (path: string, init: RequestInit = {}) =>
      handle(new Request(URL_BASE + path, { ...init, headers: { authorization: `Bearer ${TOKEN}`, ...(init.headers as Record<string, string>) } }), env)
    const push = (items: SyncItem[]) => call('/v1/push', { method: 'POST', body: JSON.stringify({ items }) })
    await push([{ c: 'notes', id: 'a', u: NOW, d: false, b: '{"id":"a"}' }])
    const db = env.DB
    let injected: Promise<unknown> | null = null
    env.DB = {
      batch: (s) => db.batch(s),
      prepare(sql: string) {
        if (!injected && sql.includes('rev <= ?5')) injected = push([{ c: 'notes', id: 'b', u: NOW, d: false, b: '{"id":"b"}' }])
        return db.prepare(sql)
      },
    }
    const first = (await (await call('/v1/pull?since=0')).json()) as { rev: number; items: Array<{ id: string }> }
    await injected
    expect(first.items.map((i) => i.id)).toEqual(['a'])
    expect(first.rev).toBe(1)
    const second = (await (await call(`/v1/pull?since=${first.rev}`)).json()) as { items: Array<{ id: string }> }
    expect(second.items.map((i) => i.id)).toEqual(['b'])
  })
})
