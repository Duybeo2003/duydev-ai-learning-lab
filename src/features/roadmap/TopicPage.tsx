import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, PenLine, Pencil, Plus, Trash2, X } from 'lucide-react'
import { PageSection } from '../../components/layout/Page'
import { SampleBadge } from '../../components/ui/Badge'
import { Button, IconButton, LinkButton } from '../../components/ui/Button'
import { useDialogs } from '../../components/ui/Dialog'
import { Select, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { TOPIC_STATUS } from '../../domain/labels'
import { newTask } from '../../domain/factories'
import { formatLocalDate } from '../../domain/format'
import { toSafeHref } from '../../domain/safeUrl'
import { formatMinutes, totalMinutes } from '../../domain/sessions'
import { isAlive } from '../../domain/trash'
import type { Topic, TopicStatus, TopicTask } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { MissingItem } from '../home/NotFoundPage'
import { SessionButton } from '../sessions/SessionControls'
import { SessionList } from '../sessions/SessionList'
import { TopicDialog } from './TopicDialog'
import { TaskMeter, shortUrl } from './RoadmapSection'

/** Trang một chủ đề: mục tiêu, checklist việc, phiên học, ghi chú/skill/workflow/tài liệu của chủ đề. */
export function TopicPage({ topicId }: { topicId: string }) {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const topic = data.topics.find((t) => t.id === topicId) ?? null
  if (!topic) return <MissingItem what="chủ đề" backHref="#/roadmap" backLabel="Về Lộ trình" />

  const index = data.topics.indexOf(topic)
  const notes = data.notes
    .filter((n) => isAlive(n) && n.topicId === topic.id)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
  const skills = data.skills.filter((s) => isAlive(s) && s.topicId === topic.id)
  const workflows = data.workflows.filter((w) => isAlive(w) && w.topicId === topic.id)
  const library = data.resources.filter((r) => isAlive(r) && r.topicId === topic.id)
  const minutes = totalMinutes(data.sessions, topic.id)
  const done = topic.tasks.filter((t) => t.done).length
  const allDone = topic.tasks.length > 0 && done === topic.tasks.length

  async function setStatus(status: TopicStatus) {
    if (!topic) return
    const result = await run(actions.setTopicStatus(topic, status))
    if (result.ok) toast.success(`Đã chuyển "${topic.title}" sang ${TOPIC_STATUS[status].label}.`)
    else toast.error(describeFailure(result.failure))
  }

  return (
    <PageSection id="topic">
      <a href="#/roadmap" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} aria-hidden />
        Lộ trình
      </a>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted">Chủ đề {index + 1}/{data.topics.length}</p>
          <h1 id="topic-title" className="text-[1.75rem] font-bold leading-tight tracking-tight break-anywhere sm:text-3xl">
            {topic.title}
          </h1>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`topic-status-${topic.id}`}>
            Trạng thái của {topic.title}
          </label>
          <Select
            id={`topic-status-${topic.id}`}
            value={topic.status}
            disabled={!writable}
            onChange={(e) => setStatus(e.target.value as TopicStatus)}
            className="!w-auto !py-1.5 text-sm"
          >
            {(Object.keys(TOPIC_STATUS) as TopicStatus[]).map((s) => (
              <option key={s} value={s}>
                {TOPIC_STATUS[s].label}
              </option>
            ))}
          </Select>
          <Button size="sm" icon={<Pencil size={15} aria-hidden />} disabled={!writable} onClick={() => setEditing(true)}>
            Sửa chủ đề
          </Button>
        </div>
      </div>
      {topic.description ? <p className="mt-3 max-w-3xl text-muted break-anywhere">{topic.description}</p> : null}
      {topic.goal ? (
        <p className="mt-3 max-w-3xl break-anywhere">
          <span className="font-medium">Mục tiêu:</span> {topic.goal}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        <SessionButton topicId={topic.id} />
        <LinkButton href={`#/notes/new?topic=${topic.id}`} icon={<PenLine size={16} aria-hidden />}>
          Ghi bài
        </LinkButton>
      </div>

      {allDone && topic.status !== 'done' ? (
        <div className="mt-6">
          <Alert
            tone="info"
            title="Đã xong mọi việc trong checklist"
            actions={
              <Button size="sm" variant="primary" disabled={!writable} onClick={() => setStatus('done')}>
                Đánh dấu hoàn thành
              </Button>
            }
          >
            Nếu bạn thấy đã nắm được chủ đề này, hãy đánh dấu hoàn thành. Ứng dụng không tự đổi trạng thái.
          </Alert>
        </div>
      ) : null}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-labelledby="tasks-title" className="rounded-xl border border-line bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="tasks-title" className="text-lg font-semibold">
              Việc cần làm
            </h2>
            {topic.tasks.length > 0 ? (
              <span className="flex items-center gap-2 text-sm text-muted" data-testid="topic-task-progress">
                <TaskMeter done={done} total={topic.tasks.length} label={topic.title} />
                {done}/{topic.tasks.length} việc
              </span>
            ) : null}
          </div>
          <Checklist topic={topic} />
        </section>

        <section aria-labelledby="time-title" className="rounded-xl border border-line bg-white p-5">
          <h2 id="time-title" className="text-lg font-semibold">
            Thời gian học
          </h2>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums" data-testid="topic-minutes">
            {formatMinutes(minutes)}
          </p>
          <p className="mb-3 text-sm text-muted">Tổng các phiên học đã ghi cho chủ đề này.</p>
          <SessionList topicId={topic.id} limit={5} />
        </section>
      </div>

      <section aria-labelledby="topic-notes-title" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="topic-notes-title" className="text-xl font-semibold tracking-tight">
            Ghi chú <span className="text-base font-normal text-muted">({notes.length})</span>
          </h2>
          {notes.length > 8 ? (
            <a href={`#/notes?topic=${topic.id}`} className="text-sm text-accent-strong underline-offset-2 hover:underline">
              Xem tất cả {notes.length} ghi chú
            </a>
          ) : null}
        </div>
        {notes.length > 0 ? (
          <ul className="mt-3 divide-y divide-line border-y border-line" data-testid="topic-notes">
            {notes.slice(0, 8).map((n) => (
              <li key={n.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span className="flex min-w-0 items-center gap-2">
                  <a href={`#/notes/${n.id}`} className="font-medium break-anywhere hover:text-accent-strong">
                    {n.title}
                  </a>
                  {n.isSample ? <SampleBadge /> : null}
                </span>
                <span className="text-sm text-muted">{formatLocalDate(n.studyDate)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">
            Chưa có ghi chú.{' '}
            <a href={`#/notes/new?topic=${topic.id}`} className="font-medium text-accent-strong underline-offset-2 hover:underline">
              Ghi bài đầu tiên
            </a>
          </p>
        )}
      </section>

      <div className="mt-10 grid gap-8 md:grid-cols-2">
        <section aria-labelledby="topic-lab-title">
          <h2 id="topic-lab-title" className="text-xl font-semibold tracking-tight">
            Skill và workflow
          </h2>
          {skills.length + workflows.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {skills.map((s) => (
                <li key={s.id}>
                  <a href={`#/skills/${s.id}`} className="text-accent-strong underline-offset-2 hover:underline break-anywhere">
                    Skill: {s.name}
                  </a>
                </li>
              ))}
              {workflows.map((w) => (
                <li key={w.id}>
                  <a href={`#/workflows/${w.id}`} className="text-accent-strong underline-offset-2 hover:underline break-anywhere">
                    Workflow: {w.name}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted">Chưa có skill hay workflow nào gắn với chủ đề này.</p>
          )}
        </section>
        <section aria-labelledby="topic-resources-title">
          <h2 id="topic-resources-title" className="text-xl font-semibold tracking-tight">
            Tài liệu tham khảo ({topic.resources.length + library.length})
          </h2>
          {topic.resources.length + library.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {library.map((r) => {
                const href = r.url ? toSafeHref(r.url) : null
                return (
                  <li key={r.id} className="break-anywhere">
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent-strong underline-offset-2 hover:underline">
                        {r.title}
                      </a>
                    ) : (
                      r.title
                    )}
                  </li>
                )
              })}
              {topic.resources.map((r) => {
                const href = toSafeHref(r)
                return (
                  <li key={r} className="break-anywhere">
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent-strong underline-offset-2 hover:underline">
                        {shortUrl(href)}
                      </a>
                    ) : (
                      r
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-2 text-muted">Chưa có tài liệu. Thêm link trong "Sửa chủ đề".</p>
          )}
        </section>
      </div>

      {editing ? <TopicDialog topic={topic} onClose={() => setEditing(false)} /> : null}
    </PageSection>
  )
}

/** Checklist: thêm, đổi tên, tick xong, sắp xếp, xóa. Giao diện chỉ đổi sau khi ghi thành công. */
function Checklist({ topic }: { topic: Topic }) {
  const { run, writable } = useAppData()
  const toast = useToast()
  const dialogs = useDialogs()
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null)

  async function exec(action: Parameters<typeof run>[0], success?: string): Promise<boolean> {
    setBusy(true)
    const result = await run(action)
    setBusy(false)
    if (!result.ok) {
      toast.error(describeFailure(result.failure))
      return false
    }
    if (success) toast.success(success)
    return true
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const text = title.trim()
    if (!text || busy) return
    if (await exec(actions.addTask(topic, newTask(text)))) setTitle('')
  }

  async function rename(task: TopicTask) {
    if (!renaming || busy) return
    const text = renaming.title.trim()
    if (!text) return
    if (text === task.title || (await exec(actions.renameTask(topic, task, text)))) setRenaming(null)
  }

  async function remove(task: TopicTask) {
    const ok = await dialogs.confirm({ title: `Xóa việc "${task.title}"?`, body: <p>Việc này sẽ bị gỡ khỏi checklist của chủ đề.</p>, confirmLabel: 'Xóa việc', tone: 'danger' })
    if (ok) await exec(actions.deleteTask(topic, task), 'Đã xóa việc.')
  }

  return (
    <>
      {topic.tasks.length > 0 ? (
        <ol className="mt-3 divide-y divide-line" data-testid="topic-tasks">
          {topic.tasks.map((task, i) => (
            <li key={task.id} className="flex flex-wrap items-start gap-x-3 gap-y-0.5 py-2" data-testid="topic-task">
              {renaming?.id === task.id ? (
                <form
                  className="flex flex-1 flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    rename(task)
                  }}
                >
                  <TextInput
                    aria-label={`Tên mới cho việc "${task.title}"`}
                    value={renaming.title}
                    autoFocus
                    maxLength={300}
                    onChange={(e) => setRenaming({ id: task.id, title: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setRenaming(null)
                    }}
                    className="min-w-0 flex-1"
                  />
                  <IconButton type="submit" label="Lưu tên việc" icon={<Check size={16} />} disabled={busy} />
                  <IconButton label="Hủy đổi tên" icon={<X size={16} />} onClick={() => setRenaming(null)} />
                </form>
              ) : (
                <>
                  <label className="flex min-w-[12rem] flex-1 cursor-pointer items-start gap-3 pt-1">
                    <input
                      type="checkbox"
                      checked={task.done}
                      disabled={!writable || busy}
                      onChange={(e) => exec(actions.setTaskDone(topic, task, e.target.checked))}
                      className="mt-1 size-4 shrink-0 accent-[var(--color-accent)]"
                    />
                    <span className={`break-anywhere ${task.done ? 'text-muted line-through' : ''}`}>{task.title}</span>
                  </label>
                  <span className="ml-auto flex shrink-0 items-center">
                    <IconButton label={`Đổi tên việc "${task.title}"`} icon={<Pencil size={15} />} disabled={!writable} onClick={() => setRenaming({ id: task.id, title: task.title })} />
                    <IconButton label={`Chuyển việc "${task.title}" lên`} icon={<ArrowUp size={15} />} disabled={!writable || busy || i === 0} onClick={() => exec(actions.moveTask(topic, task, -1))} />
                    <IconButton
                      label={`Chuyển việc "${task.title}" xuống`}
                      icon={<ArrowDown size={15} />}
                      disabled={!writable || busy || i === topic.tasks.length - 1}
                      onClick={() => exec(actions.moveTask(topic, task, 1))}
                    />
                    <IconButton label={`Xóa việc "${task.title}"`} icon={<Trash2 size={15} />} disabled={!writable || busy} onClick={() => remove(task)} />
                  </span>
                </>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-muted">Chưa có việc nào. Chia chủ đề thành vài việc nhỏ, cụ thể để biết bước tiếp theo.</p>
      )}
      <form onSubmit={add} className="mt-3 flex gap-2">
        <TextInput aria-label="Việc mới" placeholder="Thêm việc, ví dụ: Đọc tài liệu chính thức" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} className="min-w-0 flex-1" />
        <Button type="submit" icon={<Plus size={16} aria-hidden />} disabled={!writable || busy || !title.trim()}>
          Thêm việc
        </Button>
      </form>
    </>
  )
}
