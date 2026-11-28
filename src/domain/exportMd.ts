import { normalizeVi } from './search'
import { isAlive } from './trash'
import type { Note, Topic } from './types'

/** Tên file an toàn từ tiêu đề: bỏ dấu, chữ thường, chỉ chữ-số-gạch nối, tối đa 60 ký tự. */
export function slugify(title: string): string {
  const slug = normalizeVi(title)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
  return slug || 'ghi-chu'
}

/** Giá trị YAML an toàn: luôn đặt trong nháy kép, thoát \ và ". */
function yaml(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`
}

/**
 * Một ghi chú → file Markdown có frontmatter (dùng được trong Obsidian và các trình soạn Markdown khác).
 * Thân bài giữ nguyên văn.
 */
export function noteToMarkdown(note: Note, topic: Topic | null): string {
  const lines = ['---', `title: ${yaml(note.title)}`]
  if (topic) lines.push(`topic: ${yaml(topic.title)}`)
  lines.push(`date: ${note.studyDate}`, `status: ${note.status}`)
  if (note.tags.length > 0) lines.push(`tags: [${note.tags.map(yaml).join(', ')}]`)
  if (note.sources.length > 0) lines.push('sources:', ...note.sources.map((s) => `  - ${yaml(s)}`))
  lines.push(`created: ${note.createdAt}`, `updated: ${note.updatedAt}`, '---', '', `# ${note.title}`, '')
  return `${lines.join('\n')}${note.body}\n`
}

export function noteFileName(note: Note): string {
  return `${slugify(note.title)}.md`
}

/** Toàn bộ ghi chú còn dùng (không gồm thùng rác) → { đường dẫn trong zip: nội dung }. Trùng tên thì thêm 8 ký tự đầu của id. */
/** transformBody: đổi thân bài trước khi xuất (vd. link ảnh asset:<id> → đường dẫn file ảnh trong zip). */
export function notesToFiles(notes: Note[], topics: Topic[], transformBody: (body: string) => string = (b) => b): Record<string, string> {
  const topicById = new Map(topics.map((t) => [t.id, t]))
  const files: Record<string, string> = {}
  for (const note of notes.filter(isAlive)) {
    const folder = note.kind === 'journal' ? 'nhat-ky' : note.topicId && topicById.has(note.topicId) ? slugify(topicById.get(note.topicId)!.title) : 'chua-phan-loai'
    let path = `${folder}/${noteFileName(note)}`
    if (files[path] !== undefined) path = `${folder}/${slugify(note.title)}-${note.id.slice(0, 8)}.md`
    files[path] = noteToMarkdown({ ...note, body: transformBody(note.body) }, note.topicId ? (topicById.get(note.topicId) ?? null) : null)
  }
  return files
}
