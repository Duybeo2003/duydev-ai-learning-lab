import type { AppData, ISODateTime } from '../domain/types'
import { buildBackupJson } from './assetsIo'
import type { RecordStore } from './idbStore'

/**
 * Tự sao lưu vào một file người dùng chọn (File System Access API, Chrome/Edge máy tính).
 * - Handle của file được giữ trong IndexedDB (store meta, khóa `device:autoBackup`) — đây là thiết lập của THIẾT BỊ,
 *   không phải dữ liệu học, nên không đi qua commit() và không làm đổi revision.
 * - Sau mỗi lần ghi dữ liệu thành công, ứng dụng ghi đè file đó (có giãn cách). Mất quyền thì báo, không im lặng bỏ qua.
 * - Chỉ ghi khi revision mới hơn lần đã ghi (nhiều tab không ghi trùng).
 * - Mọi thao tác trên bản ghi `device:autoBackup` (chọn file, tắt, ghi file) chạy dưới khóa riêng AUTO_BACKUP_LOCK, không
 *   dùng khóa ghi dữ liệu `duydev-ai-lab:write` (ghi file có thể mất vài giây, không được chặn việc lưu ghi chú). Đây là
 *   ngoại lệ đã ghi trong CLAUDE.md: thiết lập thiết bị, không phải dữ liệu học, không đổi revision.
 */
interface PermissionHandle {
  name: string
  queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
  createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>
}

export interface AutoBackupRecord {
  /** Mỗi lần chọn file có id mới: lần ghi đang chạy dở không ghi đè lựa chọn mới hay việc tắt. */
  id: string
  handle: PermissionHandle
  name: string
  lastAt: ISODateTime | null
  revision: number | null
}

const KEY = 'autoBackup'
export const AUTO_BACKUP_LOCK = 'duydev-ai-lab:auto-backup'

type Picker = (options: unknown) => Promise<PermissionHandle>

/** Tuần tự hóa mọi thao tác tự sao lưu giữa các tab. */
export async function withAutoBackupLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined
  return locks ? (locks.request(AUTO_BACKUP_LOCK, () => fn()) as Promise<T>) : fn()
}

export function autoBackupSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker === 'function'
}

function isRecord(value: unknown): value is AutoBackupRecord {
  const v = value as AutoBackupRecord | null
  return Boolean(v && typeof v === 'object' && v.handle && typeof v.name === 'string' && typeof v.id === 'string')
}

export async function readAutoBackup(store: RecordStore | null): Promise<AutoBackupRecord | null> {
  if (!store) return null
  const value = await store.readDevice(KEY)
  return isRecord(value) ? value : null
}

/** Mở hộp chọn file của hệ điều hành (cần thao tác của người dùng) và lưu lựa chọn. null = người dùng hủy. */
export async function chooseAutoBackupFile(store: RecordStore): Promise<AutoBackupRecord | null> {
  const picker = (window as unknown as { showSaveFilePicker: Picker }).showSaveFilePicker
  let handle: PermissionHandle
  try {
    handle = await picker({
      suggestedName: 'duydev-ai-lab-tu-dong-sao-luu.json',
      types: [{ description: 'Bản sao lưu AI Learning Lab (JSON)', accept: { 'application/json': ['.json'] } }],
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
  // Hộp chọn file phải mở ngay trong thao tác bấm (không chờ khóa trước); lưu lựa chọn thì dưới khóa.
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}`
  const record: AutoBackupRecord = { id, handle, name: handle.name, lastAt: null, revision: null }
  await withAutoBackupLock(() => store.putDevice(KEY, record))
  return record
}

export async function stopAutoBackup(store: RecordStore): Promise<void> {
  await withAutoBackupLock(() => store.putDevice(KEY, null))
}

export async function hasPermission(record: AutoBackupRecord): Promise<boolean> {
  if (!record.handle.queryPermission) return true
  return (await record.handle.queryPermission({ mode: 'readwrite' })) === 'granted'
}

/** Xin lại quyền ghi (sau khi khởi động lại trình duyệt). Phải gọi trong thao tác của người dùng. */
export async function requestAutoBackupPermission(record: AutoBackupRecord): Promise<boolean> {
  if (!record.handle.requestPermission) return true
  return (await record.handle.requestPermission({ mode: 'readwrite' })) === 'granted'
}

export type AutoBackupResult =
  | { kind: 'written'; record: AutoBackupRecord; images: number }
  | { kind: 'skipped' }
  | { kind: 'needs_permission' }
  | { kind: 'error'; message: string }

/** Ghi bản sao lưu (kèm ảnh) vào file đã chọn nếu dữ liệu mới hơn lần ghi trước. Gọi bên trong withAutoBackupLock. */
export async function writeAutoBackup(store: RecordStore, data: AppData, now: ISODateTime, force = false): Promise<AutoBackupResult> {
  const record = await readAutoBackup(store)
  if (!record) return { kind: 'skipped' }
  if (!force && record.revision !== null && record.revision >= data.meta.revision) return { kind: 'skipped' }
  try {
    if (!(await hasPermission(record))) return { kind: 'needs_permission' }
    const { json, images } = await buildBackupJson(data, store, now)
    const writable = await record.handle.createWritable()
    await writable.write(json)
    await writable.close()
    const next: AutoBackupRecord = { ...record, lastAt: now, revision: data.meta.revision }
    // Phòng hờ: lựa chọn đã đổi hoặc đã tắt trong lúc ghi → không ghi đè bản ghi mới.
    const current = await readAutoBackup(store)
    if (!current || current.id !== record.id) return { kind: 'skipped' }
    await store.putDevice(KEY, next)
    return { kind: 'written', record: next, images }
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) return { kind: 'needs_permission' }
    return { kind: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}
