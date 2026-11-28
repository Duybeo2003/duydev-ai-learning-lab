import { Alert } from '../../components/ui/Layout'
import { Button } from '../../components/ui/Button'
import { useDialogs } from '../../components/ui/Dialog'
import { formatDateTime } from '../../domain/format'
import type { StoredDraft } from '../../storage/draft'
import { useAppData } from '../../state/AppDataProvider'

/** Các thông báo chung của trình soạn: bản nháp tạm, thay đổi từ tab khác, lỗi lưu nháp, chế độ chỉ đọc. */
export function EditorBanners<D>({
  editor,
  label,
  error,
}: {
  editor: {
    storedDraft: StoredDraft<D> | null
    restoreDraft: () => void
    discardStoredDraft: () => void
    externallyChanged: boolean
    externallyDeleted: boolean
    externallyTrashed?: boolean
    draftError: string | null
  }
  label: string
  error: string | null
}) {
  const { writable } = useAppData()
  const dialogs = useDialogs()
  return (
    <div className="space-y-3">
      {!writable ? (
        <Alert tone="warning" title="Chế độ chỉ đọc">
          Ứng dụng đang không ghi được dữ liệu (xem thông báo ở đầu trang). Nội dung bạn nhập sẽ không được lưu vào sổ.
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="error" title="Chưa lưu được">
          {error} Nội dung bạn đang soạn vẫn còn ở đây.
        </Alert>
      ) : null}
      {editor.storedDraft ? (
        <Alert
          tone="info"
          title="Có bản nháp chưa lưu"
          actions={
            <>
              <Button size="sm" variant="primary" onClick={editor.restoreDraft}>
                Khôi phục bản nháp
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const ok = await dialogs.confirm({
                    title: 'Bỏ bản nháp chưa lưu?',
                    body: <p>Bản nháp được lưu tạm lúc {formatDateTime(editor.storedDraft?.savedAt ?? '')} sẽ bị xóa.</p>,
                    confirmLabel: 'Bỏ bản nháp',
                    tone: 'danger',
                  })
                  if (ok) editor.discardStoredDraft()
                }}
              >
                Bỏ bản nháp
              </Button>
            </>
          }
        >
          Lần trước bạn sửa {label} này nhưng chưa lưu (bản nháp tạm lúc {formatDateTime(editor.storedDraft.savedAt)}).
        </Alert>
      ) : null}
      {editor.externallyDeleted ? (
        <Alert tone="warning" title={`${label[0].toUpperCase()}${label.slice(1)} đã bị xóa ở tab khác`}>
          Nội dung đang soạn vẫn còn. Khi lưu, bạn có thể chọn lưu thành bản mới.
        </Alert>
      ) : editor.externallyTrashed ? (
        <Alert tone="warning" title={`${label[0].toUpperCase()}${label.slice(1)} vừa được chuyển vào thùng rác ở tab khác`}>
          Nội dung đang soạn vẫn còn. Nếu lưu và chọn ghi đè, {label} sẽ được khôi phục với nội dung của bạn.
        </Alert>
      ) : editor.externallyChanged ? (
        <Alert tone="warning" title={`${label[0].toUpperCase()}${label.slice(1)} vừa được thay đổi ở tab khác`}>
          Bản đang soạn không bị thay đổi. Khi lưu, ứng dụng sẽ hỏi bạn muốn xem bản mới hay ghi đè.
        </Alert>
      ) : null}
      {editor.draftError ? (
        <Alert tone="warning" title="Không lưu được bản nháp tạm">
          {editor.draftError} Nội dung vẫn còn trên trang; hãy lưu sớm.
        </Alert>
      ) : null}
    </div>
  )
}
