import { useState } from 'react'
import { Button, LinkButton } from '../../components/ui/Button'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { backupReminder } from '../../domain/library'
import { readAutoBackup, requestAutoBackupPermission } from '../../storage/autoBackup'
import { useAppData } from '../../state/AppDataProvider'
import { runAutoBackup, useAutoBackupState } from './autoBackupState'
import { useBackupExport } from './useBackupExport'

/**
 * Nhắc sao lưu (trang Hôm nay): chỉ hiện khi có dữ liệu thật đã đổi kể từ lần sao lưu gần nhất và lần đó đã quá 7 ngày;
 * hoặc khi tự sao lưu vào file đang tạm dừng vì mất quyền ghi.
 */
export function BackupReminder() {
  const { data, env } = useAppData()
  const auto = useAutoBackupState()
  const exportAndRecord = useBackupExport()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const reminder = backupReminder(data, Date.now(), auto.lastAt && auto.revision !== null ? { at: auto.lastAt, revision: auto.revision } : null)

  async function regrant() {
    const store = env.store
    if (!store) return
    const record = await readAutoBackup(store)
    if (!record) return
    if (await requestAutoBackupPermission(record)) await runAutoBackup(store, data, true)
    else toast.error('Chưa được cho phép ghi file. Tự sao lưu vẫn tạm dừng.')
  }

  if (auto.name && auto.status === 'needs_permission') {
    return (
      <div className="mt-6" data-testid="auto-backup-paused">
        <Alert
          tone="warning"
          title="Tự sao lưu vào file đang tạm dừng"
          actions={
            <Button size="sm" variant="primary" onClick={regrant}>
              Cho phép ghi "{auto.name}"
            </Button>
          }
        >
          {auto.message}
        </Alert>
      </div>
    )
  }
  if (!reminder.show) return null
  return (
    <div className="mt-6" data-testid="backup-reminder">
      <Alert
        tone="warning"
        title={reminder.lastAt ? `Đã ${reminder.days} ngày chưa sao lưu` : 'Bạn chưa sao lưu lần nào'}
        actions={
          <>
            <Button
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                await exportAndRecord()
                setBusy(false)
              }}
            >
              Xuất sao lưu ngay
            </Button>
            <LinkButton href="#/data" size="sm" variant="ghost">
              Cài đặt sao lưu
            </LinkButton>
          </>
        }
      >
        Dữ liệu chỉ nằm trong trình duyệt này và đã thay đổi kể từ lần sao lưu gần nhất. Hãy xuất file sao lưu (kèm ảnh) và cất ở nơi khác, hoặc bật tự sao lưu vào file.
      </Alert>
    </div>
  )
}
