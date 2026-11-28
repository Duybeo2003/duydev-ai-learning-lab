import { RotateCcw, Trash2 } from 'lucide-react'
import { PageSection } from '../../components/layout/Page'
import { Button } from '../../components/ui/Button'
import { SampleBadge } from '../../components/ui/Badge'
import { useDialogs } from '../../components/ui/Dialog'
import { EmptyState, SectionHeader } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { formatDateTime } from '../../domain/format'
import { purgeImpact, trashEntries, TRASH_LABEL, type TrashEntry } from '../../domain/trash'
import type { AppData } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { reducer } from '../../state/reducer'
import { useAppData } from '../../state/AppDataProvider'

function impactText(data: AppData, entry: TrashEntry): string | null {
  const impact = purgeImpact(data, entry.collection, entry.id)
  const parts = [
    impact.noteLinks && `${impact.noteLinks} liên kết ở ghi chú`,
    impact.stepLinks && `${impact.stepLinks} liên kết ở bước workflow`,
    impact.cards && `${impact.cards} thẻ ôn tập`,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

/** Thùng rác: khôi phục nguyên vẹn hoặc xóa vĩnh viễn. Ứng dụng không bao giờ tự xóa vĩnh viễn. */
export function TrashPage() {
  const { data, run, writable } = useAppData()
  const dialogs = useDialogs()
  const toast = useToast()
  const entries = trashEntries(data)

  async function restore(entry: TrashEntry) {
    const result = await run(actions.restoreFromTrash(entry.collection, entry, entry.title))
    if (result.ok) toast.success(`Đã khôi phục "${entry.title}".`)
    else toast.error(describeFailure(result.failure))
  }

  async function purge(entry: TrashEntry) {
    const impact = impactText(data, entry)
    const ok = await dialogs.confirm({
      title: `Xóa vĩnh viễn "${entry.title}"?`,
      body: (
        <>
          <p>Không khôi phục lại được sau khi xóa vĩnh viễn.</p>
          {impact ? <p>Sẽ gỡ {impact}; nội dung khác của các mục đó giữ nguyên.</p> : null}
        </>
      ),
      confirmLabel: 'Xóa vĩnh viễn',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.purgeFromTrash(entry.collection, entry, entry.title, impact ? `Gỡ ${impact}` : undefined))
    if (result.ok) toast.success(`Đã xóa vĩnh viễn "${entry.title}".`)
    else toast.error(describeFailure(result.failure))
  }

  async function purgeAll() {
    const ok = await dialogs.confirm({
      title: `Dọn sạch thùng rác (${entries.length} mục)?`,
      body: <p>Mọi mục trong thùng rác bị xóa vĩnh viễn và không khôi phục lại được. Liên kết tới các mục này cũng được gỡ.</p>,
      confirmLabel: 'Dọn sạch thùng rác',
      tone: 'danger',
    })
    if (!ok) return
    // Một lần ghi: xóa vĩnh viễn đúng các mục đang thấy (mục nào đã được tab khác khôi phục thì báo lỗi, không xóa).
    const result = await run((latest) =>
      entries.reduce(
        (acc, entry) => reducer(acc, actions.purgeFromTrash(entry.collection, entry, entry.title)),
        latest,
      ),
    )
    if (result.ok) toast.success('Đã dọn sạch thùng rác.')
    else toast.error(describeFailure(result.failure))
  }

  return (
    <PageSection id="trash">
      <SectionHeader
        id="trash-title"
        title="Thùng rác"
        description="Mục đã xóa nằm ở đây cho tới khi bạn khôi phục hoặc xóa vĩnh viễn. Liên kết của mục được giữ nguyên để khôi phục đầy đủ."
        actions={
          entries.length > 0 ? (
            <Button variant="danger" disabled={!writable} icon={<Trash2 size={16} aria-hidden />} onClick={purgeAll}>
              Dọn sạch thùng rác
            </Button>
          ) : null
        }
      />
      {entries.length === 0 ? (
        <EmptyState title="Thùng rác trống">Khi bạn xóa ghi chú, skill hoặc workflow, chúng sẽ nằm ở đây để khôi phục khi cần.</EmptyState>
      ) : (
        <ul className="divide-y divide-line border-y border-line" data-testid="trash-list">
          {entries.map((entry) => (
            <li key={`${entry.collection}:${entry.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium break-anywhere">{entry.title}</span>
                  {entry.isSample ? <SampleBadge /> : null}
                </p>
                <p className="text-sm text-muted">
                  {TRASH_LABEL[entry.collection]}, xóa lúc {formatDateTime(entry.deletedAt)}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={!writable} icon={<RotateCcw size={15} aria-hidden />} onClick={() => restore(entry)}>
                  Khôi phục
                </Button>
                <Button size="sm" variant="ghost" disabled={!writable} onClick={() => purge(entry)}>
                  Xóa vĩnh viễn
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </PageSection>
  )
}
