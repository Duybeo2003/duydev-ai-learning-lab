import { useMemo, useState } from 'react'
import { Check, CircleHelp, Eye, RotateCcw, X } from 'lucide-react'
import { PageSection } from '../../components/layout/Page'
import { Button, LinkButton } from '../../components/ui/Button'
import { EmptyState, SectionHeader } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { MarkdownView } from '../../components/markdown/Markdown'
import { todayLocal } from '../../domain/factories'
import { formatLocalDate } from '../../domain/format'
import { stableStringify } from '../../domain/hash'
import { REVIEW_INTERVALS, dueCards, dueNotes, nextDueDate, openQuestions, type DueCard, type ReviewOutcome } from '../../domain/review'
import type { Note } from '../../domain/types'
import { describeFailure, type CommitFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { useToday } from '../shared/useToday'

/** Lỗi khi tab khác vừa ôn/sửa cùng mục → báo dễ hiểu, danh sách tự cập nhật theo dữ liệu mới. */
function reviewFailure(failure: CommitFailure): string {
  if (failure.kind === 'conflict' || failure.kind === 'exists' || failure.kind === 'deleted') {
    return 'Mục này vừa được ôn hoặc sửa ở tab khác nên chưa ghi kết quả. Danh sách đã cập nhật theo dữ liệu mới.'
  }
  return describeFailure(failure)
}

const stepLabel = (step: number) => `Bậc ${step}/${REVIEW_INTERVALS.length}`

/**
 * Ôn tập ngắt quãng: thẻ hỏi–đáp (dòng "Câu hỏi :: Trả lời") và ghi chú "Cần ôn lại".
 * Kết quả ôn chỉ được ghi khi người dùng bấm "Nhớ rồi" / "Chưa nhớ".
 */
export function ReviewPage() {
  const { data } = useAppData()
  const today = useToday()
  const cards = useMemo(() => dueCards(data, today), [data, today])
  const notes = useMemo(() => dueNotes(data, today), [data, today])
  const questions = useMemo(() => openQuestions(data.notes), [data.notes])
  const next = nextDueDate(data, today)
  const nothingDue = cards.length === 0 && notes.length === 0

  return (
    <PageSection id="review">
      <SectionHeader
        id="review-title"
        title="Ôn tập"
        description={
          nothingDue
            ? 'Hôm nay không có gì đến hạn ôn.'
            : `Hôm nay cần ôn ${cards.length} thẻ và ${notes.length} ghi chú. Lịch ôn giãn dần 1, 3, 7, 14, 30 ngày khi bạn nhớ.`
        }
      />

      {nothingDue ? (
        <EmptyState
          title="Đã ôn xong cho hôm nay"
          actions={
            <LinkButton href="#/notes" variant="primary">
              Mở Ghi chú
            </LinkButton>
          }
        >
          <span data-testid="next-review">{next ? `Lần ôn tiếp theo: ${formatLocalDate(next)}.` : 'Chưa có lịch ôn nào.'}</span> Để thêm vào hàng ôn: chuyển ghi chú sang
          "Cần ôn lại", hoặc viết trong ghi chú các dòng dạng <code>Câu hỏi :: Trả lời</code>, mỗi dòng thành một thẻ.
        </EmptyState>
      ) : null}

      {cards.length > 0 ? (
        <section aria-labelledby="cards-title" className="mb-10">
          <h2 id="cards-title" className="mb-3 text-xl font-semibold tracking-tight">
            Thẻ hỏi–đáp <span className="text-base font-normal text-muted">({cards.length} thẻ đến hạn)</span>
          </h2>
          <CardReviewer key={cards[0].id} card={cards[0]} />
        </section>
      ) : null}

      {notes.length > 0 ? (
        <section aria-labelledby="due-notes-title" className="mb-10">
          <h2 id="due-notes-title" className="mb-3 text-xl font-semibold tracking-tight">
            Ghi chú cần ôn <span className="text-base font-normal text-muted">({notes.length})</span>
          </h2>
          <ul className="space-y-3" data-testid="due-notes">
            {notes.map((note) => (
              <DueNoteRow key={note.id} note={note} today={today} />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="questions-title" className="mt-10">
        <h2 id="questions-title" className="text-xl font-semibold tracking-tight">
          Câu hỏi còn mở
        </h2>
        <p className="mt-1 text-sm text-muted">
          Lấy từ mục "Điều còn thắc mắc" trong ghi chú và các việc chưa tick có dấu "?". Trả lời xong thì sửa ghi chú tương ứng.
        </p>
        {questions.length > 0 ? (
          <ul className="mt-3 divide-y divide-line border-y border-line" data-testid="open-questions">
            {questions.slice(0, 50).map((q, i) => (
              <li key={`${q.noteId}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span className="flex min-w-0 items-baseline gap-2 break-anywhere">
                  <CircleHelp size={15} aria-hidden className="shrink-0 translate-y-0.5 text-muted" />
                  {q.text}
                </span>
                <a href={`#/notes/${q.noteId}`} className="text-sm text-accent-strong underline-offset-2 hover:underline break-anywhere">
                  {q.noteTitle}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-muted">Chưa có câu hỏi nào còn mở.</p>
        )}
      </section>
    </PageSection>
  )
}

function CardReviewer({ card }: { card: DueCard }) {
  const { run, writable } = useAppData()
  const toast = useToast()
  const [revealed, setRevealed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function answer(outcome: ReviewOutcome) {
    if (busy) return
    setBusy(true)
    const result = await run(actions.reviewCard(card, card.state, outcome, todayLocal()), {
      type: 'entity',
      collection: 'cards',
      id: card.id,
      base: card.state ? stableStringify(card.state) : null,
    })
    setBusy(false)
    if (!result.ok) toast.error(reviewFailure(result.failure))
  }

  return (
    <article className="rounded-xl border border-line bg-white p-5 sm:p-6" data-testid="review-card">
      <p className="text-sm text-muted">
        Từ ghi chú{' '}
        <a href={`#/notes/${card.noteId}`} className="text-accent-strong underline-offset-2 hover:underline break-anywhere">
          {card.noteTitle}
        </a>
        {' · '}
        {card.state ? stepLabel(card.state.step) : 'Thẻ mới'}
      </p>
      <p className="mt-3 text-xl font-semibold leading-snug break-anywhere" data-testid="card-question">
        {card.question}
      </p>
      {revealed ? (
        <>
          <p className="mt-4 border-t border-line pt-4 text-lg break-anywhere" data-testid="card-answer">
            {card.answer}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="primary" icon={<Check size={16} aria-hidden />} disabled={!writable || busy} onClick={() => answer('remembered')}>
              Nhớ rồi
            </Button>
            <Button icon={<RotateCcw size={16} aria-hidden />} disabled={!writable || busy} onClick={() => answer('forgot')}>
              Chưa nhớ
            </Button>
          </div>
        </>
      ) : (
        <div className="mt-5">
          <Button icon={<Eye size={16} aria-hidden />} onClick={() => setRevealed(true)}>
            Hiện đáp án
          </Button>
        </div>
      )}
    </article>
  )
}

function DueNoteRow({ note, today }: { note: Note; today: string }) {
  const { run, writable } = useAppData()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const review = note.review!

  async function act(kind: ReviewOutcome | 'remove') {
    if (busy) return
    setBusy(true)
    const action = kind === 'remove' ? actions.removeFromReview(note) : actions.reviewNote(note, kind, todayLocal())
    const result = await run(action, { type: 'entity', collection: 'notes', id: note.id, base: stableStringify(note) })
    setBusy(false)
    if (!result.ok) {
      toast.error(reviewFailure(result.failure))
      return
    }
    if (kind === 'remove') toast.success(note.status === 'review' ? `Đã bỏ "${note.title}" khỏi hàng ôn và chuyển sang "Đã hiểu".` : `Đã bỏ "${note.title}" khỏi hàng ôn.`)
  }

  const overdue = review.dueOn < today
  return (
    <li className="rounded-xl border border-line bg-white p-4" data-testid="due-note">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <a href={`#/notes/${note.id}`} className="text-lg font-semibold break-anywhere hover:text-accent-strong">
          {note.title}
        </a>
        <span className="text-sm text-muted">
          {stepLabel(review.step)} · {overdue ? `quá hạn từ ${formatLocalDate(review.dueOn)}` : 'đến hạn hôm nay'}
        </span>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm text-muted hover:text-ink">Xem nội dung</summary>
        <div className="mt-2 max-h-96 overflow-y-auto">
          <MarkdownView text={note.body || '_(Chưa có nội dung)_'} />
        </div>
      </details>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" icon={<Check size={15} aria-hidden />} disabled={!writable || busy} onClick={() => act('remembered')} aria-label={`Nhớ rồi: ${note.title}`}>
          Nhớ rồi
        </Button>
        <Button size="sm" icon={<RotateCcw size={15} aria-hidden />} disabled={!writable || busy} onClick={() => act('forgot')} aria-label={`Chưa nhớ: ${note.title}`}>
          Chưa nhớ
        </Button>
        <Button size="sm" variant="ghost" icon={<X size={15} aria-hidden />} disabled={!writable || busy} onClick={() => act('remove')} aria-label={`Bỏ khỏi ôn tập: ${note.title}`}>
          Bỏ khỏi ôn tập
        </Button>
      </div>
    </li>
  )
}
