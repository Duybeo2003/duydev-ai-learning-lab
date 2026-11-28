import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { nowIso } from '../../domain/factories'
import type { ISODateTime } from '../../domain/types'
import { commitAssets, readLatest } from '../../storage/commit'
import { SyncError, readSyncConfig, runSync, type SyncConfig, type SyncDeps } from '../../storage/syncClient'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

/** Giãn cách sau lần lưu cuối trước khi tự đồng bộ; và chu kỳ kiểm tra máy khác khi trang đang mở. */
export const SYNC_DELAY_MS = 4000
export const SYNC_INTERVAL_MS = 5 * 60 * 1000

export interface SyncUiState {
  loaded: boolean
  config: Pick<SyncConfig, 'url' | 'auto' | 'lastSyncAt' | 'serverRev'> | null
  status: 'idle' | 'syncing' | 'ok' | 'error' | 'confirm'
  message: string | null
  pendingDeletions: number
  /** Revision dữ liệu ngay sau lần đồng bộ gần nhất: lần đồng bộ tự áp dụng thay đổi thì không kích hoạt đồng bộ lại. */
  syncedRevision: number | null
  lastSummary: string | null
  /** Revision dữ liệu lúc lần tự đồng bộ gần nhất bị lỗi: không thử lại liên tục, chỉ khi dữ liệu đổi hoặc theo chu kỳ. */
  failedRevision: number | null
}

let state: SyncUiState = { loaded: false, config: null, status: 'idle', message: null, pendingDeletions: 0, syncedRevision: null, lastSummary: null, failedRevision: null }
const listeners = new Set<() => void>()

export function setSyncState(patch: Partial<SyncUiState>) {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

export function useSyncState(): SyncUiState {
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

export function configView(config: SyncConfig | null): SyncUiState['config'] {
  return config ? { url: config.url, auto: config.auto, lastSyncAt: config.lastSyncAt, serverRev: config.serverRev } : null
}

function summary(pulled: number, pushed: number, up: number, down: number): string {
  const parts = [`nhận ${pulled} mục`, `gửi ${pushed} mục`]
  if (up || down) parts.push(`ảnh: gửi ${up}, nhận ${down}`)
  return parts.join(', ')
}

/** Một lần đồng bộ, cập nhật trạng thái hiển thị. Trả về thông báo lỗi (nếu có) để giao diện báo. */
export async function syncNow(
  deps: SyncDeps,
  options: { mode?: 'normal' | 'replace-local'; confirmDeletions?: boolean; restoreDeletions?: boolean } = {},
): Promise<{ ok: boolean; message: string }> {
  if (state.status === 'syncing') return { ok: false, message: 'Đang đồng bộ.' }
  setSyncState({ status: 'syncing', message: null })
  try {
    const result = await runSync(deps, options)
    const config = configView(await readSyncConfig(deps.store))
    switch (result.kind) {
      case 'ok': {
        const text = summary(result.pulled, result.pushed, result.imagesUp, result.imagesDown)
        const large = result.tooLarge.length > 0 ? ` ${result.tooLarge.length} mục quá lớn để đồng bộ trên gói miễn phí (lớn hơn 1,4 MB) nên chưa gửi.` : ''
        setSyncState({ status: 'ok', config, message: large || null, pendingDeletions: 0, syncedRevision: result.revision, lastSummary: text })
        return { ok: true, message: `Đã đồng bộ: ${text}.${large}` }
      }
      case 'confirm-deletions':
        setSyncState({ status: 'confirm', config, pendingDeletions: result.count, message: null })
        return { ok: false, message: `Máy này thiếu ${result.count} mục so với lần đồng bộ trước. Hãy chọn xóa trên mọi máy hay lấy lại.` }
      case 'busy':
        setSyncState({ status: 'idle', config })
        return { ok: false, message: 'Tab khác đang đồng bộ.' }
      case 'not-configured':
        setSyncState({ status: 'idle', config: null })
        return { ok: false, message: 'Máy này chưa kết nối máy chủ đồng bộ.' }
    }
  } catch (error) {
    const message = error instanceof SyncError ? error.message : `Lỗi khi đồng bộ: ${error instanceof Error ? error.message : String(error)}`
    setSyncState({ status: 'error', message })
    return { ok: false, message }
  }
}

/** Phụ thuộc của một lần đồng bộ, dựng từ AppDataProvider (ghi qua run → commit()). */
export function useSyncDeps(): SyncDeps | null {
  const { env, run } = useAppData()
  return useMemo(() => {
    const store = env.store
    if (!store) return null
    return {
      store,
      readLatest: async () => {
        const loaded = await readLatest(env)
        if (loaded.kind !== 'ok') throw new SyncError('apply', 'Dữ liệu trên máy này chưa đọc được nên chưa đồng bộ.')
        return loaded.data
      },
      apply: (action) => run(action),
      applySync: (items, replace, keepLocalOrder) => actions.applySync(items, replace, keepLocalOrder),
      putAssets: (assets) => commitAssets(env, assets),
      now: (): ISODateTime => nowIso(),
    }
  }, [env, run])
}

/**
 * Gắn một lần trong khung ứng dụng. Chỉ làm việc khi người dùng đã kết nối máy này và bật "Tự đồng bộ":
 * đồng bộ khi mở app, sau mỗi lần lưu (giãn cách), khi có mạng trở lại, và định kỳ khi trang đang mở.
 */
export function SyncRunner() {
  const { data, ready, writable } = useAppData()
  const deps = useSyncDeps()
  const s = useSyncState()
  const depsRef = useRef(deps)
  useEffect(() => {
    depsRef.current = deps
  })

  useEffect(() => {
    if (!ready || !deps) return
    let cancelled = false
    readSyncConfig(deps.store)
      .then((config) => {
        if (!cancelled) setSyncState({ loaded: true, config: configView(config) })
      })
      .catch(() => {
        if (!cancelled) setSyncState({ loaded: true })
      })
    return () => {
      cancelled = true
    }
  }, [ready, deps])

  const active = ready && writable && s.loaded && Boolean(s.config?.auto) && s.status !== 'confirm' && s.status !== 'syncing'
  useEffect(() => {
    if (!active || !depsRef.current) return
    if (s.syncedRevision === data.meta.revision) return
    // Lỗi lần trước (mạng, sai mã, máy chủ): chỉ thử lại khi dữ liệu đổi tiếp, hoặc theo chu kỳ bên dưới.
    if (s.status === 'error' && s.failedRevision === data.meta.revision) return
    const revision = data.meta.revision
    const timer = window.setTimeout(() => {
      if (!depsRef.current) return
      void syncNow(depsRef.current).then(() => {
        if (state.status === 'error') setSyncState({ failedRevision: revision })
      })
    }, SYNC_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [active, data.meta.revision, s.syncedRevision, s.status, s.failedRevision])

  useEffect(() => {
    if (!active) return
    const tick = () => {
      if (document.visibilityState === 'visible' && depsRef.current) void syncNow(depsRef.current)
    }
    const timer = window.setInterval(tick, SYNC_INTERVAL_MS)
    window.addEventListener('online', tick)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', tick)
    }
  }, [active])
  return null
}
