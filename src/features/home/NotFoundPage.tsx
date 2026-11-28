import { LinkButton } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/Layout'

export function NotFoundPage({ path }: { path: string }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <EmptyState title="Không tìm thấy trang" actions={<LinkButton href="#/" variant="primary">Về trang chính</LinkButton>}>
        Đường dẫn <code className="break-anywhere">#{path}</code> không tồn tại.
      </EmptyState>
    </div>
  )
}

/** Dùng khi mở link tới bài học / skill / workflow đã bị xóa. */
export function MissingItem({ what, backHref, backLabel }: { what: string; backHref: string; backLabel: string }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <EmptyState title={`Không tìm thấy ${what}`} actions={<LinkButton href={backHref} variant="primary">{backLabel}</LinkButton>}>
        Mục này có thể đã bị xóa (kể cả ở tab khác) hoặc đường dẫn không đúng.
      </EmptyState>
    </div>
  )
}
