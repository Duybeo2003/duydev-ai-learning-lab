import { useState } from 'react'
import { BookOpen, Check, NotebookText, PenLine, Play, Repeat } from 'lucide-react'
import { PageSection } from '../../components/layout/Page'
import { Button, LinkButton } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/Field'
import { SampleBadge } from '../../components/ui/Badge'
import { useToast } from '../../components/ui/Toast'
import { stableStringify } from '../../domain/hash'
import { nowIso } from '../../domain/factories'
import { formatLocalDate, relativeTime } from '../../domain/format'
import { currentTopic, latestNoteForTopic, nextTopicToStart } from '../../domain/stats'
import type { Topic } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { QuickCaptureForm } from '../capture/QuickCapture'
import { OverviewSection } from '../overview/OverviewSection'
import { useDueCounts } from '../review/useDueCounts'
import { SessionButton } from '../sessions/SessionControls'
import { useTodayJournal } from './useTodayJournal'
import { WeekStats } from './WeekStats'
import { BackupReminder } from '../data/BackupReminder'
import { isAlive } from '../../domain/trash'

const todayLabel = () => new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

/**
 * Trang mở đầu. Thứ đặc trưng nhất của một ngày học là VIỆC TIẾP THEO, nên câu đó là điểm nhấn duy nhất
 * (chữ lớn, tick xong ngay tại chỗ); mọi khối khác giữ yên tĩnh.
 */
export function TodayPage() {
  const { data } = useAppData()
  const topic = currentTopic(data.topics)
  const latest = topic ? latestNoteForTopic(data.notes, topic.id) : null

  let continueHref = '#/roadmap'
  let continueCaption = 'Chưa có chủ đề đang học: mở Lộ trình để chọn chủ đề.'
  if (topic && latest) {
    continueHref = `#/notes/${latest.id}`
    continueCaption = `Mở bài gần nhất: ${latest.title}`
  } else if (topic) {
    continueHref = `#/roadmap/${topic.id}`
    continueCaption = `Mở trang chủ đề "${topic.title}" (chưa có bài học).`
  }
  const newNoteHref = topic ? `#/notes/new?topic=${topic.id}` : '#/notes/new'
  const recent = data.notes
    .filter(isAlive)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
    .slice(0, 5)

  return (
    <PageSection id="intro">
      <p className="text-sm text-muted first-letter:uppercase">{todayLabel()}</p>
      <h1 id="intro-title" className="mt-1 text-[1.75rem] font-bold leading-tight tracking-tight sm:text-3xl">
        Học AI qua từng dự án thực tế
      </h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <LinkButton href={continueHref} variant="primary" icon={<Play size={16} aria-hidden />} data-testid="continue-learning">
          Tiếp tục học
        </LinkButton>
        <LinkButton href={newNoteHref} icon={<PenLine size={16} aria-hidden />}>
          Ghi bài học mới
        </LinkButton>
      </div>
      <p className="mt-2 text-sm text-muted break-anywhere" data-testid="continue-caption">
        {continueCaption}
      </p>

      <BackupReminder />

      {/* Điện thoại: Đang học → Ghi nhanh → Cần ôn/Nhật ký. Máy tính: Ghi nhanh ở cột phải, hai thẻ nhỏ dưới Đang học. */}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <FocusPanel topic={topic} latestId={latest?.id ?? null} latestTitle={latest?.title ?? null} latestDate={latest?.studyDate ?? null} />
        <section aria-labelledby="quick-title" className="rounded-xl border border-line bg-white p-5 lg:row-span-2">
          <h2 id="quick-title" className="mb-3 font-semibold">
            Ghi nhanh
          </h2>
          <QuickCaptureForm idPrefix="today-capture" />
        </section>
        <div className="grid gap-6 sm:grid-cols-2 lg:col-start-1">
          <ReviewCard />
          <JournalCard />
        </div>
      </div>

      <section aria-labelledby="recent-title" className="mt-10">
        <h2 id="recent-title" className="text-xl font-semibold tracking-tight sm:text-2xl">
          Ghi chú gần đây
        </h2>
        {recent.length > 0 ? (
          <ul className="mt-3 divide-y divide-line border-y border-line" data-testid="recent-notes">
            {recent.map((note) => (
              <li key={note.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                <span className="flex min-w-0 items-center gap-2">
                  <a href={`#/notes/${note.id}`} className="font-medium break-anywhere hover:text-accent-strong">
                    {note.title}
                  </a>
                  {note.isSample ? <SampleBadge /> : null}
                </span>
                <span className="text-sm text-muted">{relativeTime(note.updatedAt, Date.now())}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">Chưa có ghi chú nào. Dùng ô "Ghi nhanh" ở trên để ghi ý đầu tiên.</p>
        )}
      </section>

      <WeekStats />

      <OverviewSection />
    </PageSection>
  )
}

function FocusPanel({ topic, latestId, latestTitle, latestDate }: { topic: Topic | null; latestId: string | null; latestTitle: string | null; latestDate: string | null }) {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [base, setBase] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const suggestion = topic ? null : nextTopicToStart(data.topics)

  async function startSuggested() {
    if (!suggestion) return
    const result = await run(actions.setTopicStatus(suggestion, 'in_progress'))
    if (result.ok) toast.success(`Đã bắt đầu chủ đề "${suggestion.title}".`)
    else toast.error(describeFailure(result.failure))
  }

  async function saveNextAction() {
    if (!topic) return
    const result = await run(actions.updateTopic({ ...topic, nextAction: draft.trim(), updatedAt: nowIso() }), {
      type: 'entity',
      collection: 'topics',
      id: topic.id,
      base,
    })
    if (result.ok) {
      setEditing(false)
      toast.success('Đã lưu hành động tiếp theo.')
    } else {
      toast.error(describeFailure(result.failure))
    }
  }

  if (!topic) {
    return (
      <section aria-labelledby="current-topic-title" className="rounded-xl border border-line bg-white p-6" data-testid="current-topic">
        {suggestion ? (
          <>
            <p className="text-sm text-muted">Chưa có chủ đề đang học</p>
            <h2 id="current-topic-title" className="mt-1 text-xl font-semibold leading-snug break-anywhere">
              Gợi ý bắt đầu: {suggestion.title}
            </h2>
            {suggestion.tasks[0] || suggestion.nextAction ? (
              <p className="mt-3 text-muted break-anywhere">{suggestion.tasks.find((t) => !t.done)?.title ?? suggestion.nextAction}</p>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="primary" disabled={!writable} onClick={startSuggested}>
                Bắt đầu chủ đề này
              </Button>
              <LinkButton href="#/roadmap" icon={<BookOpen size={16} aria-hidden />}>
                Xem lộ trình
              </LinkButton>
            </div>
          </>
        ) : (
          <>
            <h2 id="current-topic-title" className="text-xl font-semibold">
              {data.topics.length === 0 ? 'Lộ trình đang trống' : 'Đã hoàn thành mọi chủ đề trong lộ trình'}
            </h2>
            <p className="mt-2 text-muted">
              {data.topics.length === 0 ? 'Thêm chủ đề để biết mình đang học gì và bước tiếp theo.' : 'Thêm chủ đề mới để tiếp tục hành trình.'}
            </p>
            <div className="mt-4">
              <LinkButton href="#/roadmap" variant="primary">
                Mở lộ trình
              </LinkButton>
            </div>
          </>
        )}
      </section>
    )
  }

  const nextTask = topic.tasks.find((t) => !t.done) ?? null
  const doneCount = topic.tasks.filter((t) => t.done).length

  async function completeTask() {
    if (!topic || !nextTask || busy) return
    setBusy(true)
    const result = await run(actions.setTaskDone(topic, nextTask, true))
    setBusy(false)
    if (result.ok) toast.success(`Đã xong: ${nextTask.title}`)
    else toast.error(describeFailure(result.failure))
  }

  return (
    <section aria-labelledby="current-topic-title" className="rounded-xl border border-line bg-white p-6" data-testid="current-topic">
      <p className="text-sm text-muted">Đang học</p>
      <h2 id="current-topic-title" className="mt-0.5 text-lg font-semibold leading-snug break-anywhere">
        <a href={`#/roadmap/${topic.id}`} className="hover:text-accent-strong">
          {topic.title}
        </a>
      </h2>

      <div className="mt-6">
        <p className="text-sm text-muted">Việc tiếp theo</p>
        {nextTask ? (
          <div className="mt-2 flex items-start gap-4">
            <button
              type="button"
              onClick={completeTask}
              disabled={!writable || busy}
              aria-label={`Đánh dấu xong: ${nextTask.title}`}
              className="mt-1 grid size-8 shrink-0 place-items-center rounded-full border-2 border-accent text-accent hover:bg-accent hover:text-white disabled:opacity-50"
            >
              <Check size={18} aria-hidden />
            </button>
            <p className="text-2xl font-semibold leading-snug tracking-tight break-anywhere sm:text-[1.7rem]" data-testid="next-action">
              {nextTask.title}
            </p>
          </div>
        ) : editing ? (
          <div className="mt-2 space-y-2">
            <TextArea aria-label="Hành động tiếp theo" value={draft} rows={3} onChange={(e) => setDraft(e.target.value)} />
            <div className="flex gap-2">
              <Button size="sm" variant="primary" onClick={saveNextAction}>
                Lưu hành động
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Hủy
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-start justify-between gap-3">
            <p className="text-2xl font-semibold leading-snug tracking-tight break-anywhere" data-testid="next-action">
              {topic.nextAction || 'Chưa ghi việc tiếp theo.'}
            </p>
            <Button
              size="sm"
              variant="ghost"
              disabled={!writable}
              onClick={() => {
                setDraft(topic.nextAction)
                setBase(stableStringify(topic))
                setEditing(true)
              }}
            >
              Sửa
            </Button>
          </div>
        )}
        {topic.tasks.length > 0 ? (
          <p className="mt-4 text-sm text-muted" data-testid="task-progress">
            Đã xong {doneCount}/{topic.tasks.length} việc của chủ đề.
            {doneCount === topic.tasks.length ? ' Bạn có thể đánh dấu chủ đề hoàn thành trên trang chủ đề.' : null}
          </p>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <SessionButton topicId={topic.id} size="sm" />
        <a href={`#/roadmap/${topic.id}`} className="px-2 text-sm text-accent-strong underline-offset-2 hover:underline">
          Mở checklist của chủ đề
        </a>
      </div>

      <div className="mt-4 border-t border-line pt-4 text-sm">
        {latestId ? (
          <p className="text-muted">
            Bài gần nhất:{' '}
            <a href={`#/notes/${latestId}`} className="font-medium text-accent-strong underline-offset-2 hover:underline">
              {latestTitle}
            </a>{' '}
            ({formatLocalDate(latestDate ?? '')})
          </p>
        ) : (
          <p className="text-muted">
            Chủ đề này chưa có bài học.{' '}
            <a href={`#/notes/new?topic=${topic.id}`} className="font-medium text-accent-strong underline-offset-2 hover:underline">
              Ghi bài đầu tiên
            </a>
          </p>
        )}
      </div>
    </section>
  )
}

function ReviewCard() {
  const due = useDueCounts()
  const total = due.cards + due.notes
  return (
    <section aria-labelledby="review-title" className="rounded-xl border border-line bg-white p-5" data-testid="review-summary">
      <h2 id="review-title" className="flex items-center gap-2 font-semibold">
        <Repeat size={17} aria-hidden className="text-muted" />
        Cần ôn hôm nay
      </h2>
      {total > 0 ? (
        <>
          <p className="mt-1 text-muted" data-testid="review-due">
            {due.cards} thẻ và {due.notes} ghi chú đến hạn.
          </p>
          <LinkButton href="#/review" size="sm" variant="primary" className="mt-3">
            Bắt đầu ôn
          </LinkButton>
        </>
      ) : (
        <p className="mt-1 text-muted" data-testid="review-due">
          Không có gì đến hạn.{' '}
          {due.next ? `Lần ôn tiếp theo: ${formatLocalDate(due.next)}.` : 'Chuyển ghi chú sang "Cần ôn lại" hoặc viết dòng "Câu hỏi :: Trả lời" để có thẻ ôn.'}
        </p>
      )}
    </section>
  )
}

function JournalCard() {
  const journal = useTodayJournal()
  return (
    <section aria-labelledby="journal-title" className="rounded-xl border border-line bg-white p-5" data-testid="journal-card">
      <h2 id="journal-title" className="flex items-center gap-2 font-semibold">
        <NotebookText size={17} aria-hidden className="text-muted" />
        Nhật ký hôm nay
      </h2>
      <p className="mt-1 text-muted">{journal.existing ? 'Bạn đã có nhật ký cho hôm nay.' : 'Hôm nay học gì, vướng gì, ngày mai làm gì.'}</p>
      <Button size="sm" className="mt-3" onClick={journal.open} disabled={journal.busy || (!journal.existing && !journal.writable)}>
        {journal.existing ? 'Mở nhật ký hôm nay' : 'Viết nhật ký hôm nay'}
      </Button>
    </section>
  )
}
