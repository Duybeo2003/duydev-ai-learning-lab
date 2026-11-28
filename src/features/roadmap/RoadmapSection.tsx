import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button, IconButton } from '../../components/ui/Button'
import { EmptyState, SectionHeader } from '../../components/ui/Layout'
import { Select } from '../../components/ui/Field'
import { useDialogs } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { TOPIC_STATUS } from '../../domain/labels'
import { newId, nowIso } from '../../domain/factories'
import { missingSuggestedTopics, topicFromSuggestion } from '../../domain/seed'
import { computeOverview, progressRatio, topicCounts } from '../../domain/stats'
import { formatMinutes, totalMinutes } from '../../domain/sessions'
import type { Topic, TopicStatus } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { PageSection } from '../../components/layout/Page'
import { TopicDialog } from './TopicDialog'

function markerClass(status: TopicStatus): string {
  if (status === 'done') return 'border-accent bg-accent text-white'
  if (status === 'in_progress') return 'border-accent bg-accent-soft text-accent-strong'
  return 'border-line bg-white text-muted'
}

export function shortUrl(url: string): string {
  try {
    const u = new URL(url)
    const path = u.pathname.replace(/\/$/, '')
    return `${u.hostname}${path.length > 32 ? `${path.slice(0, 31)}…` : path}${u.hash}`
  } catch {
    return url
  }
}

/** Thanh tiến độ việc của chủ đề (dataviz: vạch nhấn trên nền nhấn nhạt cùng dải màu; số x/N luôn có chữ đi kèm). */
export function TaskMeter({ done, total, label }: { done: number; total: number; label: string }) {
  const ratio = progressRatio(done, total)
  if (ratio === null) return null
  return (
    <span
      role="progressbar"
      aria-label={`Tiến độ việc của ${label}`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} trên ${total} việc đã xong`}
      className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-accent-soft"
    >
      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(ratio * 100)}%` }} />
    </span>
  )
}

export function RoadmapSection({ highlightTopicId }: { highlightTopicId: string | null }) {
  const { data, run, writable } = useAppData()
  const dialogs = useDialogs()
  const toast = useToast()
  const [dialog, setDialog] = useState<{ topic: Topic | null } | null>(null)
  const stats = computeOverview(data)
  const missing = useMemo(() => missingSuggestedTopics(data.topics), [data.topics])

  useEffect(() => {
    if (!highlightTopicId) return
    document.getElementById(`topic-${highlightTopicId}`)?.scrollIntoView({ block: 'center' })
  }, [highlightTopicId])

  async function setStatus(topic: Topic, status: TopicStatus) {
    const result = await run(actions.setTopicStatus(topic, status))
    if (result.ok) toast.success(`Đã chuyển "${topic.title}" sang ${TOPIC_STATUS[status].label}.`)
    else toast.error(describeFailure(result.failure))
  }

  async function move(topic: Topic, direction: -1 | 1) {
    const result = await run(actions.moveTopic(topic.id, direction))
    if (!result.ok) toast.error(describeFailure(result.failure))
  }

  async function remove(topic: Topic) {
    const affected = {
      notes: data.notes.filter((n) => n.topicId === topic.id).length,
      skills: data.skills.filter((s) => s.topicId === topic.id).length,
      workflows: data.workflows.filter((w) => w.topicId === topic.id).length,
      resources: data.resources.filter((r) => r.topicId === topic.id).length,
    }
    const linked = affected.notes + affected.skills + affected.workflows
    const ok = await dialogs.confirm({
      title: `Xóa chủ đề "${topic.title}"?`,
      body: (
        <>
          {linked > 0 ? (
            <p>
              Có {affected.notes} bài học, {affected.skills} skill và {affected.workflows} workflow đang gắn với chủ đề này. Chúng sẽ chuyển về
              "Chưa phân loại"; nội dung được giữ nguyên.
            </p>
          ) : (
            <p>Chưa có bài học, skill hay workflow nào gắn với chủ đề này.</p>
          )}
          <p>Thao tác này không hoàn tác được.</p>
        </>
      ),
      confirmLabel: 'Xóa chủ đề',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.deleteTopic(topic, affected))
    if (result.ok) toast.success(`Đã xóa chủ đề "${topic.title}".`)
    else toast.error(describeFailure(result.failure))
  }

  async function addSuggested() {
    const now = nowIso()
    const topics = missing.map((s) => topicFromSuggestion(s, newId(), now, newId))
    const result = await run(actions.addTopics(topics))
    if (result.ok) toast.success(`Đã thêm ${topics.length} chủ đề gợi ý vào cuối lộ trình.`)
    else toast.error(describeFailure(result.failure))
  }

  return (
    <PageSection id="roadmap">
      <SectionHeader
        id="roadmap-title"
        title="Lộ trình học"
        description={
          stats.topicsTotal > 0
            ? `Học theo thứ tự từ trên xuống. Hoàn thành ${stats.topicsDone}/${stats.topicsTotal} chủ đề.`
            : 'Các chủ đề theo thứ tự nên học.'
        }
        actions={
          <>
            {missing.length > 0 && data.topics.length > 0 ? (
              <Button size="sm" disabled={!writable} onClick={addSuggested}>
                Thêm chủ đề gợi ý còn thiếu ({missing.length})
              </Button>
            ) : null}
            <Button size="sm" variant="primary" disabled={!writable} icon={<Plus size={16} aria-hidden />} onClick={() => setDialog({ topic: null })}>
              Thêm chủ đề
            </Button>
          </>
        }
      />

      {data.topics.length === 0 ? (
        <EmptyState
          title="Lộ trình đang trống"
          actions={
            <>
              <Button variant="primary" disabled={!writable} onClick={() => setDialog({ topic: null })}>
                Thêm chủ đề
              </Button>
              <Button disabled={!writable} onClick={addSuggested}>
                Dùng lộ trình gợi ý
              </Button>
            </>
          }
        >
          Thêm các chủ đề bạn muốn học theo thứ tự, hoặc dùng lộ trình gợi ý gồm 12 chủ đề.
        </EmptyState>
      ) : (
        <ol className="divide-y divide-line rounded-xl border border-line bg-white" data-testid="roadmap-list">
          {data.topics.map((topic, index) => {
            const counts = topicCounts(data, topic.id)
            const isLast = index === data.topics.length - 1
            const highlighted = topic.id === highlightTopicId
            const done = topic.tasks.filter((t) => t.done).length
            const minutes = totalMinutes(data.sessions, topic.id)
            return (
              <li
                key={topic.id}
                id={`topic-${topic.id}`}
                data-testid="roadmap-topic"
                className={`grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 px-3 py-3 sm:px-4 ${highlighted ? 'bg-accent-soft/60' : ''}`}
              >
                <span
                  aria-hidden
                  className={`mt-0.5 grid size-8 place-items-center rounded-full border-2 text-sm font-semibold ${markerClass(topic.status)}`}
                >
                  {topic.status === 'done' ? <Check size={16} /> : index + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <h3 className="pt-0.5 font-semibold leading-snug break-anywhere">
                      <span className="sr-only">Chủ đề {index + 1}: </span>
                      <a href={`#/roadmap/${topic.id}`} className="hover:text-accent-strong">
                        {topic.title}
                      </a>
                    </h3>
                    <div className="flex w-full shrink-0 items-center gap-0.5 sm:w-auto">
                      <label className="sr-only" htmlFor={`status-${topic.id}`}>
                        Trạng thái của {topic.title}
                      </label>
                      <Select
                        id={`status-${topic.id}`}
                        value={topic.status}
                        disabled={!writable}
                        onChange={(e) => setStatus(topic, e.target.value as TopicStatus)}
                        className="!w-auto !py-1 mr-1 min-w-0 flex-1 text-sm sm:flex-none"
                      >
                        {(Object.keys(TOPIC_STATUS) as TopicStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {TOPIC_STATUS[s].label}
                          </option>
                        ))}
                      </Select>
                      <IconButton label={`Chuyển "${topic.title}" lên`} icon={<ArrowUp size={16} />} disabled={!writable || index === 0} onClick={() => move(topic, -1)} />
                      <IconButton
                        label={`Chuyển "${topic.title}" xuống`}
                        icon={<ArrowDown size={16} />}
                        disabled={!writable || isLast}
                        onClick={() => move(topic, 1)}
                      />
                      {/* Điện thoại: sửa chủ đề ở trang chủ đề, để ô trạng thái đủ chỗ. */}
                      <span className="hidden sm:contents">
                        <IconButton label={`Sửa "${topic.title}"`} icon={<Pencil size={16} />} disabled={!writable} onClick={() => setDialog({ topic })} />
                      </span>
                      <IconButton label={`Xóa "${topic.title}"`} icon={<Trash2 size={16} />} disabled={!writable} onClick={() => remove(topic)} />
                    </div>
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                    {topic.tasks.length > 0 ? (
                      <span className="inline-flex items-center gap-2">
                        <TaskMeter done={done} total={topic.tasks.length} label={topic.title} />
                        {done}/{topic.tasks.length} việc
                      </span>
                    ) : (
                      <span>Chưa có việc</span>
                    )}
                    {counts.notes > 0 ? (
                      <a href={`#/notes?topic=${topic.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                        {counts.notes} ghi chú
                      </a>
                    ) : null}
                    {counts.skills > 0 ? (
                      <a href={`#/skills?topic=${topic.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                        {counts.skills} skill
                      </a>
                    ) : null}
                    {topic.resources.length > 0 ? <span>Tài liệu tham khảo ({topic.resources.length})</span> : null}
                    {minutes > 0 ? <span>{formatMinutes(minutes)} đã học</span> : null}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {dialog ? <TopicDialog topic={dialog.topic} onClose={() => setDialog(null)} /> : null}
    </PageSection>
  )
}
