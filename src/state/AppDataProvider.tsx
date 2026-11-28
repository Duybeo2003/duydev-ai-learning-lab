import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { newId, nowIso, todayLocal } from '../domain/factories'
import { createInitialData, emptyData } from '../domain/seed'
import type { AppData } from '../domain/types'
import {
  bootstrap,
  browserLocks,
  commit,
  readLatest,
  resetUnreadable,
  type BootstrapNotice,
  type CommitEnv,
  type CommitResult,
  type Guard,
} from '../storage/commit'
import { createIdbStore } from '../storage/idbStore'
import { getLocalStorage } from '../storage/localStore'
import { reducer, type Action } from './reducer'

export const makeInitialData = () => createInitialData(nowIso(), todayLocal(), newId)

/** Kênh báo "dữ liệu vừa đổi" giữa các tab cùng trình duyệt. */
export const CHANGE_CHANNEL = 'duydev-ai-lab:changes'

interface AppDataContextValue {
  ready: boolean
  data: AppData
  /** false = chế độ chỉ đọc (thiếu Web Locks/IndexedDB, dữ liệu hỏng…). */
  writable: boolean
  notices: BootstrapNotice[]
  unreadableRaw: string | null
  env: CommitEnv
  /** Tăng mỗi khi tab khác thay đổi dữ liệu — trình soạn dùng để hiện thông báo, không tự nạp lại. */
  externalVersion: number
  /**
   * Ghi qua commit() (khóa Web Locks, đọc bản mới nhất, kiểm tra xung đột, ghi một giao dịch, đọc lại xác nhận).
   * Giao diện chỉ cập nhật khi ok = true.
   */
  run(action: Action | ((latest: AppData) => AppData), guard?: Guard): Promise<CommitResult>
  dismissNotice(notice: BootstrapNotice): void
  startOver(): Promise<CommitResult>
}

const AppDataContext = createContext<AppDataContextValue | null>(null)

function openChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANGE_CHANNEL) : null
}

function defaultEnv(): CommitEnv {
  const channel = openChannel()
  return {
    store: typeof indexedDB === 'undefined' ? null : createIdbStore(indexedDB),
    locks: browserLocks(),
    legacy: getLocalStorage(),
    now: nowIso,
    notify: (revision) => channel?.postMessage({ type: 'changed', revision }),
  }
}

interface State {
  ready: boolean
  data: AppData
  writable: boolean
  notices: BootstrapNotice[]
  unreadableRaw: string | null
  revisionAtLoad: number | null
}

export function AppDataProvider({ children, env: envOverride }: { children: ReactNode; env?: CommitEnv }) {
  const env = useMemo<CommitEnv>(() => envOverride ?? defaultEnv(), [envOverride])
  const [state, setState] = useState<State>(() => ({
    ready: false,
    data: emptyData(nowIso()),
    writable: false,
    notices: [],
    unreadableRaw: null,
    revisionAtLoad: null,
  }))
  const [externalVersion, setExternalVersion] = useState(0)
  const writableRef = useRef(false)
  const rebootingRef = useRef(false)
  /** Revision đang hiển thị — để bỏ qua thông báo/bản đọc cũ hơn. */
  const shownRevisionRef = useRef(0)
  shownRevisionRef.current = state.data.meta.revision
  /** Mỗi lần khởi động có số thứ tự; kết quả của lần cũ hơn không được đè lần mới hơn. */
  const bootSeqRef = useRef(0)

  /** Chỉ áp bản mới HƠN bản đang hiển thị (bản đọc chậm hoặc thông báo của chính tab này không kéo màn hình về bản cũ). */
  const applyNewer = useCallback((data: AppData): boolean => {
    if (data.meta.revision <= shownRevisionRef.current) return false
    shownRevisionRef.current = data.meta.revision
    setState((s) => (data.meta.revision > s.data.meta.revision ? { ...s, data } : s))
    return true
  }, [])

  const runBootstrap = useCallback(async (): Promise<boolean> => {
    const seq = ++bootSeqRef.current
    const result = await bootstrap(env, makeInitialData)
    if (seq !== bootSeqRef.current) return false
    writableRef.current = result.writable
    shownRevisionRef.current = result.data.meta.revision
    setState({ ready: true, ...result })
    return true
  }, [env])

  useEffect(() => {
    void runBootstrap()
    return () => {
      // Hủy kết quả của lần khởi động đang chạy (StrictMode gọi effect hai lần).
      bootSeqRef.current++
    }
  }, [runBootstrap])

  // Tab khác ghi dữ liệu → đọc lại bản mới nhất (không ghi gì).
  useEffect(() => {
    const channel = openChannel()
    if (!channel) return
    let disposed = false
    channel.onmessage = async (event: MessageEvent<{ revision?: number }>) => {
      const announced = event.data?.revision
      if (writableRef.current) {
        // Thông báo của chính tab này (hoặc bản đã hiển thị): bỏ qua.
        if (typeof announced === 'number' && announced <= shownRevisionRef.current) return
        const latest = await readLatest(env)
        if (disposed) return
        if (latest.kind === 'ok') {
          if (applyNewer(latest.data)) setExternalVersion((v) => v + 1)
          return
        }
        // Lỗi đọc tạm thời: giữ nguyên dữ liệu đang hiển thị (lần ghi sau sẽ báo lỗi cụ thể nếu còn).
        if (latest.kind === 'unavailable') return
      }
      // Tab này đang chỉ đọc (vd. dữ liệu hỏng vừa được tab khác thay thế) hoặc bản mới không đọc được:
      // khởi động lại trong khóa để cập nhật cả trạng thái ghi và thông báo.
      if (rebootingRef.current) return
      rebootingRef.current = true
      try {
        if ((await runBootstrap()) && !disposed) setExternalVersion((v) => v + 1)
      } finally {
        rebootingRef.current = false
      }
    }
    return () => {
      disposed = true
      channel.close()
    }
  }, [env, applyNewer, runBootstrap])

  const run = useCallback(
    async (action: Action | ((latest: AppData) => AppData), guard?: Guard): Promise<CommitResult> => {
      // Chế độ chỉ đọc: không ghi, kể cả khi lệnh tới từ phím tắt (Ctrl+S) hay thao tác lọt qua nút bị khóa.
      if (!writableRef.current) {
        return { ok: false, failure: { kind: 'readonly', message: 'Ứng dụng đang ở chế độ chỉ đọc nên không ghi được. Nội dung của bạn vẫn còn.' } }
      }
      const mutate = typeof action === 'function' ? action : (latest: AppData) => reducer(latest, action)
      const result = await commit(env, mutate, guard)
      if (result.ok) {
        applyNewer(result.data)
      } else if (result.failure.kind === 'revision_changed') {
        applyNewer(result.failure.latest)
      } else {
        // Ghi thất bại: đồng bộ lại danh sách với bản đang lưu (bản đang soạn vẫn nằm trong trình soạn).
        const latest = await readLatest(env)
        if (latest.kind === 'ok') applyNewer(latest.data)
      }
      return result
    },
    [env, applyNewer],
  )

  const dismissNotice = useCallback((notice: BootstrapNotice) => {
    setState((s) => ({ ...s, notices: s.notices.filter((n) => n !== notice) }))
  }, [])

  const startOver = useCallback(async (): Promise<CommitResult> => {
    if (state.unreadableRaw === null) return { ok: false, failure: { kind: 'invalid', message: 'Không có dữ liệu hỏng để thay thế.' } }
    const result = await resetUnreadable(env, state.revisionAtLoad, makeInitialData)
    if (result.ok) {
      writableRef.current = true
      bootSeqRef.current++
      shownRevisionRef.current = result.data.meta.revision
      setState({ ready: true, data: result.data, writable: true, notices: [], unreadableRaw: null, revisionAtLoad: result.data.meta.revision })
    }
    return result
  }, [env, state.unreadableRaw, state.revisionAtLoad])

  const value = useMemo<AppDataContextValue>(
    () => ({ ...state, env, externalVersion, run, dismissNotice, startOver }),
    [state, env, externalVersion, run, dismissNotice, startOver],
  )
  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext)
  if (!ctx) throw new Error('useAppData phải nằm trong AppDataProvider')
  return ctx
}
