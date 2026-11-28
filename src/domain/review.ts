import { parseCards, type Card } from './cards'
import { addDays } from './dates'
import { isAlive } from './trash'
import type { AppData, CardState, ID, LocalDate, Note, ReviewState } from './types'

/** Khoảng cách ôn theo bậc 1..5 (ngày). */
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30] as const
export const MAX_STEP = REVIEW_INTERVALS.length

export type ReviewOutcome = 'remembered' | 'forgot'

/** Lần đầu vào hàng ôn: đến hạn ngay hôm nay. */
export function startReview(today: LocalDate): ReviewState {
  return { step: 1, dueOn: today, lastReviewedOn: null }
}

/**
 * Sau một lần ôn: "Nhớ rồi" lên một bậc (tối đa bậc 5), "Chưa nhớ" về bậc 1.
 * Lịch kế tiếp = hôm nay + khoảng của bậc mới. Ví dụ bậc 1 → nhớ → bậc 2 → 3 ngày sau.
 */
export function scheduleNext(current: { step: number } | null, outcome: ReviewOutcome, today: LocalDate): ReviewState {
  const from = current?.step ?? 0
  const step = outcome === 'remembered' ? Math.min(from + 1, MAX_STEP) : 1
  return { step, dueOn: addDays(today, REVIEW_INTERVALS[step - 1]), lastReviewedOn: today }
}

export function isDue(dueOn: LocalDate, today: LocalDate): boolean {
  return dueOn <= today
}

/** Ghi chú thật, còn dùng, đang trong hàng ôn và đến hạn — hạn sớm nhất trước. */
export function dueNotes(data: AppData, today: LocalDate): Note[] {
  return data.notes
    .filter((n) => !n.isSample && isAlive(n) && n.review !== null && isDue(n.review.dueOn, today))
    .sort((a, b) => (a.review!.dueOn < b.review!.dueOn ? -1 : a.review!.dueOn > b.review!.dueOn ? 1 : 0))
}

export interface DueCard extends Card {
  noteTitle: string
  state: CardState | null
}

/** Mọi thẻ của ghi chú thật, còn dùng (không gồm nhật ký mẫu/minh họa). */
export function allCards(data: AppData): Array<Card & { noteTitle: string }> {
  return data.notes
    .filter((n) => !n.isSample && isAlive(n))
    .flatMap((n) => parseCards(n.id, n.body).map((c) => ({ ...c, noteTitle: n.title })))
}

/** Thẻ đến hạn: thẻ mới (chưa ôn lần nào) hoặc lịch đã tới. */
export function dueCards(data: AppData, today: LocalDate): DueCard[] {
  const states = new Map(data.cards.map((c) => [c.id, c]))
  return allCards(data)
    .map((card) => ({ ...card, state: states.get(card.id) ?? null }))
    .filter((card) => card.state === null || isDue(card.state.dueOn, today))
}

/** Ngày đến hạn gần nhất sau hôm nay (để báo "lần ôn tiếp theo"). */
export function nextDueDate(data: AppData, today: LocalDate): LocalDate | null {
  const dates: LocalDate[] = []
  for (const n of data.notes) if (!n.isSample && isAlive(n) && n.review && n.review.dueOn > today) dates.push(n.review.dueOn)
  const live = new Set(allCards(data).map((c) => c.id))
  for (const c of data.cards) if (live.has(c.id) && c.dueOn > today) dates.push(c.dueOn)
  return dates.sort()[0] ?? null
}

export interface OpenQuestion {
  noteId: ID
  noteTitle: string
  text: string
}

/**
 * Câu hỏi còn mở: các dòng gạch đầu trong mục "Điều còn thắc mắc" (hoặc "Câu hỏi…"),
 * cộng các mục checklist CHƯA tick có dấu "?". Chỉ ghi chú thật, còn dùng.
 */
export function openQuestions(notes: Note[]): OpenQuestion[] {
  const out: OpenQuestion[] = []
  for (const note of notes) {
    if (note.isSample || !isAlive(note)) continue
    let inSection = false
    let inCode = false
    for (const line of note.body.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) inCode = !inCode
      if (inCode) continue
      const heading = /^#{1,6}\s+(.*)$/.exec(line)
      if (heading) {
        inSection = /thắc mắc|câu hỏi còn|chưa hiểu/i.test(heading[1])
        continue
      }
      const unchecked = /^\s*[-*+]\s+\[ \]\s+(.+\?)\s*$/.exec(line)
      if (unchecked) {
        out.push({ noteId: note.id, noteTitle: note.title, text: unchecked[1].trim() })
        continue
      }
      const bullet = /^\s*[-*+]\s+(?!\[[ xX]\])(.+?)\s*$/.exec(line)
      if (inSection && bullet && bullet[1].trim()) out.push({ noteId: note.id, noteTitle: note.title, text: bullet[1].trim() })
    }
  }
  return out
}

/**
 * Hàng ôn đi cùng trạng thái "Cần ôn lại" (dùng khi lưu ghi chú): chọn "Cần ôn lại" mà chưa có lịch → vào hàng ôn,
 * đến hạn hôm nay; chuyển sang trạng thái khác → ra khỏi hàng ôn; vẫn "Cần ôn lại" thì giữ lịch đang có.
 */
export function reviewForStatus(status: Note['status'], current: ReviewState | null, today: LocalDate): ReviewState | null {
  if (status !== 'review') return null
  return current ?? startReview(today)
}
