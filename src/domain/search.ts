import type { ID, Note, NoteKind, NoteStatus, Skill, SkillStatus, Workflow, WorkflowStatus } from './types'

/** Bỏ dấu tiếng Việt để tìm "hoc" khớp "học", "duong" khớp "đường". */
export function normalizeVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

export function tokenize(query: string): string[] {
  return normalizeVi(query).split(/\s+/).filter(Boolean)
}

/** Mọi từ khóa phải xuất hiện (AND). Truyền haystack đã chuẩn hóa để nhanh hơn. */
export function matchesTokens(normalizedHaystack: string, tokens: string[]): boolean {
  return tokens.every((token) => normalizedHaystack.includes(token))
}

export function noteSearchText(note: Note): string {
  return normalizeVi(
    [
      note.title,
      note.body,
      note.tags.join(' '),
      note.sources.join(' '),
    ].join('\n'),
  )
}

export function skillSearchText(skill: Skill): string {
  return normalizeVi(
    [
      skill.name,
      skill.identifier,
      skill.description,
      skill.purpose,
      skill.whenToUse,
      skill.instructions,
      skill.platforms.join(' '),
    ].join('\n'),
  )
}

export function workflowSearchText(workflow: Workflow): string {
  return normalizeVi(
    [
      workflow.name,
      workflow.problem,
      workflow.trigger,
      workflow.input,
      workflow.output,
      workflow.tools.join(' '),
      ...workflow.steps.map((s) => `${s.title} ${s.description} ${s.prompt} ${s.tool}`),
    ].join('\n'),
  )
}

/** topicId: '' = tất cả, 'none' = chưa phân loại, còn lại là id chủ đề. */
/** study = ngày học (mặc định), updated = sửa gần nhất, created = tạo gần nhất, title = tên A–Z. Ghi chú ghim luôn ở đầu. */
export type NoteSort = 'study' | 'updated' | 'created' | 'title'
export const NOTE_SORTS: Array<{ value: NoteSort; label: string }> = [
  { value: 'study', label: 'Ngày học mới nhất' },
  { value: 'updated', label: 'Sửa gần nhất' },
  { value: 'created', label: 'Tạo gần nhất' },
  { value: 'title', label: 'Tên A–Z' },
]

export interface NoteFilters {
  q: string
  topicId: string
  tag: string
  status: '' | NoteStatus
  /** '' = mọi loại, 'note' = ghi chú thường, 'journal' = nhật ký. */
  kind: '' | NoteKind
  pinnedOnly: boolean
  favoritesOnly: boolean
  sort: NoteSort
}

export const EMPTY_NOTE_FILTERS: NoteFilters = { q: '', topicId: '', tag: '', status: '', kind: '', pinnedOnly: false, favoritesOnly: false, sort: 'study' }

function matchTopic(topicId: ID | null, filter: string): boolean {
  if (!filter) return true
  if (filter === 'none') return topicId === null
  return topicId === filter
}

const desc = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0)

export function sortNotes(notes: Note[], sort: NoteSort = 'study'): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    switch (sort) {
      case 'updated':
        return desc(a.updatedAt, b.updatedAt)
      case 'created':
        return desc(a.createdAt, b.createdAt)
      case 'title':
        return a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' })
      case 'study':
        if (a.studyDate !== b.studyDate) return a.studyDate < b.studyDate ? 1 : -1
        return desc(a.updatedAt, b.updatedAt)
    }
  })
}

export function filterNotes(notes: Note[], filters: NoteFilters): Note[] {
  const tokens = tokenize(filters.q)
  const tag = normalizeVi(filters.tag.trim())
  const result = notes.filter((note) => {
    if (note.deletedAt !== null) return false
    if (!matchTopic(note.topicId, filters.topicId)) return false
    if (filters.status && note.status !== filters.status) return false
    if (filters.kind && note.kind !== filters.kind) return false
    if (filters.pinnedOnly && !note.pinned) return false
    if (filters.favoritesOnly && !note.favorite) return false
    if (tag && !note.tags.some((t) => normalizeVi(t) === tag)) return false
    return tokens.length === 0 || matchesTokens(noteSearchText(note), tokens)
  })
  return sortNotes(result, filters.sort)
}

export function isNoteFilterActive(filters: NoteFilters): boolean {
  return Boolean(filters.q.trim() || filters.topicId || filters.tag || filters.status || filters.kind || filters.pinnedOnly || filters.favoritesOnly)
}

/** Danh sách thẻ (không phân biệt hoa thường), kèm số bài. */
export function collectTags(notes: Note[]): Array<{ tag: string; count: number }> {
  const map = new Map<string, { tag: string; count: number }>()
  for (const note of notes) {
    if (note.deletedAt !== null) continue
    for (const tag of note.tags) {
      const key = normalizeVi(tag)
      const entry = map.get(key)
      if (entry) entry.count += 1
      else map.set(key, { tag, count: 1 })
    }
  }
  return [...map.values()].sort((a, b) => a.tag.localeCompare(b.tag, 'vi'))
}

export interface SkillFilters {
  q: string
  status: '' | SkillStatus
  platform: string
  topicId: string
}

export const EMPTY_SKILL_FILTERS: SkillFilters = { q: '', status: '', platform: '', topicId: '' }

export function filterSkills(skills: Skill[], filters: SkillFilters): Skill[] {
  const tokens = tokenize(filters.q)
  const platform = normalizeVi(filters.platform.trim())
  return skills
    .filter((skill) => {
      if (skill.deletedAt !== null) return false
      if (filters.status && skill.status !== filters.status) return false
      if (!matchTopic(skill.topicId, filters.topicId)) return false
      if (platform && !skill.platforms.some((p) => normalizeVi(p) === platform)) return false
      return tokens.length === 0 || matchesTokens(skillSearchText(skill), tokens)
    })
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
}

export function isSkillFilterActive(filters: SkillFilters): boolean {
  return Boolean(filters.q.trim() || filters.status || filters.platform || filters.topicId)
}

export function collectPlatforms(skills: Skill[]): string[] {
  const map = new Map<string, string>()
  for (const skill of skills) {
    if (skill.deletedAt !== null) continue
    for (const p of skill.platforms) {
      const key = normalizeVi(p)
      if (!map.has(key)) map.set(key, p)
    }
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'vi'))
}

export interface WorkflowFilters {
  q: string
  status: '' | WorkflowStatus
}

export const EMPTY_WORKFLOW_FILTERS: WorkflowFilters = { q: '', status: '' }

export function filterWorkflows(workflows: Workflow[], filters: WorkflowFilters): Workflow[] {
  const tokens = tokenize(filters.q)
  return workflows
    .filter((wf) => {
      if (wf.deletedAt !== null) return false
      if (filters.status && wf.status !== filters.status) return false
      return tokens.length === 0 || matchesTokens(workflowSearchText(wf), tokens)
    })
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
}
