import { normalizeVi, matchesTokens, tokenize } from './search'
import { NOTE_TEMPLATES } from './templates'
import type { AppData, ID, ISODateTime, Note, Resource, ResourceKind, ResourceStatus } from './types'

/** Thư viện tài liệu (M4): nhãn, lọc, ghi chú từ tài liệu. Ứng dụng không tự tải gì từ URL. */
export const RESOURCE_KIND: Record<ResourceKind, string> = {
  article: 'Bài viết',
  video: 'Video',
  course: 'Khóa học',
  book: 'Sách',
  docs: 'Tài liệu kỹ thuật',
  other: 'Khác',
}

export const RESOURCE_STATUS: Record<ResourceStatus, { label: string; tone: 'slate' | 'blue' | 'green' }> = {
  to_read: { label: 'Sẽ đọc', tone: 'slate' },
  reading: { label: 'Đang đọc', tone: 'blue' },
  done: { label: 'Xong', tone: 'green' },
}

export interface ResourceFilters {
  q: string
  status: '' | ResourceStatus
  kind: '' | ResourceKind
  /** '' = mọi chủ đề, 'none' = chưa phân loại. */
  topicId: string
}

export const EMPTY_RESOURCE_FILTERS: ResourceFilters = { q: '', status: '', kind: '', topicId: '' }

export function resourceSearchText(r: Resource): string {
  return normalizeVi([r.title, r.url, r.notes, ...r.highlights].join('\n'))
}

const STATUS_ORDER: Record<ResourceStatus, number> = { reading: 0, to_read: 1, done: 2 }

/** Tài liệu còn dùng, khớp bộ lọc; "Đang đọc" trước, rồi "Sẽ đọc", rồi "Xong"; trong nhóm: sửa gần nhất trước. */
export function filterResources(resources: Resource[], f: ResourceFilters): Resource[] {
  const tokens = tokenize(f.q)
  return resources
    .filter((r) => {
      if (r.deletedAt !== null) return false
      if (f.status && r.status !== f.status) return false
      if (f.kind && r.kind !== f.kind) return false
      if (f.topicId === 'none' ? r.topicId !== null : f.topicId && r.topicId !== f.topicId) return false
      return tokens.length === 0 || matchesTokens(resourceSearchText(r), tokens)
    })
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
}

/** Ghi chú (còn dùng) có nguồn là URL của tài liệu. */
export function notesFromResource(notes: Note[], resource: Resource): Note[] {
  if (!resource.url) return []
  return notes.filter((n) => n.deletedAt === null && n.sources.includes(resource.url))
}

/**
 * Bản nháp "Tóm tắt tài liệu" từ một tài liệu: tiêu đề, nguồn, chủ đề, mẫu Tóm tắt; đoạn trích đã lưu được chép vào
 * mục trích dẫn. Chỉ là khung để người dùng tự viết — không có nội dung do máy tạo.
 */
export function noteDraftFromResource(resource: Resource): Pick<Note, 'title' | 'topicId' | 'sources' | 'body' | 'tags'> {
  const template = NOTE_TEMPLATES.find((t) => t.id === 'summary')?.body ?? ''
  const quotes = resource.highlights.length > 0 ? `\n\n## Đoạn trích đã lưu\n\n${resource.highlights.map((h) => `> ${h.replace(/\n/g, '\n> ')}`).join('\n\n')}` : ''
  return {
    title: `Tóm tắt: ${resource.title}`,
    topicId: resource.topicId,
    sources: resource.url ? [resource.url] : [],
    body: `${template}${quotes}`,
    tags: [],
  }
}

/** Đếm cho tiêu đề trang: chỉ tài liệu thật, còn dùng. */
export function libraryCounts(data: AppData): Record<ResourceStatus, number> {
  const counts: Record<ResourceStatus, number> = { to_read: 0, reading: 0, done: 0 }
  for (const r of data.resources) if (r.deletedAt === null && !r.isSample) counts[r.status] += 1
  return counts
}

// ---------------- Nhắc sao lưu ----------------

const DAY_MS = 86_400_000
export const BACKUP_REMINDER_DAYS = 7

export interface BackupReminder {
  show: boolean
  /** Lần sao lưu gần nhất (thủ công hoặc tự động); null = chưa từng. */
  lastAt: ISODateTime | null
  days: number | null
}

/**
 * Nhắc sao lưu chỉ khi: có dữ liệu thật (không tính mẫu) VÀ dữ liệu đã đổi kể từ lần sao lưu gần nhất VÀ
 * lần sao lưu đó (hoặc, nếu chưa từng, dữ liệu thật đầu tiên) đã quá 7 ngày.
 * autoBackup: lần tự sao lưu vào file thành công gần nhất trên thiết bị này (revision đã ghi).
 */
export function backupReminder(data: AppData, nowMs: number, autoBackup: { at: ISODateTime; revision: number } | null): BackupReminder {
  const manual = data.meta.lastBackupAt ? { at: data.meta.lastBackupAt, revision: data.meta.lastBackupRevision ?? 0 } : null
  const latest = [manual, autoBackup].filter((b): b is { at: ISODateTime; revision: number } => b !== null).sort((a, b) => (a.at < b.at ? 1 : -1))[0] ?? null
  const realDates = [
    ...data.notes.filter((n) => !n.isSample).map((n) => n.createdAt),
    ...data.skills.filter((s) => !s.isSample).map((s) => s.createdAt),
    ...data.workflows.filter((w) => !w.isSample).map((w) => w.createdAt),
    ...data.resources.filter((r) => !r.isSample).map((r) => r.createdAt),
    ...data.sessions.map((s) => s.createdAt),
  ].sort()
  if (realDates.length === 0) return { show: false, lastAt: latest?.at ?? null, days: null }
  const since = latest ? latest.at : realDates[0]
  const days = Math.floor((nowMs - Date.parse(since)) / DAY_MS)
  const changed = latest === null || data.meta.revision > latest.revision
  return { show: changed && days >= BACKUP_REMINDER_DAYS, lastAt: latest?.at ?? null, days: latest ? days : null }
}

// ---------------- Ảnh trong ghi chú ----------------

/** Ảnh lưu trong kho được nhúng bằng `![mô tả](asset:<id>)`. */
export const ASSET_SCHEME = 'asset:'
const ASSET_ID = /^[A-Za-z0-9_-]{1,128}$/
/**
 * Mọi cách Markdown trỏ tới ảnh trong kho: `![a](asset:id)`, có chú thích `![a](asset:id "Hình 1")`, ngoặc nhọn
 * `![a](<asset:id>)`, và định nghĩa kiểu tham chiếu `[img]: asset:id`. Nhóm 1 = phần đứng trước, nhóm 2 = id.
 */
const ASSET_REF = /(\]\(\s*<?|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*<?)asset:([A-Za-z0-9_-]{1,128})(?=[>)\s"']|$)/gm

export function assetIdOf(src: string): ID | null {
  if (!src.startsWith(ASSET_SCHEME)) return null
  const id = src.slice(ASSET_SCHEME.length)
  return ASSET_ID.test(id) ? id : null
}

/** Id ảnh được nhắc tới trong thân bài. */
export function assetIdsIn(body: string): ID[] {
  return [...new Set([...body.matchAll(ASSET_REF)].map((m) => m[2]))]
}

/** Id ảnh được mọi ghi chú (kể cả trong thùng rác, để khôi phục nguyên vẹn) nhắc tới. */
export function referencedAssetIds(notes: Note[]): ID[] {
  return [...new Set(notes.flatMap((n) => assetIdsIn(n.body)))]
}

/** Thay `asset:<id>` bằng đường dẫn tương đối tới file ảnh khi xuất Markdown. */
export function rewriteAssetLinks(body: string, pathOf: (id: ID) => string | null): string {
  return body.replace(ASSET_REF, (whole, prefix: string, id: string) => {
    const path = pathOf(id)
    return path ? `${prefix}${path}` : whole
  })
}
