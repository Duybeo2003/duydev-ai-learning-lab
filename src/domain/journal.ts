import { NOTE_TEMPLATES } from './templates'
import { newNote } from './factories'
import type { ISODateTime, LocalDate, Note } from './types'

/** Nhật ký (còn dùng, không phải mẫu) của một ngày; mỗi ngày nhiều nhất một bản. */
export function journalFor(notes: Note[], date: LocalDate): Note | null {
  return notes.find((n) => n.kind === 'journal' && !n.isSample && n.deletedAt === null && n.journalDate === date) ?? null
}

/** "Nhật ký 27/11/2026". */
export function journalTitle(date: LocalDate): string {
  const [y, m, d] = date.split('-')
  return `Nhật ký ${d}/${m}/${y}`
}

/** Nhật ký mới theo mẫu "Hôm nay học gì / Vướng ở đâu / Ngày mai" — chỉ tạo khi người dùng bấm. */
export function newJournal(date: LocalDate, now: ISODateTime): Note {
  const template = NOTE_TEMPLATES.find((t) => t.id === 'journal')
  return newNote(
    { title: journalTitle(date), kind: 'journal', journalDate: date, studyDate: date, body: template?.body ?? '', tags: ['nhật ký'] },
    now,
  )
}
