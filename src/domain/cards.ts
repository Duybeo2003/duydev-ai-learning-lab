import { contentHash } from './hash'
import type { ID } from './types'

/** Một thẻ hỏi–đáp lấy từ dòng `Câu hỏi :: Trả lời` trong ghi chú. */
export interface Card {
  id: ID
  noteId: ID
  question: string
  answer: string
}

/** Đầu dòng danh sách ("- ", "* ", "+ ", "1. ") và ô checklist ("[ ] ", "[x] ") không thuộc câu hỏi. */
const LIST_PREFIX = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\[[ xX]\]\s+)?/
const SEPARATOR = /\s+::\s+/

/**
 * Tách thẻ từ thân bài: mỗi dòng "Câu hỏi :: Trả lời" (có thể bắt đầu bằng "- ", "1. " hoặc ô checklist) là một thẻ.
 * Bỏ qua: dòng trong khối code ```, dòng tiêu đề (#), dấu "::" nằm trong code `…` (vd. `x :: Int`)
 * và dòng mẫu "Câu hỏi :: Trả lời".
 * Mã thẻ = hash(id ghi chú + câu hỏi đã chuẩn hóa) → sửa câu hỏi thì thành thẻ mới; sửa câu trả lời thì giữ lịch ôn.
 */
export function parseCards(noteId: ID, body: string): Card[] {
  const cards: Card[] = []
  const seen = new Set<ID>()
  let inCode = false
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode
      continue
    }
    if (inCode || /^\s*#{1,6}\s/.test(line)) continue
    // Che phần code trong dòng (giữ nguyên độ dài) để "::" bên trong `…` không bị coi là dấu tách.
    const masked = line.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length))
    const sep = SEPARATOR.exec(masked)
    if (!sep) continue
    const question = line.slice(0, sep.index).replace(LIST_PREFIX, '').trim()
    const answer = line.slice(sep.index + sep[0].length).trim()
    if (!question || !answer) continue
    if (question === 'Câu hỏi' && answer === 'Trả lời') continue
    const id = contentHash(`${noteId}\n${question.replace(/\s+/g, ' ').toLowerCase()}`)
    if (seen.has(id)) continue
    seen.add(id)
    cards.push({ id, noteId, question, answer })
  }
  return cards
}
