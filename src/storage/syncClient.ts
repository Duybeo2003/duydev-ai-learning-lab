import { referencedAssetIds } from '../domain/library'
import type { AppData, ISODateTime } from '../domain/types'
import type { Action } from '../state/reducer'
import type { AssetWriteResult, CommitResult } from './commit'
import type { RecordStore, StoredAsset } from './idbStore'
import { bodyHash, keyOf, localOrderChanged, needsDeletionConfirm, planPush, type SyncItem, type SyncedMap } from './syncMerge'

/**
 * Đồng bộ với máy chủ của người dùng (M6, Cloudflare Worker + D1). Chỉ chạy sau khi người dùng kết nối máy này
 * (nhập địa chỉ máy chủ và mã đồng bộ). Mọi thay đổi dữ liệu học đi qua `apply` (= run → commit() có khóa).
 *
 * Thứ tự mỗi lần: kéo về (theo trang) → áp dụng → tính phần cần đẩy → đẩy theo lô → ảnh lên/xuống → lưu mốc.
 * Mốc và bản đồ "máy chủ đang có gì" (hash từng bản ghi) là thiết lập của thiết bị (store meta, khóa `device:sync`).
 */
export interface SyncConfig {
  url: string
  token: string
  since: number
  afterC: string
  afterId: string
  synced: SyncedMap
  lastSyncAt: ISODateTime | null
  serverRev: number
  auto: boolean
  /** Người dùng đã chọn "dùng dữ liệu trên máy chủ" khi kết nối: giữ lựa chọn này tới khi một lần đồng bộ thành công. */
  pendingMode?: 'replace-local'
}

const KEY = 'sync'
export const SYNC_LOCK = 'duydev-ai-lab:sync'
/** Gói miễn phí của Cloudflare: 10 ms CPU mỗi request → lô nhỏ. */
export const PUSH_BATCH_ITEMS = 100
export const PUSH_BATCH_BYTES = 512 * 1024
export const MAX_ITEM_BYTES = 1_400_000
export const PULL_LIMIT = 100

export type SyncErrorKind = 'network' | 'auth' | 'server' | 'apply' | 'config'
export class SyncError extends Error {
  kind: SyncErrorKind
  constructor(kind: SyncErrorKind, message: string) {
    super(message)
    this.kind = kind
  }
}

export async function readSyncConfig(store: RecordStore | null): Promise<SyncConfig | null> {
  if (!store) return null
  const value = (await store.readDevice(KEY)) as SyncConfig | null | undefined
  return value && typeof value.url === 'string' && typeof value.token === 'string' ? value : null
}

export async function writeSyncConfig(store: RecordStore, config: SyncConfig | null): Promise<void> {
  await store.putDevice(KEY, config)
}

export function newSyncConfig(url: string, token: string, pendingMode?: 'replace-local'): SyncConfig {
  const config: SyncConfig = { url: url.trim().replace(/\/+$/, ''), token: token.trim(), since: 0, afterC: '', afterId: '', synced: {}, lastSyncAt: null, serverRev: 0, auto: true }
  if (pendingMode) config.pendingMode = pendingMode
  return config
}

/**
 * Đổi thiết lập đồng bộ dưới CÙNG khóa với runSync (chờ lần đồng bộ đang chạy xong): ngắt kết nối hay tắt tự đồng bộ
 * không bị lần đồng bộ dở ghi đè.
 */
export async function updateSyncConfig(store: RecordStore, fn: (current: SyncConfig | null) => SyncConfig | null): Promise<SyncConfig | null> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined
  const work = async () => {
    const next = fn(await readSyncConfig(store))
    await writeSyncConfig(store, next)
    return next
  }
  return locks ? (locks.request(SYNC_LOCK, work) as Promise<SyncConfig | null>) : work()
}

async function call(config: Pick<SyncConfig, 'url' | 'token'>, path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response
  try {
    response = await fetch(config.url + path, {
      ...init,
      headers: { authorization: `Bearer ${config.token}`, ...(init.headers as Record<string, string> | undefined) },
    })
  } catch {
    throw new SyncError('network', 'Không kết nối được máy chủ đồng bộ (mất mạng, sai địa chỉ, hoặc máy chủ chưa cho phép trang này).')
  }
  if (response.status === 401) throw new SyncError('auth', 'Mã đồng bộ không đúng.')
  if (!response.ok) {
    const detail = ((await response.json().catch(() => null)) as { error?: string } | null)?.error
    throw new SyncError('server', `Máy chủ đồng bộ báo lỗi ${response.status}${detail ? `: ${detail}` : ''}.`)
  }
  return response
}

/** Kiểm tra địa chỉ và mã trước khi lưu: trả về số liệu của máy chủ. */
export async function checkServer(url: string, token: string): Promise<{ rev: number; records: number }> {
  const config = newSyncConfig(url, token)
  if (!/^https?:\/\//i.test(config.url)) throw new SyncError('config', 'Địa chỉ máy chủ phải bắt đầu bằng https:// (hoặc http://localhost khi thử).')
  if (config.token.length < 24) throw new SyncError('config', 'Mã đồng bộ có ít nhất 24 ký tự.')
  const body = (await (await call(config, '/v1/status')).json()) as { rev: number; records: number; version: number }
  if (body.version !== 1) throw new SyncError('server', 'Máy chủ đồng bộ dùng phiên bản giao thức khác.')
  return { rev: body.rev, records: body.records }
}

export interface SyncDeps {
  store: RecordStore
  /** Đọc dữ liệu mới nhất trong kho (không qua React). */
  readLatest: () => Promise<AppData>
  /** Ghi qua commit() (AppDataProvider.run). */
  apply: (action: Action) => Promise<CommitResult>
  applySync: (items: SyncItem[], replace: boolean, keepLocalOrder: boolean) => Action
  putAssets: (assets: StoredAsset[]) => Promise<AssetWriteResult>
  now: () => ISODateTime
}

export type SyncResult =
  | { kind: 'ok'; pulled: number; pushed: number; imagesUp: number; imagesDown: number; tooLarge: string[]; at: ISODateTime; revision: number }
  | { kind: 'confirm-deletions'; count: number }
  | { kind: 'busy' }
  | { kind: 'not-configured' }

async function withSyncLock<T>(fn: () => Promise<T>): Promise<T | 'busy'> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined
  if (!locks) return fn()
  return locks.request(SYNC_LOCK, { ifAvailable: true }, async (lock) => (lock ? fn() : 'busy')) as Promise<T | 'busy'>
}

function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length
}

async function applyItems(deps: SyncDeps, items: SyncItem[], replace: boolean, keepLocalOrder = false): Promise<AppData | null> {
  if (items.length === 0 && !replace) return null
  const result = await deps.apply(deps.applySync(items, replace, keepLocalOrder))
  if (!result.ok) {
    const message = 'message' in result.failure ? String(result.failure.message) : result.failure.kind
    throw new SyncError('apply', `Chưa áp dụng được dữ liệu từ máy chủ (dữ liệu trên máy này chưa bị đổi): ${message}`)
  }
  return result.data
}

/**
 * Một lần đồng bộ. mode 'replace-local': máy mới kết nối vào máy chủ đã có dữ liệu và người dùng chọn dùng dữ liệu
 * trên máy chủ. confirmDeletions: người dùng đã đồng ý xóa trên mọi máy các mục máy này không còn.
 * restoreDeletions: người dùng chọn lấy lại các mục đó từ máy chủ thay vì xóa.
 */
export async function runSync(
  deps: SyncDeps,
  options: { mode?: 'normal' | 'replace-local'; confirmDeletions?: boolean; restoreDeletions?: boolean } = {},
): Promise<SyncResult> {
  const outcome = await withSyncLock(async (): Promise<SyncResult> => {
    const config = await readSyncConfig(deps.store)
    if (!config) return { kind: 'not-configured' }
    const mode = options.mode ?? config.pendingMode ?? 'normal'
    let synced: SyncedMap = { ...config.synced }
    let { since, afterC, afterId } = config
    if (mode === 'replace-local' || options.restoreDeletions) {
      since = 0
      afterC = ''
      afterId = ''
    }
    // Ghi thiết lập: đọc lại trước (người dùng có thể vừa đổi máy chủ hay mã) — chỉ ghi khi vẫn là kết nối này.
    const save = async (patch: Partial<SyncConfig>): Promise<boolean> => {
      const current = await readSyncConfig(deps.store)
      if (!current || current.url !== config.url || current.token !== config.token) return false
      const next: SyncConfig = { ...current, ...patch }
      if (patch.pendingMode === undefined && 'pendingMode' in patch) delete next.pendingMode
      await writeSyncConfig(deps.store, next)
      return true
    }

    // 1. Kéo về.
    const pulled: SyncItem[] = []
    let serverRev = config.serverRev
    let firstPage = true
    for (;;) {
      const page = (await (
        await call(config, `/v1/pull?since=${since}&afterC=${encodeURIComponent(afterC)}&afterId=${encodeURIComponent(afterId)}&limit=${PULL_LIMIT}`)
      ).json()) as { rev: number; items: Array<SyncItem & { rev: number }>; more: boolean }
      // Máy chủ bị tạo lại (rev nhỏ hơn mốc của máy này): đọc lại từ đầu và quên "máy chủ đang có gì" để đẩy lại đủ.
      if (firstPage && page.rev < since) {
        firstPage = false
        since = 0
        afterC = ''
        afterId = ''
        synced = {}
        continue
      }
      firstPage = false
      serverRev = page.rev
      for (const it of page.items) pulled.push({ c: it.c, id: it.id, u: it.u, d: it.d, b: it.b })
      const last = page.items[page.items.length - 1]
      if (last) {
        since = last.rev
        afterC = last.c
        afterId = last.id
      }
      if (!page.more) break
    }
    if (options.restoreDeletions) synced = {}
    const keepLocalOrder = mode !== 'replace-local' && localOrderChanged(await deps.readLatest(), synced)
    let data = (await applyItems(deps, pulled, mode === 'replace-local', keepLocalOrder)) ?? (await deps.readLatest())
    for (const it of pulled) {
      if (it.d) delete synced[keyOf(it.c, it.id)]
      else synced[keyOf(it.c, it.id)] = bodyHash(it.b)
    }
    // Đã đọc hết tới rev hiện tại: mốc gọn (since = rev, không đọc dở trang nào).
    since = serverRev
    afterC = ''
    afterId = ''
    // Hoạt động đã bị cắt khỏi nhật ký trên máy này: bỏ khỏi bản đồ (không bao giờ xóa trên máy chủ, cũng không cần nhớ).
    const localActivity = new Set(data.activity.map((e) => keyOf('activity', e.id)))
    for (const key of Object.keys(synced)) if (key.startsWith('activity/') && !localActivity.has(key)) delete synced[key]
    // Đã kéo xong và áp dụng: lựa chọn "dùng dữ liệu máy chủ" đã thực hiện.
    if (!(await save({ since, afterC, afterId, synced, serverRev, pendingMode: undefined }))) return { kind: 'not-configured' }

    // 2. Cần đẩy gì. Ngưỡng hỏi trước khi xóa tính trên các mục xóa được (không gồm hoạt động và bản ghi đặc biệt).
    const now = deps.now()
    const plan = planPush(data, synced, now)
    const deletable = Object.keys(synced).filter((k) => !k.startsWith('activity/') && !k.startsWith('_')).length
    if (plan.deletions.length > 0 && !options.confirmDeletions && needsDeletionConfirm(plan.deletions.length, deletable)) {
      return { kind: 'confirm-deletions', count: plan.deletions.length }
    }
    const tooLarge: string[] = []
    const queue = [...plan.items, ...plan.deletions].filter((it) => {
      // Đo đúng thứ được gửi: JSON của bản ghi (nội dung đã là JSON nên bị thoát thêm dấu ngoặc kép, xuống dòng…).
      if (utf8Length(JSON.stringify(it)) <= MAX_ITEM_BYTES) return true
      tooLarge.push(keyOf(it.c, it.id))
      return false
    })

    // 3. Đẩy theo lô. Nếu không ai khác ghi xen giữa, mốc kéo tiến luôn tới rev sau cùng (không kéo lại chính dữ liệu vừa đẩy).
    let expectedRev: number | null = serverRev
    let pushed = 0
    while (queue.length > 0) {
      const batch: SyncItem[] = []
      let bytes = 0
      while (queue.length > 0 && batch.length < PUSH_BATCH_ITEMS) {
        const size = utf8Length(JSON.stringify(queue[0])) + 1
        if (batch.length > 0 && bytes + size > PUSH_BATCH_BYTES) break
        batch.push(queue.shift()!)
        bytes += size
      }
      const res = (await (
        await call(config, '/v1/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: batch }) })
      ).json()) as { rev: number; applied: number; newer: Array<SyncItem & { rev: number }> }
      expectedRev = expectedRev !== null && res.rev === expectedRev + 1 ? res.rev : null
      serverRev = res.rev
      const rejected = new Set(res.newer.map((n) => keyOf(n.c, n.id)))
      for (const it of batch) {
        const key = keyOf(it.c, it.id)
        if (rejected.has(key)) continue
        if (it.d) delete synced[key]
        else synced[key] = bodyHash(it.b)
        pushed += 1
      }
      // Máy chủ có bản mới hơn (máy khác vừa sửa): áp dụng bản đó.
      if (res.newer.length > 0) {
        const newer = res.newer.map((n) => ({ c: n.c, id: n.id, u: n.u, d: n.d, b: n.b }))
        data = (await applyItems(deps, newer, false)) ?? data
        for (const n of newer) {
          if (n.d) delete synced[keyOf(n.c, n.id)]
          else synced[keyOf(n.c, n.id)] = bodyHash(n.b)
        }
      }
    }
    if (expectedRev !== null) since = expectedRev

    // 4. Ảnh: đẩy ảnh máy chủ chưa có, tải ảnh máy này chưa có.
    let imagesUp = 0
    let imagesDown = 0
    const ids = referencedAssetIds(data.notes.filter((n) => !n.isSample))
    for (let i = 0; i < ids.length; i += 50) {
      const group = ids.slice(i, i + 50)
      const have = new Set(((await (await call(config, `/v1/assets?ids=${group.join(',')}`)).json()) as { have: string[] }).have)
      const local = await deps.store.readAssets(group)
      for (let j = 0; j < group.length; j++) {
        const asset = local[j]
        if (asset && !have.has(group[j])) {
          await call(config, `/v1/assets/${group[j]}`, { method: 'PUT', headers: { 'content-type': asset.type }, body: asset.blob })
          imagesUp += 1
        } else if (!asset && have.has(group[j])) {
          const res = await call(config, `/v1/assets/${group[j]}`)
          const blob = await res.blob()
          const type = res.headers.get('content-type') ?? blob.type
          const written = await deps.putAssets([{ id: group[j], type, size: blob.size, width: 0, height: 0, createdAt: now, blob: new Blob([blob], { type }) }])
          if (!written.ok) throw new SyncError('apply', 'Chưa lưu được ảnh tải về từ máy chủ.')
          imagesDown += 1
        }
      }
    }

    if (!(await save({ since, afterC: '', afterId: '', synced, serverRev, lastSyncAt: now }))) return { kind: 'not-configured' }
    return { kind: 'ok', pulled: pulled.length, pushed, imagesUp, imagesDown, tooLarge, at: now, revision: data.meta.revision }
  })
  return outcome === 'busy' ? { kind: 'busy' } : outcome
}
