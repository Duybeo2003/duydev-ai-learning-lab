import { useEffect, useSyncExternalStore } from 'react'
import { nowIso } from '../../domain/factories'
import type { AppData, ISODateTime } from '../../domain/types'
import { autoBackupSupported, readAutoBackup, withAutoBackupLock, writeAutoBackup, type AutoBackupRecord } from '../../storage/autoBackup'
import type { RecordStore } from '../../storage/idbStore'
import { useAppData } from '../../state/AppDataProvider'

/** Giãn cách sau lần ghi dữ liệu cuối trước khi ghi file tự sao lưu. */
export const AUTO_BACKUP_DELAY_MS = 3000

export interface AutoBackupUiState {
  supported: boolean
  loaded: boolean
  /** Tên file đang tự sao lưu; null = chưa bật. */
  name: string | null
  lastAt: ISODateTime | null
  revision: number | null
  status: 'idle' | 'writing' | 'ok' | 'needs_permission' | 'error'
  message: string | null
  /** Revision vừa ghi lỗi: không tự thử lại cho tới khi dữ liệu đổi (tránh ghi lặp liên tục khi ổ đĩa lỗi). */
  failedRevision: number | null
}

let state: AutoBackupUiState = { supported: autoBackupSupported(), loaded: false, name: null, lastAt: null, revision: null, status: 'idle', message: null, failedRevision: null }
const listeners = new Set<() => void>()

export function setAutoBackupState(patch: Partial<AutoBackupUiState>) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

export function fromRecord(record: AutoBackupRecord | null): Partial<AutoBackupUiState> {
  return { loaded: true, name: record?.name ?? null, lastAt: record?.lastAt ?? null, revision: record?.revision ?? null }
}

export function useAutoBackupState(): AutoBackupUiState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    () => state,
    () => state,
  )
}

/** Ghi file tự sao lưu ngay (force: kể cả khi dữ liệu chưa đổi, dùng cho nút "Sao lưu ngay"). */
export async function runAutoBackup(store: RecordStore, data: AppData, force = false): Promise<void> {
  setAutoBackupState({ status: 'writing', message: null })
  const result = await withAutoBackupLock(() => writeAutoBackup(store, data, nowIso(), force))
  switch (result.kind) {
    case 'written':
      setAutoBackupState({ ...fromRecord(result.record), status: 'ok', message: null, failedRevision: null })
      break
    case 'skipped':
      // Tab khác vừa ghi bản này: đọc lại mốc đã ghi.
      setAutoBackupState({ ...fromRecord(await readAutoBackup(store)), status: 'ok' })
      break
    case 'needs_permission':
      setAutoBackupState({ status: 'needs_permission', message: 'Trình duyệt cần bạn cho phép lại việc ghi file tự sao lưu (thường sau khi mở lại trình duyệt).' })
      break
    case 'error':
      setAutoBackupState({
        status: 'error',
        message: `Chưa ghi được file tự sao lưu: ${result.message}. Ứng dụng sẽ thử lại ở lần lưu sau, hoặc bấm "Sao lưu ngay".`,
        failedRevision: data.meta.revision,
      })
      break
  }
}

/** Gắn một lần trong khung ứng dụng: nạp thiết lập, rồi sau mỗi lần dữ liệu đổi (giãn cách) ghi file tự sao lưu. */
export function AutoBackupRunner() {
  const { data, env, ready } = useAppData()
  const s = useAutoBackupState()
  useEffect(() => {
    if (!ready || !env.store || !state.supported) return
    let cancelled = false
    readAutoBackup(env.store)
      .then((record) => {
        if (!cancelled) setAutoBackupState(fromRecord(record))
      })
      .catch(() => {
        if (!cancelled) setAutoBackupState({ loaded: true })
      })
    return () => {
      cancelled = true
    }
  }, [ready, env])
  useEffect(() => {
    const store = env.store
    if (!ready || !store || !s.loaded || !s.name || s.status === 'needs_permission' || s.status === 'writing') return
    if (s.revision !== null && s.revision >= data.meta.revision) return
    if (s.status === 'error' && s.failedRevision === data.meta.revision) return
    const timer = window.setTimeout(() => void runAutoBackup(store, data), AUTO_BACKUP_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [ready, env, data, s.loaded, s.name, s.status, s.revision, s.failedRevision])
  return null
}
