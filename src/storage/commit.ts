import { DomainError } from '../domain/errors'
import { contentHash, stableStringify } from '../domain/hash'
import { emptyData } from '../domain/seed'
import type { AppData, CollectionName, ID, ISODateTime } from '../domain/types'
import {
  RECORD_COLLECTIONS,
  RevisionMismatchError,
  assembleSnapshot,
  metaRecordOf,
  type ChangeSet,
  type RecordCollection,
  type RecordStore,
  type StoredAsset,
} from './idbStore'
import { DATA_KEY, readRaw, readStoredState } from './localStore'
import { CURRENT_SCHEMA_VERSION } from './migrations'
import { AppDataSchema, formatIssues } from './schema'

/**
 * Đường ghi DUY NHẤT của ứng dụng (docs/redesign-plan.md, "Chuyển lưu trữ chính sang IndexedDB").
 * Trong khóa Web Locks exclusive:
 *   đọc meta → dùng bộ nhớ đệm nếu đúng revision, không thì đọc lại toàn bộ và kiểm tra schema
 *   → kiểm tra xung đột → reducer → kiểm tra schema bản mới → ghi phần thay đổi + revision+1 trong MỘT giao dịch
 *   (chỉ khi revision trong DB vẫn như đã đọc) → đọc lại xác nhận → báo các tab khác → nhả khóa.
 * Thiếu Web Locks hoặc IndexedDB thì KHÔNG ghi (không có chế độ ghi không bảo vệ).
 */
export const WRITE_LOCK_NAME = 'duydev-ai-lab:write'
export const LOCK_TIMEOUT_MS = 10_000

/** Phần tối thiểu của Web Locks API mà ứng dụng dùng (test thay bằng bản giả). */
export interface LockRequester {
  request<T>(name: string, options: { mode: 'exclusive'; signal?: AbortSignal }, callback: () => Promise<T>): Promise<T>
}

export interface CommitEnv {
  /** Kho IndexedDB; null = trình duyệt chặn IndexedDB. */
  store: RecordStore | null
  locks: LockRequester | null
  /** localStorage — chỉ ĐỌC dữ liệu thời trước (v1/v2) để chuyển sang kho mới; không ghi. */
  legacy: Storage | null
  now: () => ISODateTime
  lockTimeoutMs?: number
  /** Báo các tab khác sau khi ghi thành công (BroadcastChannel). */
  notify?: (revision: number) => void
}

export function browserLocks(): LockRequester | null {
  if (typeof navigator === 'undefined') return null
  const locks = (navigator as Navigator & { locks?: LockManager }).locks
  if (!locks || typeof locks.request !== 'function') return null
  return {
    request: <T,>(name: string, options: { mode: 'exclusive'; signal?: AbortSignal }, callback: () => Promise<T>) =>
      locks.request(name, options, () => callback()) as Promise<T>,
  }
}

export type Guard =
  | { type: 'none' }
  /** base = stableStringify(đối tượng lúc bắt đầu sửa); null = tạo mới, đối tượng chưa được tồn tại. */
  | { type: 'entity'; collection: CollectionName; id: ID; base: string | null }
  | { type: 'revision'; expected: number }

export const NO_GUARD: Guard = { type: 'none' }

export type StoreStateKind = 'empty' | 'corrupt' | 'newer' | 'unavailable'

export type CommitFailure =
  | { kind: 'readonly'; message: string }
  | { kind: 'lock_timeout' }
  | { kind: 'lock_error'; message: string }
  | { kind: 'stale'; message: string }
  | { kind: 'storage_state'; state: StoreStateKind; message: string }
  | { kind: 'conflict'; collection: CollectionName; id: ID; current: unknown; currentSnapshot: string }
  | { kind: 'deleted'; collection: CollectionName; id: ID }
  | { kind: 'exists'; collection: CollectionName; id: ID }
  | { kind: 'revision_changed'; expected: number; latest: AppData }
  | { kind: 'invalid'; message: string }
  | { kind: 'write_failed'; reason: 'quota' | 'unavailable' | 'error'; message: string }
  | { kind: 'verify_failed'; message: string }
  | { kind: 'unexpected'; message: string }

export type CommitResult = { ok: true; data: AppData } | { ok: false; failure: CommitFailure }

export const READONLY_NO_LOCKS =
  'Trình duyệt này không có Web Locks API (cần mở bằng localhost hoặc HTTPS trên trình duyệt hiện đại). Ứng dụng chỉ cho đọc và xuất dữ liệu để tránh ghi đè giữa các tab.'
export const READONLY_NO_STORE =
  'Trình duyệt đang chặn IndexedDB (ví dụ do cài đặt quyền riêng tư hoặc chế độ ẩn danh nghiêm ngặt). Ứng dụng chỉ đọc; dữ liệu sẽ không được lưu.'

/** Thông báo tiếng Việt cho người dùng. */
export function describeFailure(failure: CommitFailure): string {
  switch (failure.kind) {
    case 'readonly':
      return failure.message
    case 'lock_timeout':
      return 'Không lấy được quyền ghi vì tab khác đang ghi quá lâu. Nội dung của bạn vẫn còn — hãy thử lưu lại.'
    case 'lock_error':
      return `Không lấy được quyền ghi dữ liệu: ${failure.message}`
    case 'stale':
      return failure.message
    case 'storage_state':
      return failure.message
    case 'conflict':
      return 'Mục này vừa được thay đổi ở tab khác.'
    case 'deleted':
      return 'Mục này đã bị xóa ở tab khác.'
    case 'exists':
      return 'ID đã tồn tại — hãy thử lại.'
    case 'revision_changed':
      return 'Dữ liệu vừa thay đổi ở tab khác trong lúc bạn xem trước.'
    case 'invalid':
      return failure.message
    case 'write_failed':
      return failure.message
    case 'verify_failed':
      return failure.message
    case 'unexpected':
      return `Lỗi không mong đợi khi ghi, dữ liệu chưa bị thay đổi: ${failure.message}`
  }
}

const STALE_MESSAGE = 'Dữ liệu vừa được ghi ở nơi khác nên lần lưu này dừng lại để không ghi đè. Nội dung của bạn vẫn còn — hãy thử lưu lại.'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Lỗi khi ghi IndexedDB → loại lỗi cho người dùng (hết dung lượng được nói rõ). */
function writeFailure(error: unknown): CommitFailure {
  const name = (error as { name?: string } | null)?.name
  if (name === 'QuotaExceededError') {
    return {
      kind: 'write_failed',
      reason: 'quota',
      message: 'Bộ nhớ trình duyệt đã đầy nên chưa lưu được. Nội dung của bạn vẫn còn. Hãy xuất sao lưu, xóa bớt dữ liệu hoặc ảnh rồi thử lại.',
    }
  }
  return { kind: 'write_failed', reason: 'error', message: `Không ghi được vào IndexedDB: ${errorMessage(error)}. Nội dung của bạn vẫn còn — hãy thử lưu lại.` }
}

type Locked<T> = { ok: true; value: T } | { ok: false; failure: CommitFailure }

async function withWriteLock<T>(env: CommitEnv, fn: (store: RecordStore) => Promise<T>): Promise<Locked<T>> {
  const { store, locks } = env
  if (!store) return { ok: false, failure: { kind: 'readonly', message: READONLY_NO_STORE } }
  if (!locks) return { ok: false, failure: { kind: 'readonly', message: READONLY_NO_LOCKS } }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.lockTimeoutMs ?? LOCK_TIMEOUT_MS)
  try {
    // Lỗi bên trong callback (sau khi đã có khóa) được bắt riêng, không bị nhầm thành lỗi lấy khóa.
    const outcome = await locks.request(WRITE_LOCK_NAME, { mode: 'exclusive', signal: controller.signal }, async () => {
      clearTimeout(timer)
      try {
        return { done: true as const, value: await fn(store) }
      } catch (error) {
        return { done: false as const, error }
      }
    })
    if (!outcome.done) return { ok: false, failure: { kind: 'unexpected', message: errorMessage(outcome.error) } }
    return { ok: true, value: outcome.value }
  } catch (error) {
    clearTimeout(timer)
    if (error instanceof DOMException && error.name === 'AbortError') return { ok: false, failure: { kind: 'lock_timeout' } }
    return { ok: false, failure: { kind: 'lock_error', message: errorMessage(error) } }
  }
}

export type LoadedState =
  | { kind: 'ok'; data: AppData }
  | { kind: 'empty' }
  | { kind: 'corrupt'; raw: string; errors: string[] }
  | { kind: 'newer'; raw: string; version: number }
  | { kind: 'unavailable'; message: string }

/** Đọc bản mới nhất trong kho (dùng bộ nhớ đệm nếu đúng revision). Không ghi gì. */
async function loadFromStore(store: RecordStore): Promise<LoadedState> {
  let meta
  try {
    meta = await store.readMeta()
  } catch (error) {
    return { kind: 'unavailable', message: errorMessage(error) }
  }
  if (!meta) return { kind: 'empty' }
  if (store.cache && store.cache.revision === meta.revision && store.cache.epoch === meta.epoch && meta.schemaVersion === CURRENT_SCHEMA_VERSION) {
    return { kind: 'ok', data: store.cache.data }
  }
  let snapshot
  try {
    snapshot = await store.readAll()
  } catch (error) {
    return { kind: 'unavailable', message: errorMessage(error) }
  }
  const assembled = assembleSnapshot(snapshot)
  const raw = JSON.stringify(assembled)
  if (typeof meta.schemaVersion === 'number' && meta.schemaVersion > CURRENT_SCHEMA_VERSION) {
    return { kind: 'newer', raw, version: meta.schemaVersion }
  }
  const parsed = AppDataSchema.safeParse(assembled)
  if (!parsed.success) return { kind: 'corrupt', raw, errors: formatIssues(parsed.error) }
  // Giữ đúng đối tượng đã đọc (không dùng bản zod sao chép) để so khác biệt theo tham chiếu.
  const data = assembled as AppData
  store.cache = { revision: data.meta.revision, epoch: meta.epoch, data }
  return { kind: 'ok', data }
}

function stateFailure(state: Exclude<LoadedState, { kind: 'ok' }>): CommitFailure {
  switch (state.kind) {
    case 'empty':
      return { kind: 'storage_state', state: 'empty', message: 'Dữ liệu chưa được khởi tạo hoặc vừa bị xóa ở tab khác. Hãy tải lại trang.' }
    case 'corrupt':
      return { kind: 'storage_state', state: 'corrupt', message: 'Dữ liệu đang lưu không đọc được nên không ghi đè. Xem thông báo ở đầu trang để tải bản gốc.' }
    case 'newer':
      return { kind: 'storage_state', state: 'newer', message: `Dữ liệu được tạo bởi phiên bản mới hơn (v${state.version}); ứng dụng không ghi đè.` }
    case 'unavailable':
      return { kind: 'storage_state', state: 'unavailable', message: `Không đọc được IndexedDB: ${state.message}` }
  }
}

function findEntity(data: AppData, collection: CollectionName, id: ID): unknown {
  return (data[collection] as Array<{ id: ID }>).find((item) => item.id === id)
}

function checkGuard(latest: AppData, guard: Guard): CommitFailure | null {
  if (guard.type === 'entity') {
    const entity = findEntity(latest, guard.collection, guard.id)
    if (guard.base === null) return entity ? { kind: 'exists', collection: guard.collection, id: guard.id } : null
    if (!entity) return { kind: 'deleted', collection: guard.collection, id: guard.id }
    const snapshot = stableStringify(entity)
    if (snapshot !== guard.base) {
      return { kind: 'conflict', collection: guard.collection, id: guard.id, current: entity, currentSnapshot: snapshot }
    }
  }
  if (guard.type === 'revision' && latest.meta.revision !== guard.expected) {
    return { kind: 'revision_changed', expected: guard.expected, latest }
  }
  return null
}

/** Phần thay đổi giữa hai bản: bản ghi mới/đổi (so tham chiếu, rồi so nội dung) và bản ghi bị bỏ. */
export function diffData(before: AppData | null, after: AppData): Pick<ChangeSet, 'puts' | 'deletes'> {
  const puts: ChangeSet['puts'] = []
  const deletes: ChangeSet['deletes'] = []
  for (const collection of RECORD_COLLECTIONS) {
    const next = after[collection] as Array<{ id: ID }>
    const prev = before ? (before[collection] as Array<{ id: ID }>) : []
    const prevById = new Map(prev.map((item) => [item.id, item]))
    for (const item of next) {
      const old = prevById.get(item.id)
      if (old !== item && (old === undefined || stableStringify(old) !== stableStringify(item))) puts.push({ collection, value: item })
      prevById.delete(item.id)
    }
    for (const id of prevById.keys()) deletes.push({ collection, id })
  }
  return { puts, deletes }
}

function validate(next: AppData): CommitFailure | null {
  const valid = AppDataSchema.safeParse(next)
  return valid.success ? null : { kind: 'invalid', message: `Dữ liệu sau thay đổi không hợp lệ: ${formatIssues(valid.error, 3).join('; ')}` }
}

/**
 * Ghi một bản dữ liệu mới (đã kiểm tra) vào kho, đọc lại để xác nhận, cập nhật bộ nhớ đệm.
 * before = null: ghi toàn bộ (xóa sạch các store dữ liệu trước).
 */
async function writeVerified(store: RecordStore, before: AppData | null, expectedRevision: number | null, next: AppData): Promise<CommitResult> {
  const invalid = validate(next)
  if (invalid) return { ok: false, failure: invalid }
  const { puts, deletes } = diffData(before, next)
  const change = { expectedRevision, meta: metaRecordOf(next), puts, deletes, clear: before === null }
  try {
    await store.write(change)
  } catch (error) {
    store.cache = null
    if (error instanceof RevisionMismatchError) return { ok: false, failure: { kind: 'stale', message: STALE_MESSAGE } }
    return { ok: false, failure: writeFailure(error) }
  }
  // Đọc lại để xác nhận: meta và mọi bản ghi vừa ghi/xóa.
  try {
    const readMeta = await store.readMeta()
    const keys: Array<{ collection: RecordCollection; id: ID }> = [
      ...puts.map((p) => ({ collection: p.collection, id: p.value.id })),
      ...deletes,
    ]
    const readBack = await store.readRecords(keys)
    const putsOk = puts.every((p, i) => readBack[i] !== undefined && stableStringify(readBack[i]) === stableStringify(p.value))
    const deletesOk = deletes.every((_, i) => readBack[puts.length + i] === undefined)
    if (!readMeta || readMeta.revision !== next.meta.revision || !putsOk || !deletesOk) {
      store.cache = null
      return { ok: false, failure: { kind: 'verify_failed', message: 'Không xác nhận được dữ liệu vừa ghi. Nội dung của bạn vẫn còn — hãy thử lưu lại.' } }
    }
  } catch (error) {
    store.cache = null
    return { ok: false, failure: { kind: 'verify_failed', message: `Không đọc lại được dữ liệu vừa ghi: ${errorMessage(error)}` } }
  }
  store.cache = { revision: next.meta.revision, epoch: change.meta.epoch, data: next }
  return { ok: true, data: next }
}

function withMeta(data: AppData, revision: number, now: ISODateTime): AppData {
  return { ...data, meta: { ...data.meta, revision, savedAt: now } }
}

/** Ghi một thay đổi. mutate chạy trên bản MỚI NHẤT trong kho (không phải bản trong bộ nhớ của React). */
export async function commit(
  env: CommitEnv,
  mutate: (latest: AppData) => AppData,
  guard: Guard = NO_GUARD,
): Promise<CommitResult> {
  const locked = await withWriteLock(env, async (store): Promise<CommitResult> => {
    const state = await loadFromStore(store)
    if (state.kind !== 'ok') return { ok: false, failure: stateFailure(state) }
    const latest = state.data
    const guardFailure = checkGuard(latest, guard)
    if (guardFailure) return { ok: false, failure: guardFailure }
    let next: AppData
    try {
      next = mutate(latest)
    } catch (error) {
      if (error instanceof DomainError) return { ok: false, failure: { kind: 'invalid', message: error.message } }
      throw error
    }
    return writeVerified(store, latest, latest.meta.revision, withMeta(next, latest.meta.revision + 1, env.now()))
  })
  const result = locked.ok ? locked.value : { ok: false as const, failure: locked.failure }
  if (result.ok) env.notify?.(result.data.meta.revision)
  return result
}

export type AssetWriteResult = { ok: true } | { ok: false; failure: CommitFailure }

/**
 * Ghi ảnh (M4) dưới CÙNG khóa ghi với commit(): một giao dịch strict rồi đọc lại để xác nhận.
 * Ảnh không làm đổi revision dữ liệu; ghi chú chỉ nhắc tới ảnh (asset:<id>) SAU khi hàm này trả về ok.
 */
export async function commitAssets(env: CommitEnv, assets: StoredAsset[]): Promise<AssetWriteResult> {
  const locked = await withWriteLock(env, async (store): Promise<AssetWriteResult> => {
    try {
      await store.putAssets(assets)
    } catch (error) {
      return { ok: false, failure: writeFailure(error) }
    }
    try {
      const back = await store.readAssets(assets.map((a) => a.id))
      if (back.every((r, i) => r !== undefined && r.size === assets[i].size)) return { ok: true }
      return { ok: false, failure: { kind: 'verify_failed', message: 'Đọc lại ảnh vừa lưu không khớp nên ảnh chưa được chèn. Hãy thử lại.' } }
    } catch (error) {
      return { ok: false, failure: { kind: 'verify_failed', message: `Không đọc lại được ảnh vừa lưu: ${errorMessage(error)}` } }
    }
  })
  return locked.ok ? locked.value : { ok: false, failure: locked.failure }
}

/**
 * Xóa ảnh khỏi kho dưới khóa ghi. pick nhận dữ liệu MỚI NHẤT và mọi id ảnh đang có, trả về id cần xóa
 * (ví dụ: tất cả khi "Xóa toàn bộ dữ liệu", hoặc ảnh không còn ghi chú nào nhắc tới khi dọn kho).
 */
export async function commitDeleteAssets(
  env: CommitEnv,
  pick: (latest: AppData, assetIds: ID[]) => ID[],
): Promise<{ ok: true; deleted: number } | { ok: false; failure: CommitFailure }> {
  const locked = await withWriteLock(env, async (store): Promise<{ ok: true; deleted: number } | { ok: false; failure: CommitFailure }> => {
    const state = await loadFromStore(store)
    if (state.kind !== 'ok') return { ok: false, failure: stateFailure(state) }
    const ids = pick(state.data, await store.listAssetIds())
    try {
      await store.deleteAssets(ids)
    } catch (error) {
      return { ok: false, failure: writeFailure(error) }
    }
    return { ok: true, deleted: ids.length }
  })
  return locked.ok ? locked.value : { ok: false, failure: locked.failure }
}

/** Đọc bản mới nhất mà không ghi (khi tab khác vừa thay đổi dữ liệu). */
export async function readLatest(env: CommitEnv): Promise<LoadedState> {
  if (!env.store) return { kind: 'unavailable', message: READONLY_NO_STORE }
  return loadFromStore(env.store)
}

export type BootstrapNotice =
  | { kind: 'seeded' }
  | { kind: 'migrated'; fromVersion: number; backupKey: string }
  | { kind: 'migration_backup_failed'; fromVersion: number; message: string }
  | { kind: 'corrupt'; backupKey: string | null; errors: string[] }
  | { kind: 'newer'; version: number; backupKey: string | null }
  | { kind: 'readonly'; message: string }
  | { kind: 'write_failed'; message: string }

export interface BootstrapResult {
  data: AppData
  writable: boolean
  notices: BootstrapNotice[]
  /** Bản gốc không đọc được (để tải về / so khớp khi bắt đầu lại). */
  unreadableRaw: string | null
  /** Revision trong kho lúc khởi động (null = kho trống). "Bắt đầu lại" chỉ ghi nếu chưa đổi. */
  revisionAtLoad: number | null
}

/**
 * Dữ liệu localStorage thời trước — CHỈ hiển thị khi chắc chắn chưa từng chuyển sang IndexedDB
 * (trình duyệt không có IndexedDB, hoặc kho còn trống). Nếu kho đã dùng mà tạm không đọc được thì không hiện bản cũ,
 * để không ai xuất nhầm bản cũ làm "bản sao lưu".
 */
function legacyData(env: CommitEnv, makeInitial: () => AppData): AppData {
  if (!env.legacy) return makeInitial()
  const state = readStoredState(env.legacy, env.now())
  return state.kind === 'ok' || state.kind === 'needs_migration' ? state.data : state.kind === 'empty' ? makeInitial() : emptyData(env.now())
}

/**
 * Khởi động: đọc kho; kho trống thì chuyển dữ liệu localStorage cũ sang (GIỮ NGUYÊN bản gốc ở localStorage)
 * hoặc khởi tạo dữ liệu đầu; dữ liệu hỏng hay của phiên bản mới hơn thì giữ nguyên và chỉ đọc.
 */
export async function bootstrap(env: CommitEnv, makeInitial: () => AppData): Promise<BootstrapResult> {
  const now = env.now()
  const readonly = (message: string, data: AppData = emptyData(now)): BootstrapResult => ({
    data,
    writable: false,
    notices: [{ kind: 'readonly', message }],
    unreadableRaw: null,
    revisionAtLoad: null,
  })
  if (!env.store) return readonly(READONLY_NO_STORE, legacyData(env, makeInitial))
  if (!env.locks) {
    const state = await loadFromStore(env.store)
    if (state.kind === 'ok') return { data: state.data, writable: false, notices: [{ kind: 'readonly', message: READONLY_NO_LOCKS }], unreadableRaw: null, revisionAtLoad: state.data.meta.revision }
    return readonly(READONLY_NO_LOCKS, state.kind === 'empty' ? legacyData(env, makeInitial) : emptyData(now))
  }

  const locked = await withWriteLock(env, async (store): Promise<BootstrapResult> => {
    const state = await loadFromStore(store)
    switch (state.kind) {
      case 'ok':
        return { data: state.data, writable: true, notices: [], unreadableRaw: null, revisionAtLoad: state.data.meta.revision }
      case 'unavailable':
        return readonly(`Không đọc được IndexedDB (${state.message}). Dữ liệu tạm không hiển thị và không có gì bị ghi; hãy đóng các tab cũ của ứng dụng rồi tải lại trang.`)
      case 'corrupt':
      case 'newer': {
        const key = `${state.kind}:${contentHash(state.raw)}`
        let saved = true
        try {
          if ((await store.readBackup(key)) !== state.raw) await store.saveBackup(key, state.raw)
        } catch {
          saved = false
        }
        const notice: BootstrapNotice =
          state.kind === 'corrupt'
            ? { kind: 'corrupt', backupKey: saved ? `IndexedDB/backups/${key}` : null, errors: state.errors }
            : { kind: 'newer', version: state.version, backupKey: saved ? `IndexedDB/backups/${key}` : null }
        const meta = await store.readMeta().catch(() => null)
        // Không ghi đè; chỉ đọc cho tới khi người dùng chủ động bắt đầu lại.
        return { data: emptyData(now), writable: false, notices: [notice], unreadableRaw: state.raw, revisionAtLoad: meta?.revision ?? null }
      }
      case 'empty':
        break
    }

    // Kho trống: chuyển dữ liệu localStorage cũ (nếu có), không thì khởi tạo.
    const legacy = env.legacy ? readStoredState(env.legacy, now) : ({ kind: 'empty' } as const)
    if (legacy.kind === 'corrupt' || legacy.kind === 'newer') {
      const raw = env.legacy ? readRaw(env.legacy, DATA_KEY) : null
      const notice: BootstrapNotice =
        legacy.kind === 'corrupt'
          ? { kind: 'corrupt', backupKey: DATA_KEY, errors: legacy.errors }
          : { kind: 'newer', version: legacy.version, backupKey: DATA_KEY }
      return {
        data: emptyData(now),
        writable: false,
        notices: [notice],
        unreadableRaw: raw && raw.ok ? raw.value : null,
        revisionAtLoad: null,
      }
    }
    if (legacy.kind === 'ok' || legacy.kind === 'needs_migration') {
      const fromVersion = legacy.kind === 'needs_migration' ? legacy.fromVersion : CURRENT_SCHEMA_VERSION
      const migrated: AppData = withMeta(
        {
          ...legacy.data,
          activity: [
            {
              id: `migrated-${Date.parse(now)}`,
              at: now,
              kind: 'data_migrated' as const,
              title: `Chuyển dữ liệu v${fromVersion} từ localStorage sang IndexedDB`,
              detail: `Bản gốc vẫn giữ trong localStorage (khóa ${DATA_KEY})`,
            },
            ...legacy.data.activity,
          ].slice(0, 300),
        },
        Math.max(1, legacy.data.meta.revision + 1),
        now,
      )
      const written = await writeVerified(store, null, null, migrated)
      return written.ok
        ? { data: written.data, writable: true, notices: [{ kind: 'migrated', fromVersion, backupKey: DATA_KEY }], unreadableRaw: null, revisionAtLoad: written.data.meta.revision }
        : { data: migrated, writable: false, notices: [{ kind: 'write_failed', message: describeFailure(written.failure) }], unreadableRaw: null, revisionAtLoad: null }
    }
    if (legacy.kind === 'unavailable') {
      // localStorage bị chặn nhưng IndexedDB dùng được: vẫn khởi tạo (không có dữ liệu cũ nào để mất).
    }
    const initial = withMeta(makeInitial(), 1, now)
    const written = await writeVerified(store, null, null, initial)
    return written.ok
      ? { data: written.data, writable: true, notices: [{ kind: 'seeded' }], unreadableRaw: null, revisionAtLoad: written.data.meta.revision }
      : { data: initial, writable: false, notices: [{ kind: 'write_failed', message: describeFailure(written.failure) }], unreadableRaw: null, revisionAtLoad: null }
  })
  if (locked.ok) return locked.value
  return { ...readonly(describeFailure(locked.failure)) }
}

/**
 * Người dùng xác nhận "bắt đầu lại" khi dữ liệu hỏng: chỉ ghi nếu kho vẫn ở đúng revision lúc báo lỗi
 * (tab khác chưa ghi gì). Bản hỏng đã được chép sang store `backups` (hoặc vẫn nằm trong localStorage).
 */
export async function resetUnreadable(env: CommitEnv, expectedRevision: number | null, makeInitial: () => AppData): Promise<CommitResult> {
  const locked = await withWriteLock(env, async (store): Promise<CommitResult> => {
    let meta
    try {
      meta = await store.readMeta()
    } catch (error) {
      return { ok: false, failure: { kind: 'lock_error', message: `không đọc được IndexedDB: ${errorMessage(error)}` } }
    }
    const actual = meta?.revision ?? null
    if (actual !== expectedRevision) {
      return { ok: false, failure: { kind: 'invalid', message: 'Tab khác đã ghi dữ liệu mới kể từ lúc báo lỗi, nên không thay thế. Hãy tải lại trang.' } }
    }
    const nextRevision = Number.isInteger(expectedRevision) && (expectedRevision as number) >= 0 ? (expectedRevision as number) + 1 : 1
    return writeVerified(store, null, expectedRevision, withMeta(makeInitial(), nextRevision, env.now()))
  })
  const result = locked.ok ? locked.value : { ok: false as const, failure: locked.failure }
  if (result.ok) env.notify?.(result.data.meta.revision)
  return result
}
