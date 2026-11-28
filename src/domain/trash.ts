import type { AppData, ID, ISODateTime, TrashCollection } from './types'

/** Mục còn dùng (không nằm trong thùng rác). */
export function isAlive(item: { deletedAt: ISODateTime | null }): boolean {
  return item.deletedAt === null
}

export function alive<T extends { deletedAt: ISODateTime | null }>(items: T[]): T[] {
  return items.filter(isAlive)
}

export interface TrashEntry {
  collection: TrashCollection
  id: ID
  title: string
  deletedAt: ISODateTime
  isSample: boolean
}

export const TRASH_LABEL: Record<TrashCollection, string> = {
  notes: 'Ghi chú',
  resources: 'Tài liệu',
  skills: 'Skill',
  workflows: 'Workflow',
}

/** Mọi mục trong thùng rác, mới xóa nhất lên đầu. */
export function trashEntries(data: AppData): TrashEntry[] {
  const entries: TrashEntry[] = []
  const push = (collection: TrashCollection, id: ID, title: string, deletedAt: ISODateTime | null, isSample: boolean) => {
    if (deletedAt !== null) entries.push({ collection, id, title, deletedAt, isSample })
  }
  for (const n of data.notes) push('notes', n.id, n.title, n.deletedAt, n.isSample)
  for (const r of data.resources) push('resources', r.id, r.title, r.deletedAt, r.isSample)
  for (const s of data.skills) push('skills', s.id, s.name, s.deletedAt, s.isSample)
  for (const w of data.workflows) push('workflows', w.id, w.name, w.deletedAt, w.isSample)
  return entries.sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : a.deletedAt > b.deletedAt ? -1 : 0))
}

/** Liên kết sẽ bị gỡ khi xóa vĩnh viễn — để hộp thoại xác nhận nêu rõ. */
export function purgeImpact(data: AppData, collection: TrashCollection, id: ID): { noteLinks: number; stepLinks: number; cards: number } {
  if (collection === 'skills') {
    return {
      noteLinks: data.notes.filter((n) => n.skillIds.includes(id)).length,
      stepLinks: data.workflows.reduce((sum, w) => sum + w.steps.filter((s) => s.skillIds.includes(id)).length, 0),
      cards: 0,
    }
  }
  if (collection === 'notes') return { noteLinks: 0, stepLinks: 0, cards: data.cards.filter((c) => c.noteId === id).length }
  return { noteLinks: 0, stepLinks: 0, cards: 0 }
}
