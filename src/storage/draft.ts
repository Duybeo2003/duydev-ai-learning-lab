import type { ISODateTime } from '../domain/types'
import { readRaw, writeRaw, type WriteResult } from './localStore'

/**
 * Bản nháp đang soạn, lưu tạm trong sessionStorage của TAB (mất khi phiên tab kết thúc).
 * Chỉ xóa sau khi lưu dữ liệu chính thành công hoặc khi người dùng xác nhận bỏ bản nháp.
 */
export const DRAFT_PREFIX = 'duydev-ai-lab:draft:'

export interface StoredDraft<T> {
  savedAt: ISODateTime
  /** Bản chụp đối tượng lúc bắt đầu sửa — để kiểm tra xung đột sau khi khôi phục. */
  base: string | null
  value: T
}

export function draftKey(scope: string): string {
  return `${DRAFT_PREFIX}${scope}`
}

export function saveDraft<T>(storage: Storage | null, key: string, draft: StoredDraft<T>): WriteResult {
  if (!storage) return { ok: false, reason: 'unavailable', message: 'Trình duyệt chặn sessionStorage — bản nháp tạm không được lưu.' }
  const result = writeRaw(storage, key, JSON.stringify(draft))
  if (!result.ok && result.reason === 'quota') {
    return { ok: false, reason: 'quota', message: 'Không lưu được bản nháp tạm: bộ nhớ phiên đã đầy.' }
  }
  return result
}

export function loadDraft<T>(storage: Storage | null, key: string): StoredDraft<T> | null {
  if (!storage) return null
  const read = readRaw(storage, key)
  if (!read.ok || read.value === null) return null
  try {
    const parsed = JSON.parse(read.value) as StoredDraft<T>
    return parsed && typeof parsed === 'object' && 'value' in parsed ? parsed : null
  } catch {
    return null
  }
}

export function clearDraft(storage: Storage | null, key: string): void {
  if (!storage) return
  try {
    storage.removeItem(key)
  } catch {
    /* bỏ qua: bản nháp tạm không quan trọng bằng dữ liệu chính */
  }
}
