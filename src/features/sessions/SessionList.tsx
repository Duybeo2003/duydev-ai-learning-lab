import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Dialog, useDialogs } from '../../components/ui/Dialog'
import { Field, Select, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { isoFromLocal, localDateOfIso, localTimeOfIso } from '../../domain/dates'
import { newSession, nowIso, todayLocal } from '../../domain/factories'
import { formatLocalDate } from '../../domain/format'
import { stableStringify } from '../../domain/hash'
import { MAX_SESSION_MINUTES, formatMinutes } from '../../domain/sessions'
import type { ID, StudySession } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

const byStartDesc = (a: StudySession, b: StudySession) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0)

/**
 * Danh sách phiên học (mới nhất trước) + thêm/sửa/xóa bằng tay.
 * topicId: undefined = mọi phiên; chuỗi/null = chỉ phiên của chủ đề đó.
 */
export function SessionList({ topicId, limit = 8 }: { topicId?: ID | null; limit?: number }) {
  const { data, run, writable } = useAppData()
  const dialogs = useDialogs()
  const toast = useToast()
  const [editing, setEditing] = useState<{ session: StudySession | null } | null>(null)
  const [showAll, setShowAll] = useState(false)
  const sessions = data.sessions.filter((s) => topicId === undefined || s.topicId === topicId).sort(byStartDesc)
  const visible = showAll ? sessions : sessions.slice(0, limit)
  const topicTitle = (id: ID | null) => (id ? (data.topics.find((t) => t.id === id)?.title ?? null) : null)

  async function remove(session: StudySession) {
    const ok = await dialogs.confirm({
      title: 'Xóa phiên học này?',
      body: <p>Phiên {formatMinutes(session.minutes)} ngày {formatLocalDate(localDateOfIso(session.startedAt))} sẽ bị xóa và không còn được tính vào thống kê.</p>,
      confirmLabel: 'Xóa phiên học',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.deleteSession(session))
    if (result.ok) toast.success('Đã xóa phiên học.')
    else toast.error(describeFailure(result.failure))
  }

  return (
    <div data-testid="session-list">
      {visible.length > 0 ? (
        <ul className="divide-y divide-line border-y border-line">
          {visible.map((s) => {
            const date = formatLocalDate(localDateOfIso(s.startedAt))
            const range = s.endedAt ? `${localTimeOfIso(s.startedAt)}–${localTimeOfIso(s.endedAt)}` : `từ ${localTimeOfIso(s.startedAt)}`
            const title = topicTitle(s.topicId)
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm" data-testid="session-row">
                <span className="w-24 shrink-0 font-medium tabular-nums">{s.endedAt ? formatMinutes(s.minutes) : <Badge tone="teal">Đang chạy</Badge>}</span>
                <span className="min-w-0 flex-1 text-muted break-anywhere">
                  {date}, {range}
                  {topicId === undefined && title ? ` · ${title}` : null}
                  {s.note ? ` · ${s.note}` : null}
                </span>
                {s.endedAt ? (
                  <span className="flex shrink-0 items-center">
                    <IconButton label={`Sửa phiên học ${date} ${range}`} icon={<Pencil size={15} />} disabled={!writable} onClick={() => setEditing({ session: s })} />
                    <IconButton label={`Xóa phiên học ${date} ${range}`} icon={<Trash2 size={15} />} disabled={!writable} onClick={() => remove(s)} />
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">Chưa có phiên học nào. Bấm "Bắt đầu học" để đếm giờ, hoặc thêm tay phiên đã học ngoài máy.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" icon={<Plus size={15} aria-hidden />} disabled={!writable} onClick={() => setEditing({ session: null })}>
          Thêm phiên học
        </Button>
        {sessions.length > limit ? (
          <Button size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Thu gọn' : `Xem tất cả (${sessions.length})`}
          </Button>
        ) : null}
      </div>
      {editing ? <SessionDialog session={editing.session} defaultTopicId={topicId ?? null} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

/** Thêm tay (session = null) hoặc sửa một phiên đã kết thúc. Lỗi/xung đột: giữ nguyên nội dung trong hộp thoại. */
export function SessionDialog({ session, defaultTopicId, onClose }: { session: StudySession | null; defaultTopicId: ID | null; onClose: () => void }) {
  const { data, run } = useAppData()
  const toast = useToast()
  const [base] = useState(() => (session ? stableStringify(session) : null))
  const [form, setForm] = useState(() => {
    const start = session?.startedAt ?? new Date(Date.now() - 30 * 60_000).toISOString()
    return {
      topicId: session ? (session.topicId ?? '') : (defaultTopicId ?? ''),
      date: localDateOfIso(start),
      time: localTimeOfIso(start),
      minutes: String(session?.minutes ?? 30),
      note: session?.note ?? '',
    }
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    const minutes = Number(form.minutes)
    const startedAt = isoFromLocal(form.date, form.time)
    if (!startedAt) return setError('Ngày hoặc giờ bắt đầu không hợp lệ.')
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_SESSION_MINUTES) return setError(`Số phút phải là số nguyên từ 1 đến ${MAX_SESSION_MINUTES}.`)
    const endedAt = new Date(Date.parse(startedAt) + minutes * 60_000).toISOString()
    if (form.date > todayLocal() || Date.parse(endedAt) > Date.now()) return setError('Không ghi phiên học ở tương lai: giờ kết thúc (giờ bắt đầu + số phút) phải trước bây giờ.')
    setSaving(true)
    setError(null)
    const topicId = form.topicId || null
    const next: StudySession = session
      ? { ...session, topicId, startedAt, endedAt, minutes, note: form.note.trim() }
      : newSession({ topicId, startedAt, endedAt, minutes, note: form.note.trim() }, nowIso())
    const title = topicId ? (data.topics.find((t) => t.id === topicId)?.title ?? null) : null
    const result = await run(actions.saveSession(next, base, title))
    setSaving(false)
    if (result.ok) {
      toast.success(session ? 'Đã lưu phiên học.' : `Đã thêm phiên học ${formatMinutes(minutes)}.`)
      onClose()
    } else {
      setError(describeFailure(result.failure))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={session ? 'Sửa phiên học' : 'Thêm phiên học'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            Lưu phiên học
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Chủ đề">
          {(p) => (
            <Select id={p.id} value={form.topicId} onChange={(e) => setForm({ ...form, topicId: e.target.value })}>
              <option value="">Không gắn chủ đề</option>
              {data.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Ngày">
            {(p) => <TextInput id={p.id} type="date" max={todayLocal()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />}
          </Field>
          <Field label="Giờ bắt đầu">
            {(p) => <TextInput id={p.id} type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />}
          </Field>
          <Field label="Số phút">
            {(p) => (
              <TextInput
                id={p.id}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_SESSION_MINUTES}
                value={form.minutes}
                onChange={(e) => setForm({ ...form, minutes: e.target.value })}
              />
            )}
          </Field>
        </div>
        <Field label="Ghi chú ngắn" hint="Ví dụ: đọc tài liệu, làm lab, xem video.">
          {(p) => <TextInput id={p.id} aria-describedby={p.describedBy} maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />}
        </Field>
      </div>
    </Dialog>
  )
}
