import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { formatDateTime } from '../../domain/format'
import { chooseAutoBackupFile, readAutoBackup, requestAutoBackupPermission, stopAutoBackup } from '../../storage/autoBackup'
import { useAppData } from '../../state/AppDataProvider'
import { fromRecord, runAutoBackup, setAutoBackupState, useAutoBackupState } from './autoBackupState'

/**
 * Tự sao lưu vào file (Chrome/Edge máy tính) và xin trình duyệt giữ dữ liệu lâu dài (navigator.storage.persist).
 * Bộ chọn file là của hệ điều hành: phải do người dùng bấm.
 */
export function AutoBackupPanel() {
  const { data, env, writable } = useAppData()
  const auto = useAutoBackupState()
  const toast = useToast()
  const [persisted, setPersisted] = useState<boolean | null>(null)

  useEffect(() => {
    let cancelled = false
    void navigator.storage?.persisted?.().then((v) => {
      if (!cancelled) setPersisted(v)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function askPersist() {
    if (!navigator.storage?.persist) {
      toast.error('Trình duyệt này không hỗ trợ yêu cầu giữ dữ liệu lâu dài.')
      return
    }
    const granted = await navigator.storage.persist()
    setPersisted(granted)
    if (granted) toast.success('Trình duyệt đã đồng ý giữ dữ liệu lâu dài (không tự xóa khi thiếu dung lượng).')
    else toast.error('Trình duyệt chưa đồng ý. Thường cần cài thành ứng dụng hoặc dùng trang thường xuyên. Hãy sao lưu định kỳ.')
  }

  async function choose() {
    const store = env.store
    if (!store) return
    try {
      const record = await chooseAutoBackupFile(store)
      if (!record) return
      setAutoBackupState({ ...fromRecord(record), status: 'idle', message: null })
      await runAutoBackup(store, data, true)
      toast.success(`Đã bật tự sao lưu vào "${record.name}".`)
    } catch (error) {
      toast.error(`Không chọn được file: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  async function regrant() {
    const store = env.store
    if (!store) return
    const record = await readAutoBackup(store)
    if (record && (await requestAutoBackupPermission(record))) await runAutoBackup(store, data, true)
    else toast.error('Chưa được cho phép ghi file.')
  }

  async function stop() {
    const store = env.store
    if (!store) return
    await stopAutoBackup(store)
    setAutoBackupState({ ...fromRecord(null), status: 'idle', message: null })
    toast.success('Đã tắt tự sao lưu. File đã ghi trước đó vẫn còn trên máy.')
  }

  return (
    <section aria-labelledby="auto-backup-title" className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5" data-testid="auto-backup-panel">
      <h2 id="auto-backup-title" className="text-lg font-semibold">
        Tự sao lưu và lưu trữ lâu dài
      </h2>
      {!auto.supported ? (
        <p className="text-sm text-muted" data-testid="auto-backup-status">
          Trình duyệt này chưa hỗ trợ ghi file tự động (cần Chrome hoặc Edge trên máy tính). Hãy dùng "Xuất bản sao lưu" định kỳ.
        </p>
      ) : auto.name ? (
        <>
          <p className="text-sm" data-testid="auto-backup-status">
            Đang tự sao lưu vào <span className="font-medium">{auto.name}</span> sau mỗi lần lưu (giãn cách vài giây).{' '}
            {auto.status === 'writing'
              ? 'Đang ghi…'
              : auto.lastAt
                ? `Lần ghi gần nhất: ${formatDateTime(auto.lastAt)} (bản ghi số ${auto.revision}).`
                : 'Chưa ghi lần nào.'}
          </p>
          {auto.status === 'needs_permission' || auto.status === 'error' ? (
            <Alert
              tone="warning"
              actions={
                auto.status === 'needs_permission' ? (
                  <Button size="sm" variant="primary" onClick={regrant}>
                    Cho phép ghi lại
                  </Button>
                ) : undefined
              }
            >
              {auto.message}
            </Alert>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={auto.status === 'writing' || !env.store} onClick={() => env.store && void runAutoBackup(env.store, data, true)}>
              Sao lưu ngay
            </Button>
            <Button size="sm" disabled={!writable} onClick={choose}>
              Đổi file…
            </Button>
            <Button size="sm" variant="ghost" onClick={stop}>
              Tắt tự sao lưu
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted" data-testid="auto-backup-status">
            Chọn một file (ví dụ trong thư mục OneDrive hoặc Google Drive để có bản ở nơi khác). Sau mỗi lần lưu, ứng dụng ghi đè file đó bằng bản sao lưu
            mới nhất, kèm ảnh. Mất quyền ghi thì ứng dụng báo, không im lặng bỏ qua.
          </p>
          <div>
            <Button size="sm" variant="primary" disabled={!writable || !auto.loaded} onClick={choose}>
              Chọn file tự sao lưu…
            </Button>
          </div>
        </>
      )}
      <div className="mt-1 border-t border-line pt-3 text-sm">
        <p data-testid="persist-status">
          Lưu trữ lâu dài:{' '}
          <span className="font-medium">{persisted === null ? 'trình duyệt không cho biết' : persisted ? 'đã bật' : 'chưa bật'}</span>.{' '}
          <span className="text-muted">Khi bật, trình duyệt không tự xóa dữ liệu của ứng dụng lúc thiếu dung lượng.</span>
        </p>
        {persisted === false ? (
          <Button size="sm" className="mt-2" onClick={askPersist}>
            Xin giữ dữ liệu lâu dài
          </Button>
        ) : null}
      </div>
    </section>
  )
}
