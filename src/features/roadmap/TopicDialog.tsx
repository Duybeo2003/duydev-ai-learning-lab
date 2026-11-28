import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { TOPIC_STATUS } from '../../domain/labels'
import { newTopic, nowIso } from '../../domain/factories'
import { stableStringify } from '../../domain/hash'
import { parseLines } from '../../domain/safeUrl'
import type { Topic, TopicStatus } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

/** Thêm / sửa chủ đề. Khi lưu lỗi hoặc xung đột, hộp thoại giữ nguyên nội dung đang nhập. */
export function TopicDialog({ topic, onClose }: { topic: Topic | null; onClose: () => void }) {
  const { run } = useAppData()
  const toast = useToast()
  const [base] = useState(() => (topic ? stableStringify(topic) : null))
  const [form, setForm] = useState({
    title: topic?.title ?? '',
    description: topic?.description ?? '',
    goal: topic?.goal ?? '',
    status: topic?.status ?? ('not_started' as TopicStatus),
    nextAction: topic?.nextAction ?? '',
    resources: topic?.resources.join('\n') ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!form.title.trim()) {
      setError('Hãy nhập tên chủ đề.')
      return
    }
    setSaving(true)
    setError(null)
    const now = nowIso()
    const fields = {
      title: form.title.trim(),
      description: form.description.trim(),
      goal: form.goal.trim(),
      status: form.status,
      nextAction: form.nextAction.trim(),
      resources: parseLines(form.resources),
    }
    let result
    if (topic) {
      const next: Topic = { ...topic, ...fields, updatedAt: now }
      if (fields.status === 'done' && topic.status !== 'done') next.completedAt = now
      if (fields.status !== 'done') delete next.completedAt
      result = await run(actions.updateTopic(next), { type: 'entity', collection: 'topics', id: topic.id, base })
    } else {
      const created = newTopic({ ...fields, ...(fields.status === 'done' ? { completedAt: now } : {}) }, now)
      result = await run(actions.createTopic(created))
    }
    setSaving(false)
    if (result.ok) {
      toast.success(topic ? 'Đã lưu chủ đề.' : 'Đã thêm chủ đề vào cuối lộ trình.')
      onClose()
      return
    }
    const f = result.failure
    setError(
      f.kind === 'conflict'
        ? 'Chủ đề này vừa được sửa ở tab khác nên chưa lưu. Nội dung bạn nhập vẫn còn ở đây: hãy sao chép lại, đóng hộp thoại và mở lại để sửa trên bản mới nhất.'
        : f.kind === 'deleted'
          ? 'Chủ đề này đã bị xóa ở tab khác nên không lưu được.'
          : describeFailure(f),
    )
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={topic ? 'Sửa chủ đề' : 'Thêm chủ đề'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {topic ? 'Lưu chủ đề' : 'Thêm chủ đề'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Tên chủ đề" required>
          {(p) => (
            <TextInput id={p.id} aria-describedby={p.describedBy} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          )}
        </Field>
        <Field label="Mô tả ngắn">
          {(p) => (
            <TextArea id={p.id} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          )}
        </Field>
        <Field label="Mục tiêu" hint="Học xong chủ đề này bạn muốn làm được gì.">
          {(p) => (
            <TextArea id={p.id} aria-describedby={p.describedBy} rows={2} value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} />
          )}
        </Field>
        <Field label="Trạng thái">
          {(p) => (
            <Select id={p.id} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TopicStatus })}>
              {(Object.keys(TOPIC_STATUS) as TopicStatus[]).map((s) => (
                <option key={s} value={s}>
                  {TOPIC_STATUS[s].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Hành động tiếp theo" hint="Dùng khi chủ đề chưa có checklist việc. Checklist sửa ở trang chủ đề.">
          {(p) => (
            <TextArea id={p.id} aria-describedby={p.describedBy} rows={2} value={form.nextAction} onChange={(e) => setForm({ ...form, nextAction: e.target.value })} />
          )}
        </Field>
        <Field label="Tài liệu tham khảo" hint="Mỗi dòng một đường dẫn. Chỉ link http, https hoặc mailto mới thành link.">
          {(p) => (
            <TextArea id={p.id} aria-describedby={p.describedBy} rows={3} value={form.resources} onChange={(e) => setForm({ ...form, resources: e.target.value })} />
          )}
        </Field>
      </div>
    </Dialog>
  )
}
