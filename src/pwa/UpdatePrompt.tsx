import { RefreshCw } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { usePendingUpdate } from './register'

/** "Có bản mới" — chỉ áp dụng khi người dùng bấm, để không mất nội dung đang soạn giữa chừng. */
export function UpdatePrompt() {
  const apply = usePendingUpdate()
  if (!apply) return null
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm shadow-lg print:hidden lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0"
      data-testid="update-prompt"
    >
      <span className="flex items-center gap-2">
        <RefreshCw size={16} aria-hidden className="text-accent" />
        Có bản mới của ứng dụng. Lưu ghi chú đang soạn rồi tải lại.
      </span>
      <Button size="sm" variant="primary" onClick={apply}>
        Tải lại
      </Button>
    </div>
  )
}
