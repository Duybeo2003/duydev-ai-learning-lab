import type { AppData, ISODateTime } from '../domain/types'
import { CURRENT_SCHEMA_VERSION, parseAppData } from './migrations'

export const DATA_KEY = 'duydev-ai-lab:data'
export const BACKUP_PREFIX = 'duydev-ai-lab:backup:'

/** Bản dữ liệu chính đang ở trạng thái nào trong storage. */
export type StoredState =
  | { kind: 'empty' }
  | { kind: 'ok'; data: AppData; raw: string }
  | { kind: 'needs_migration'; data: AppData; fromVersion: number; raw: string }
  | { kind: 'corrupt'; raw: string; errors: string[] }
  | { kind: 'newer'; raw: string; version: number }
  | { kind: 'unavailable'; message: string }

export type WriteResult = { ok: true } | { ok: false; reason: 'quota' | 'unavailable' | 'error'; message: string }

/** localStorage có thể ném lỗi ngay khi truy cập (trình duyệt chặn cookie/storage). */
export function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function getSessionStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

function isQuotaError(error: unknown): boolean {
  if (!(error instanceof DOMException)) return false
  return (
    error.name === 'QuotaExceededError' ||
    error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    error.code === 22 ||
    error.code === 1014
  )
}

export function writeRaw(storage: Storage, key: string, value: string): WriteResult {
  try {
    storage.setItem(key, value)
    return { ok: true }
  } catch (error) {
    if (isQuotaError(error)) {
      return {
        ok: false,
        reason: 'quota',
        message: 'Bộ nhớ trình duyệt đã đầy. Hãy xuất bản sao lưu rồi xóa bớt dữ liệu.',
      }
    }
    return {
      ok: false,
      reason: 'error',
      message: `Trình duyệt không cho ghi dữ liệu (${error instanceof Error ? error.message : String(error)}).`,
    }
  }
}

export function readRaw(storage: Storage, key: string): { ok: true; value: string | null } | { ok: false; message: string } {
  try {
    return { ok: true, value: storage.getItem(key) }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

/** Đọc và kiểm tra dữ liệu chính; KHÔNG ghi gì. */
export function readStoredState(storage: Storage, now: ISODateTime): StoredState {
  const read = readRaw(storage, DATA_KEY)
  if (!read.ok) return { kind: 'unavailable', message: read.message }
  const raw = read.value
  if (raw === null) return { kind: 'empty' }
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch (error) {
    return { kind: 'corrupt', raw, errors: [`JSON hỏng: ${error instanceof Error ? error.message : String(error)}`] }
  }
  const parsed = parseAppData(json, now)
  if (parsed.ok) {
    return parsed.fromVersion === CURRENT_SCHEMA_VERSION
      ? { kind: 'ok', data: parsed.data, raw }
      : { kind: 'needs_migration', data: parsed.data, fromVersion: parsed.fromVersion, raw }
  }
  if (parsed.kind === 'newer') return { kind: 'newer', raw, version: parsed.version }
  return { kind: 'corrupt', raw, errors: parsed.errors }
}

/** Khóa dự phòng: duydev-ai-lab:backup:<loại>:<thời điểm>. */
export function backupKey(kind: string, now: ISODateTime): string {
  return `${BACKUP_PREFIX}${kind}:${now}`
}

export function listBackupKeys(storage: Storage): string[] {
  const keys: string[] = []
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (key && key.startsWith(BACKUP_PREFIX)) keys.push(key)
    }
  } catch {
    return []
  }
  return keys.sort().reverse()
}

export function storageUsageBytes(storage: Storage): number {
  let total = 0
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (key && key.startsWith('duydev-ai-lab:')) total += (key.length + (storage.getItem(key)?.length ?? 0)) * 2
    }
  } catch {
    return 0
  }
  return total
}
