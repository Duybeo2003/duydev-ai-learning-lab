import { useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { newNote, nowIso } from '../../domain/factories'
import { currentTopic } from '../../domain/stats'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

/**
 * Ghi nhanh: tiêu đề + vài dòng → ghi chú Nháp gắn với chủ đề đang học. Enter ở ô tiêu đề hoặc Ctrl+Enter ở ô nội dung để lưu.
 * Chỉ báo "Đã ghi" khi commit thành công; lỗi thì giữ nguyên nội dung đang gõ.
 */
export function QuickCaptureForm({ idPrefix, onSaved, autoFocus = false }: { idPrefix: string; onSaved?: (noteId: string) => void; autoFocus?: boolean }) {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  const topic = currentTopic(data.topics)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [topicId, setTopicId] = useState<string>(topic?.id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (saving || !writable) return
    if (!title.trim()) {
      setError('Hãy nhập tiêu đề.')
      document.getElementById(`${idPrefix}-title`)?.focus()
      return
    }
    setSaving(true)
    setError(null)
    const note = newNote({ title: title.trim(), body, topicId: topicId || null }, nowIso())
    const result = await run(actions.createNote(note), { type: 'entity', collection: 'notes', id: note.id, base: null })
    setSaving(false)
    if (result.ok) {
      setTitle('')
      setBody('')
      toast.success('Đã ghi nhanh vào Ghi chú.')
      onSaved?.(note.id)
    } else {
      setError(describeFailure(result.failure))
    }
  }

  const onTitleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void save()
    }
  }
  const onBodyKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      void save()
    }
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      data-testid={`${idPrefix}-form`}
    >
      <Field id={`${idPrefix}-title`} label="Tiêu đề" required error={error}>
        {(p) => (
          <TextInput
            id={p.id}
            aria-describedby={p.describedBy}
            value={title}
            autoFocus={autoFocus}
            placeholder="Một ý vừa học được…"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={onTitleKey}
          />
        )}
      </Field>
      <Field id={`${idPrefix}-body`} label="Ghi chú thêm" hint="Markdown. Ctrl+Enter để lưu.">
        {(p) => (
          <TextArea id={p.id} aria-describedby={p.describedBy} rows={3} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={onBodyKey} />
        )}
      </Field>
      <div className="flex flex-wrap items-end gap-3">
        <Field id={`${idPrefix}-topic`} label="Chủ đề" className="min-w-0 flex-1">
          {(p) => (
            <Select id={p.id} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">Chưa phân loại</option>
              {data.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button type="submit" variant="primary" disabled={saving || !writable}>
          {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
        </Button>
      </div>
    </form>
  )
}

export function QuickCaptureDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Ghi nhanh">
      <QuickCaptureForm idPrefix="quick-dialog" autoFocus onSaved={onClose} />
    </Dialog>
  )
}
