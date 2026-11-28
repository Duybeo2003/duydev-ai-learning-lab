import { Alert } from '../../components/ui/Layout'
import { Button } from '../../components/ui/Button'
import { useDialogs } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { describeFailure, type BootstrapNotice } from '../../storage/commit'
import { getLocalStorage } from '../../storage/localStore'
import { useAppData } from '../../state/AppDataProvider'
import { downloadText } from './download'

function downloadKey(key: string) {
  const raw = getLocalStorage()?.getItem(key)
  if (raw) downloadText(`${key.replace(/[^a-z0-9-]+/gi, '_')}.json`, raw)
}

/** Thông báo trạng thái lưu trữ sau khi khởi động (chuyển đổi, dữ liệu hỏng, chỉ đọc…). */
export function StorageNotices() {
  const { notices, dismissNotice, unreadableRaw, startOver, writable } = useAppData()
  const dialogs = useDialogs()
  const toast = useToast()
  if (notices.length === 0) return null

  const downloadOriginal = () => {
    if (unreadableRaw) downloadText('duydev-ai-lab-ban-goc.json', unreadableRaw)
  }

  async function handleStartOver() {
    const ok = await dialogs.confirm({
      title: 'Bắt đầu lại với dữ liệu mới?',
      body: (
        <>
          <p>Bản dữ liệu chính không đọc được sẽ được thay bằng dữ liệu khởi đầu.</p>
          <p>Hãy tải bản gốc về trước nếu bạn muốn tự khôi phục sau.</p>
        </>
      ),
      confirmLabel: 'Bắt đầu lại',
      tone: 'danger',
    })
    if (!ok) return
    const result = await startOver()
    if (result.ok) toast.success('Đã bắt đầu lại với dữ liệu mới.')
    else toast.error(describeFailure(result.failure))
  }

  const render = (notice: BootstrapNotice, index: number) => {
    const dismiss = (
      <Button size="sm" variant="ghost" onClick={() => dismissNotice(notice)}>
        Đóng thông báo
      </Button>
    )
    switch (notice.kind) {
      case 'seeded':
        return null
      case 'migrated':
        return (
          <Alert key={index} tone="info" title={notice.fromVersion === 3 ? "Đã chuyển dữ liệu sang kho IndexedDB" : `Đã chuyển dữ liệu từ phiên bản ${notice.fromVersion} sang phiên bản 3`}
            actions={<><Button size="sm" onClick={() => downloadKey(notice.backupKey)}>Tải bản gốc</Button>{dismiss}</>}>
            Ghi chú, chủ đề, skill và workflow được giữ nguyên; nội dung bài học cũ được ghép thành một thân bài có các mục "##". Dữ liệu nay lưu trong IndexedDB; bản gốc vẫn giữ nguyên trong localStorage ở khóa <code>{notice.backupKey}</code>.
          </Alert>
        )
      case 'migration_backup_failed':
        return (
          <Alert key={index} tone="warning" title="Chưa chuyển đổi dữ liệu cũ"
            actions={<Button size="sm" onClick={downloadOriginal}>Tải bản gốc</Button>}>
            Không sao lưu được bản gốc ({notice.message}) nên ứng dụng dừng chuyển đổi và giữ nguyên dữ liệu cũ. Bạn đang xem dữ liệu ở chế độ chỉ đọc; hãy tải bản gốc, giải phóng bộ nhớ rồi tải lại trang.
          </Alert>
        )
      case 'corrupt':
        return (
          <Alert key={index} tone="error" title="Dữ liệu đang lưu không đọc được"
            actions={<><Button size="sm" onClick={downloadOriginal}>Tải bản gốc</Button><Button size="sm" variant="danger" onClick={handleStartOver}>Bắt đầu lại với dữ liệu mới</Button></>}>
            <p>Ứng dụng không ghi đè dữ liệu này{notice.backupKey ? <> và đã chép bản gốc sang khóa <code>{notice.backupKey}</code></> : null}. Lỗi đầu tiên: {notice.errors[0]}</p>
          </Alert>
        )
      case 'newer':
        return (
          <Alert key={index} tone="warning" title={`Dữ liệu thuộc phiên bản mới hơn (v${notice.version})`}
            actions={<Button size="sm" onClick={downloadOriginal}>Tải bản gốc</Button>}>
            Ứng dụng này không ghi đè dữ liệu của phiên bản mới hơn. Hãy mở bằng phiên bản mới nhất của ứng dụng.
          </Alert>
        )
      case 'readonly':
        return (
          <Alert key={index} tone="warning" title="Chế độ chỉ đọc">
            {notice.message}
          </Alert>
        )
      case 'write_failed':
        return (
          <Alert key={index} tone="error" title="Không lưu được dữ liệu khởi đầu">
            {notice.message}
          </Alert>
        )
    }
  }

  const items = notices.map(render).filter(Boolean)
  if (items.length === 0) return null
  return (
    <div className="mx-auto mt-4 flex max-w-6xl flex-col gap-3 px-4 sm:px-6" data-storage-notices data-writable={writable}>
      {items}
    </div>
  )
}
