import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useDialogs } from '../../components/ui/Dialog'
import { Checkbox, Field, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { formatDateTime } from '../../domain/format'
import { SyncError, checkServer, newSyncConfig, updateSyncConfig } from '../../storage/syncClient'
import { useAppData } from '../../state/AppDataProvider'
import { configView, setSyncState, syncNow, useSyncDeps, useSyncState } from './syncState'

/** Địa chỉ máy chủ đồng bộ mặc định (đặt khi build: VITE_SYNC_URL). CSP chỉ cho kết nối tới đúng địa chỉ này. */
const DEFAULT_URL = (import.meta.env.VITE_SYNC_URL as string | undefined) ?? ''

/**
 * Đồng bộ giữa các máy (M6): máy chủ riêng của người dùng (Cloudflare Worker + D1), xác thực bằng mã đồng bộ cá nhân.
 * Chỉ khi người dùng kết nối máy này thì ứng dụng mới gửi dữ liệu tới máy chủ đó.
 */
export function SyncPanel() {
  const { writable } = useAppData()
  const deps = useSyncDeps()
  const sync = useSyncState()
  const dialogs = useDialogs()
  const toast = useToast()
  const [url, setUrl] = useState(DEFAULT_URL)
  const [token, setToken] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(options: Parameters<typeof syncNow>[1] = {}) {
    if (!deps) return
    const result = await syncNow(deps, options)
    if (result.ok) toast.success(result.message)
    else if (sync.status !== 'confirm') toast.error(result.message)
  }

  async function connect() {
    if (!deps) return
    setBusy(true)
    setError(null)
    try {
      const server = await checkServer(url, token)
      let mode: 'normal' | 'replace-local' = 'normal'
      if (server.records > 0) {
        const choice = await dialogs.choose({
          title: 'Máy chủ đã có dữ liệu',
          body: (
            <>
              <p>Máy chủ đang có {server.records} mục từ máy khác. Chọn cách dùng trên máy này:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>Dùng dữ liệu trên máy chủ</strong> (nên chọn cho máy mới): bỏ dữ liệu học đang có trên máy này (kể cả 12 chủ đề gợi ý) rồi tải về từ
                  máy chủ. Ảnh, thiết lập và nội dung minh họa của máy này giữ nguyên.
                </li>
                <li>
                  <strong>Gộp</strong>: giữ cả hai bên. Chủ đề gợi ý có thể bị trùng nếu cả hai máy đều có.
                </li>
              </ul>
              <p>Nên xuất bản sao lưu máy này trước nếu nó có dữ liệu quan trọng.</p>
            </>
          ),
          options: [
            { value: 'cancel', label: 'Hủy', variant: 'ghost' },
            { value: 'merge', label: 'Gộp' },
            { value: 'replace', label: 'Dùng dữ liệu trên máy chủ', variant: 'primary' },
          ],
        })
        if (choice !== 'merge' && choice !== 'replace') return
        mode = choice === 'replace' ? 'replace-local' : 'normal'
      }
      // Lựa chọn "dùng dữ liệu trên máy chủ" được lưu cùng kết nối: lần đồng bộ đầu lỗi thì lần sau vẫn làm đúng lựa chọn đó.
      const config = newSyncConfig(url, token, mode === 'replace-local' ? 'replace-local' : undefined)
      await updateSyncConfig(deps.store, () => config)
      setSyncState({ config: configView(config), status: 'idle', message: null, syncedRevision: null, failedRevision: null })
      setToken('')
      await run({ mode })
    } catch (e) {
      setError(e instanceof SyncError ? e.message : `Không kết nối được: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  async function setAuto(auto: boolean) {
    if (!deps) return
    const next = await updateSyncConfig(deps.store, (current) => (current ? { ...current, auto } : null))
    setSyncState({ config: configView(next) })
  }

  async function disconnect() {
    if (!deps) return
    const ok = await dialogs.confirm({
      title: 'Ngắt kết nối máy này?',
      body: <p>Máy này thôi đồng bộ và quên mã đồng bộ. Dữ liệu trên máy này và trên máy chủ đều giữ nguyên.</p>,
      confirmLabel: 'Ngắt kết nối',
    })
    if (!ok) return
    await updateSyncConfig(deps.store, () => null)
    setSyncState({ config: null, status: 'idle', message: null, pendingDeletions: 0, syncedRevision: null, lastSummary: null, failedRevision: null })
    toast.success('Đã ngắt kết nối đồng bộ trên máy này.')
  }

  return (
    <section aria-labelledby="sync-title" className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5" data-testid="sync-panel">
      <h2 id="sync-title" className="text-lg font-semibold">
        Đồng bộ giữa các máy
      </h2>
      {!sync.loaded ? (
        <p className="text-sm text-muted">Đang đọc thiết lập…</p>
      ) : sync.config ? (
        <>
          <p className="text-sm" data-testid="sync-status">
            Đang đồng bộ với <span className="font-medium break-anywhere">{new URL(sync.config.url).host}</span>.{' '}
            {sync.status === 'syncing'
              ? 'Đang đồng bộ…'
              : sync.config.lastSyncAt
                ? `Lần gần nhất: ${formatDateTime(sync.config.lastSyncAt)}${sync.lastSummary ? ` (${sync.lastSummary})` : ''}.`
                : 'Chưa đồng bộ lần nào.'}
          </p>
          {sync.status === 'error' && sync.message ? <Alert tone="error">{sync.message}</Alert> : null}
          {sync.status === 'ok' && sync.message ? <Alert tone="warning">{sync.message}</Alert> : null}
          {sync.status === 'confirm' ? (
            <Alert
              tone="warning"
              title={`Máy này thiếu ${sync.pendingDeletions} mục so với lần đồng bộ trước`}
              actions={
                <>
                  <Button size="sm" onClick={() => run({ restoreDeletions: true })}>
                    Lấy lại từ máy chủ
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => run({ confirmDeletions: true })}>
                    Xóa trên mọi máy
                  </Button>
                </>
              }
            >
              Có thể bạn vừa xóa vĩnh viễn nhiều mục, "Xóa toàn bộ dữ liệu" hoặc nhập một bản sao lưu cũ. Chọn xóa chúng trên mọi máy, hay lấy lại từ máy chủ.
            </Alert>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="sm" variant="primary" disabled={!writable || sync.status === 'syncing'} onClick={() => run()}>
              Đồng bộ ngay
            </Button>
            <Checkbox label="Tự đồng bộ sau mỗi lần lưu" checked={sync.config.auto} onChange={(e) => void setAuto(e.target.checked)} />
            <Button size="sm" variant="ghost" onClick={disconnect}>
              Ngắt kết nối máy này
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            Đồng bộ ghi chú, lộ trình, tài liệu, phiên học, ôn tập và ảnh qua máy chủ riêng của bạn (Cloudflare, gói miễn phí). Nhập địa chỉ máy chủ và mã
            đồng bộ (xem README, mục "Đồng bộ giữa các máy"). Chưa kết nối thì ứng dụng không gửi gì đi.
          </p>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Field label="Địa chỉ máy chủ đồng bộ">
            {(p) => <TextInput id={p.id} type="url" inputMode="url" placeholder="https://…workers.dev" value={url} onChange={(e) => setUrl(e.target.value)} />}
          </Field>
          <Field label="Mã đồng bộ" hint="Lưu trên máy này (IndexedDB) để đồng bộ tự động. Mất máy thì đổi mã trên máy chủ.">
            {(p) => (
              <TextInput id={p.id} aria-describedby={p.describedBy} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
            )}
          </Field>
          <div>
            <Button variant="primary" disabled={!writable || busy || !url.trim() || token.trim().length < 24} onClick={connect}>
              Kết nối máy này
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
