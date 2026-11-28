import { isAlive } from './trash'
import type { ID, Note } from './types'

const NOTE_LINK = /\]\(#\/notes\/([A-Za-z0-9_-]+)\)/g

/** Id các ghi chú mà thân bài liên kết tới (link Markdown dạng [..](#/notes/<id>)), không trùng. */
export function linkedNoteIds(body: string): ID[] {
  const ids = new Set<ID>()
  for (const match of body.matchAll(NOTE_LINK)) ids.add(match[1])
  return [...ids]
}

/** Ghi chú (còn dùng, không phải chính nó) có liên kết tới ghi chú `id` — mới sửa lên đầu. */
export function backlinks(notes: Note[], id: ID): Note[] {
  return notes
    .filter((n) => n.id !== id && isAlive(n) && linkedNoteIds(n.body).includes(id))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
}
