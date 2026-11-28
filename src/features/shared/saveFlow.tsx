import { useDialogs } from '../../components/ui/Dialog'
import { formatDateTime } from '../../domain/format'
import type { AppData, CollectionName, ID } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import type { Action } from '../../state/reducer'
import { useAppData } from '../../state/AppDataProvider'

interface SaveParams<E extends { id: ID }> {
  collection: CollectionName
  /** "Bài học", "Skill", "Workflow" — dùng trong hộp thoại. */
  label: string
  entity: E
  /** Bản chụp lúc bắt đầu sửa; null = tạo mới. */
  base: string | null
  buildAction: (entity: E, isNew: boolean) => Action
  viewHref: (id: ID) => string
  /** Tạo bản sao với ID mới (khi đối tượng đã bị xóa ở tab khác). */
  renewId: (entity: E) => E
}

export type SaveOutcome<E> = { ok: true; data: AppData; saved: E } | { ok: false; message: string | null }

/**
 * Lưu có xử lý xung đột nhiều tab (docs/mvp-plan.md mục 7):
 * - đối tượng đã đổi ở tab khác → hỏi "Xem bản mới" / "Ghi đè bằng bản của tôi" / "Tiếp tục sửa" (hộp thoại nằm NGOÀI khóa);
 * - "Ghi đè" là lệnh mới, kiểm tra lại với bản người dùng vừa thấy; đổi tiếp thì báo xung đột mới;
 * - đối tượng đã bị xóa → "Lưu thành bản mới" (ID mới) hoặc "Hủy".
 */
export function useSaveFlow() {
  const { run } = useAppData()
  const dialogs = useDialogs()
  return async function save<E extends { id: ID }>(params: SaveParams<E>): Promise<SaveOutcome<E>> {
    let entity = params.entity
    let base = params.base
    let isNew = base === null
    for (;;) {
      const result = await run(params.buildAction(entity, isNew), {
        type: 'entity',
        collection: params.collection,
        id: entity.id,
        base: isNew ? null : base,
      })
      if (result.ok) {
        const saved = (result.data[params.collection] as unknown as E[]).find((item) => item.id === entity.id) ?? entity
        return { ok: true, data: result.data, saved }
      }
      const failure = result.failure
      if (failure.kind === 'conflict') {
        const current = failure.current as { updatedAt?: string }
        const choice = await dialogs.choose({
          title: `${params.label} vừa được sửa ở tab khác`,
          body: (
            <>
              <p>
                Bản đang lưu đã thay đổi{current.updatedAt ? ` (cập nhật lúc ${formatDateTime(current.updatedAt)})` : ''} kể từ lúc bạn bắt
                đầu sửa. Chưa có gì bị ghi đè; nội dung bạn đang soạn vẫn còn.
              </p>
              <p>Ghi đè sẽ thay bản ở tab khác bằng bản của bạn.</p>
            </>
          ),
          options: [
            { value: 'view', label: 'Xem bản mới (tab mới)' },
            { value: 'override', label: 'Ghi đè bằng bản của tôi', variant: 'danger' },
            { value: 'continue', label: 'Tiếp tục sửa', variant: 'primary' },
          ],
        })
        if (choice === 'override') {
          base = failure.currentSnapshot
          continue
        }
        if (choice === 'view') window.open(params.viewHref(entity.id), '_blank', 'noopener')
        return { ok: false, message: null }
      }
      if (failure.kind === 'deleted') {
        const choice = await dialogs.choose({
          title: `${params.label} đã bị xóa ở tab khác`,
          body: <p>Bạn có thể lưu nội dung đang soạn thành một mục mới.</p>,
          options: [
            { value: 'cancel', label: 'Hủy', variant: 'ghost' },
            { value: 'new', label: 'Lưu thành bản mới', variant: 'primary' },
          ],
        })
        if (choice === 'new') {
          entity = params.renewId(entity)
          isNew = true
          base = null
          continue
        }
        return { ok: false, message: null }
      }
      return { ok: false, message: describeFailure(failure) }
    }
  }
}
