import type { AppData, AppMeta, CollectionName, ID, ISODateTime } from '../domain/types'
import { COLLECTIONS } from '../domain/types'

/**
 * Kho chính trên IndexedDB (docs/redesign-plan.md, "Chuyển lưu trữ chính sang IndexedDB").
 *
 * - Mỗi loại dữ liệu (topics, notes, …, activity) là một object store, khóa `id`.
 * - Store `meta`, khóa APP_KEY: schemaVersion, revision, savedAt, mốc sao lưu và THỨ TỰ id của từng loại
 *   (để đọc lại đúng mảng như lúc ghi — ví dụ thứ tự lộ trình).
 * - Mọi lần ghi nằm trong MỘT transaction (durability 'strict') và chỉ thành công nếu revision trong DB
 *   vẫn bằng revision đã đọc (so-rồi-ghi). IndexedDB nhất quán giữa các tab nên không cần cơ chế chờ
 *   như thời dùng localStorage.
 * - Store `assets` (ảnh, mốc M4) và `backups` (bản gốc của dữ liệu hỏng / dữ liệu cũ) dùng khóa riêng.
 */
export const DB_NAME = 'duydev-ai-lab'
/** v1: chỉ có store meta (mốc revision thời localStorage). v2: kho chính. */
export const DB_VERSION = 2
export const APP_KEY = 'app'
export type RecordCollection = CollectionName | 'activity'
export const RECORD_COLLECTIONS: RecordCollection[] = [...COLLECTIONS, 'activity']
const META = 'meta'
const ASSETS = 'assets'
const BACKUPS = 'backups'

/** Một ảnh trong kho: Blob đã nén (WebP/PNG/JPEG…), nhúng trong ghi chú bằng `![mô tả](asset:<id>)`. */
export interface StoredAsset {
  id: ID
  type: string
  size: number
  width: number
  height: number
  createdAt: ISODateTime
  blob: Blob
}

export interface MetaRecord extends AppMeta {
  schemaVersion: number
  order: Record<RecordCollection, ID[]>
  /** Đổi mỗi lần kho được ghi lại từ đầu; bộ nhớ đệm chỉ dùng khi cùng epoch và cùng revision. */
  epoch?: string
}

/** Bản đọc thô (chưa kiểm tra schema). */
export interface RawSnapshot {
  meta: MetaRecord | null
  records: Record<RecordCollection, unknown[]>
}

export interface ChangeSet {
  /** Revision đang có trong DB; khác đi thì hủy giao dịch (RevisionMismatchError). */
  expectedRevision: number | null
  meta: MetaRecord
  puts: Array<{ collection: RecordCollection; value: { id: ID } }>
  deletes: Array<{ collection: RecordCollection; id: ID }>
  /** true: xóa sạch mọi store dữ liệu trước khi ghi (khởi tạo, thay thế, bắt đầu lại). */
  clear?: boolean
}

export class RevisionMismatchError extends Error {
  readonly actual: number | null
  constructor(actual: number | null) {
    super('Dữ liệu vừa được tab khác ghi.')
    this.actual = actual
    this.name = 'RevisionMismatchError'
  }
}

export interface RecordStore {
  readMeta(): Promise<MetaRecord | null>
  readAll(): Promise<RawSnapshot>
  /** Đọc lại một số bản ghi (để xác nhận sau khi ghi). */
  readRecords(keys: Array<{ collection: RecordCollection; id: ID }>): Promise<Array<unknown | undefined>>
  write(change: ChangeSet): Promise<void>
  /** Ảnh trong ghi chú (M4): ghi nhiều ảnh trong một giao dịch strict; chỉ gọi khi đang giữ khóa ghi. */
  putAssets(assets: StoredAsset[]): Promise<void>
  readAssets(ids: ID[]): Promise<Array<StoredAsset | undefined>>
  listAssetIds(): Promise<ID[]>
  deleteAssets(ids: ID[]): Promise<void>
  /** Thiết lập riêng của thiết bị không phải dữ liệu học (vd. file tự sao lưu): store meta, khóa `device:<tên>`. */
  putDevice(key: string, value: unknown): Promise<void>
  readDevice(key: string): Promise<unknown>
  saveBackup(key: string, raw: string): Promise<void>
  readBackup(key: string): Promise<string | undefined>
  /** Bộ nhớ đệm của tab: dữ liệu đã kiểm tra tại một revision (và epoch) của kho. */
  cache: { revision: number; epoch: string | undefined; data: AppData } | null
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Lỗi IndexedDB'))
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Giao dịch IndexedDB lỗi'))
    tx.onabort = () => reject(tx.error ?? new DOMException('Giao dịch IndexedDB bị hủy', 'AbortError'))
  })
}

function newEpoch(): string {
  const c = globalThis.crypto
  return c && typeof c.randomUUID === 'function' ? c.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function openDatabase(factory: IDBFactory, onClosed?: () => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let settled = false
    const request = factory.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META)
      // Mốc revision cũ (thời localStorage) không còn dùng; dữ liệu thật vẫn nằm trong localStorage để chuyển đổi.
      else request.transaction?.objectStore(META).delete('revision')
      for (const name of RECORD_COLLECTIONS) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(BACKUPS)) db.createObjectStore(BACKUPS)
    }
    request.onsuccess = () => {
      const db = request.result
      if (settled) {
        // Đã báo lỗi "bị chặn" trước đó: không dùng kết nối mở muộn này, đóng lại để không giữ DB.
        db.close()
        return
      }
      settled = true
      // Tab khác (bản mới hơn) cần nâng cấp: đóng kết nối để không chặn, và báo để lần sau mở lại kết nối mới.
      db.onversionchange = () => {
        db.close()
        onClosed?.()
      }
      db.onclose = () => onClosed?.()
      resolve(db)
    }
    request.onerror = () => {
      settled = true
      reject(request.error ?? new Error('Không mở được IndexedDB'))
    }
    request.onblocked = () => {
      settled = true
      reject(new Error('IndexedDB đang bị một tab khác (phiên bản cũ) giữ. Hãy đóng các tab cũ rồi tải lại.'))
    }
  })
}

export function createIdbStore(factory: IDBFactory): RecordStore {
  let dbPromise: Promise<IDBDatabase> | null = null
  const db = () => {
    dbPromise ??= openDatabase(factory, () => {
      // Kết nối đã đóng (nâng cấp phiên bản, trình duyệt đóng DB): lần sau mở lại, không dùng kết nối chết.
      dbPromise = null
      store.cache = null
    }).catch((error) => {
      dbPromise = null
      throw error
    })
    return dbPromise
  }

  const store: RecordStore = {
    cache: null,

    async readMeta() {
      const database = await db()
      const value = await promisify(database.transaction(META, 'readonly').objectStore(META).get(APP_KEY))
      return (value as MetaRecord | undefined) ?? null
    },

    async readAll() {
      const database = await db()
      const tx = database.transaction([META, ...RECORD_COLLECTIONS], 'readonly')
      const metaPromise = promisify(tx.objectStore(META).get(APP_KEY))
      const lists = RECORD_COLLECTIONS.map((name) => promisify(tx.objectStore(name).getAll()))
      const [meta, ...all] = await Promise.all([metaPromise, ...lists])
      const records = {} as Record<RecordCollection, unknown[]>
      RECORD_COLLECTIONS.forEach((name, index) => {
        records[name] = all[index] as unknown[]
      })
      return { meta: (meta as MetaRecord | undefined) ?? null, records }
    },

    async readRecords(keys) {
      if (keys.length === 0) return []
      const database = await db()
      const names = [...new Set(keys.map((k) => k.collection))]
      const tx = database.transaction(names, 'readonly')
      return Promise.all(keys.map((k) => promisify(tx.objectStore(k.collection).get(k.id))))
    },

    async write(change) {
      const database = await db()
      const tx = database.transaction([META, ...RECORD_COLLECTIONS], 'readwrite', { durability: 'strict' })
      const finished = done(tx)
      // Tránh "unhandled rejection" khi ta chủ động abort; lỗi được ném lại bên dưới.
      finished.catch(() => undefined)
      let mismatch: RevisionMismatchError | null = null
      try {
        const current = (await promisify(tx.objectStore(META).get(APP_KEY))) as MetaRecord | undefined
        const actual = current?.revision ?? null
        if (actual !== change.expectedRevision) {
          mismatch = new RevisionMismatchError(actual)
          tx.abort()
        } else {
          if (change.clear) for (const name of RECORD_COLLECTIONS) tx.objectStore(name).clear()
          for (const { collection, id } of change.deletes) tx.objectStore(collection).delete(id)
          for (const { collection, value } of change.puts) tx.objectStore(collection).put(value)
          const epoch = change.clear || !current?.epoch ? newEpoch() : current.epoch
          change.meta = { ...change.meta, epoch }
          tx.objectStore(META).put(change.meta, APP_KEY)
        }
      } catch (error) {
        // put() có thể ném đồng bộ (DataCloneError, QuotaExceededError giả lập…): hủy giao dịch, không ghi gì.
        try {
          tx.abort()
        } catch {
          /* giao dịch đã kết thúc */
        }
        await finished.catch(() => undefined)
        throw error
      }
      try {
        await finished
      } catch (error) {
        if (mismatch) throw mismatch
        throw error
      }
      if (mismatch) throw mismatch
    },

    async putAssets(assets) {
      if (assets.length === 0) return
      const database = await db()
      const tx = database.transaction(ASSETS, 'readwrite', { durability: 'strict' })
      const finished = done(tx)
      finished.catch(() => undefined)
      try {
        for (const asset of assets) tx.objectStore(ASSETS).put(asset)
      } catch (error) {
        try {
          tx.abort()
        } catch {
          /* giao dịch đã kết thúc */
        }
        await finished.catch(() => undefined)
        throw error
      }
      await finished
    },

    async readAssets(ids) {
      if (ids.length === 0) return []
      const database = await db()
      const tx = database.transaction(ASSETS, 'readonly')
      return Promise.all(ids.map((id) => promisify(tx.objectStore(ASSETS).get(id)) as Promise<StoredAsset | undefined>))
    },

    async listAssetIds() {
      const database = await db()
      return (await promisify(database.transaction(ASSETS, 'readonly').objectStore(ASSETS).getAllKeys())) as ID[]
    },

    async deleteAssets(ids) {
      if (ids.length === 0) return
      const database = await db()
      const tx = database.transaction(ASSETS, 'readwrite', { durability: 'strict' })
      for (const id of ids) tx.objectStore(ASSETS).delete(id)
      await done(tx)
    },

    async putDevice(key, value) {
      const database = await db()
      const tx = database.transaction(META, 'readwrite')
      tx.objectStore(META).put(value, `device:${key}`)
      await done(tx)
    },

    async readDevice(key) {
      const database = await db()
      return promisify(database.transaction(META, 'readonly').objectStore(META).get(`device:${key}`))
    },

    async saveBackup(key, raw) {
      const database = await db()
      const tx = database.transaction(BACKUPS, 'readwrite')
      tx.objectStore(BACKUPS).put(raw, key)
      await done(tx)
    },

    async readBackup(key) {
      const database = await db()
      return (await promisify(database.transaction(BACKUPS, 'readonly').objectStore(BACKUPS).get(key))) as string | undefined
    },
  }
  return store
}

/** Dựng bản ghi meta (kèm thứ tự id) từ dữ liệu. */
export function metaRecordOf(data: AppData): MetaRecord {
  const order = {} as Record<RecordCollection, ID[]>
  for (const name of RECORD_COLLECTIONS) order[name] = (data[name] as Array<{ id: ID }>).map((item) => item.id)
  return { ...data.meta, schemaVersion: data.schemaVersion, order }
}

/** Ghép bản đọc thô thành AppData theo thứ tự đã lưu. Bản ghi không có trong `order` được nối cuối (theo id). */
export function assembleSnapshot(snapshot: RawSnapshot): unknown {
  const { meta, records } = snapshot
  if (!meta) return null
  const out: Record<string, unknown> = {
    schemaVersion: meta.schemaVersion,
    meta: {
      revision: meta.revision,
      savedAt: meta.savedAt,
      lastBackupAt: meta.lastBackupAt ?? null,
      lastBackupRevision: meta.lastBackupRevision ?? null,
      ...(meta.reviewsByDay !== undefined ? { reviewsByDay: meta.reviewsByDay } : {}),
    },
  }
  for (const name of RECORD_COLLECTIONS) {
    const items = (records[name] ?? []) as Array<{ id: ID }>
    const byId = new Map(items.map((item) => [item.id, item]))
    const ordered: unknown[] = []
    for (const id of meta.order?.[name] ?? []) {
      const item = byId.get(id)
      if (item) {
        ordered.push(item)
        byId.delete(id)
      }
    }
    // Bản ghi có trong store nhưng không có trong thứ tự (không nên xảy ra): giữ lại, không làm mất.
    ordered.push(...[...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)))
    out[name] = ordered
  }
  return out
}
