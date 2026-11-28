import type { AppData, AppMeta, BackupFile, CollectionName, ID, ISODateTime, LocalDate, StudySession } from '../domain/types'
import { MAX_ACTIVITY, REVIEW_DAYS_KEPT } from '../domain/types'
import { parseAppData } from './migrations'
import { BackupEnvelopeSchema, formatIssues } from './schema'

/** File sao lưu có thể chứa ảnh (base64) nên giới hạn lớn hơn thời chưa có ảnh (10 MB). */
export const MAX_IMPORT_BYTES = 100 * 1024 * 1024
export const MAX_IMPORT_LABEL = '100 MB'
/**
 * File lớn hơn MAX_IMPORT_BYTES (vd. bản sao lưu nhiều ảnh do chính ứng dụng tạo) vẫn đọc được nếu người dùng xác nhận,
 * tới giới hạn cứng này.
 */
export const HARD_IMPORT_BYTES = 1024 * 1024 * 1024

/** Bản sao lưu dữ liệu WEBSITE — không phải gói skill để cài vào Claude. */
export function createBackupFile(data: AppData, now: ISODateTime, assets?: Record<ID, string>): BackupFile {
  const file: BackupFile = { app: 'duy-dev-ai-learning-lab', kind: 'website-backup', schemaVersion: 3, exportedAt: now, data }
  if (assets && Object.keys(assets).length > 0) file.assets = assets
  return file
}

export function backupFileName(today: LocalDate): string {
  return `duydev-ai-lab-backup-${today}.json`
}

export interface Counts {
  topics: number
  notes: number
  skills: number
  workflows: number
  resources: number
  sessions: number
  cards: number
  activity: number
}

export function countData(data: AppData): Counts {
  return {
    topics: data.topics.length,
    notes: data.notes.length,
    skills: data.skills.length,
    workflows: data.workflows.length,
    resources: data.resources.length,
    sessions: data.sessions.length,
    cards: data.cards.length,
    activity: data.activity.length,
  }
}

export interface SanitizeReport {
  removedSkillLinks: number
  clearedTopicRefs: number
  /** Trạng thái thẻ ôn trỏ tới ghi chú không tồn tại. */
  removedCards: number
}

/** Gỡ liên kết tới skill/chủ đề/ghi chú không tồn tại (không đổi nội dung khác). */
export function sanitizeRefs(data: AppData): { data: AppData; report: SanitizeReport } {
  const topicIds = new Set(data.topics.map((t) => t.id))
  const skillIds = new Set(data.skills.map((s) => s.id))
  const noteIds = new Set(data.notes.map((n) => n.id))
  const report: SanitizeReport = { removedSkillLinks: 0, clearedTopicRefs: 0, removedCards: 0 }
  const fixTopic = (topicId: ID | null): ID | null => {
    if (topicId !== null && !topicIds.has(topicId)) {
      report.clearedTopicRefs += 1
      return null
    }
    return topicId
  }
  const fixSkills = (ids: ID[]): ID[] => {
    const kept = ids.filter((id) => skillIds.has(id))
    report.removedSkillLinks += ids.length - kept.length
    return kept.length === ids.length ? ids : kept
  }
  const next: AppData = {
    ...data,
    notes: data.notes.map((n) => {
      const topicId = fixTopic(n.topicId)
      const ids = fixSkills(n.skillIds)
      return topicId === n.topicId && ids === n.skillIds ? n : { ...n, topicId, skillIds: ids }
    }),
    skills: data.skills.map((s) => {
      const topicId = fixTopic(s.topicId)
      return topicId === s.topicId ? s : { ...s, topicId }
    }),
    workflows: data.workflows.map((w) => {
      const topicId = fixTopic(w.topicId)
      let changed = topicId !== w.topicId
      const steps = w.steps.map((step) => {
        const ids = fixSkills(step.skillIds)
        if (ids === step.skillIds) return step
        changed = true
        return { ...step, skillIds: ids }
      })
      return changed ? { ...w, topicId, steps } : w
    }),
    resources: data.resources.map((r) => {
      const topicId = fixTopic(r.topicId)
      return topicId === r.topicId ? r : { ...r, topicId }
    }),
    sessions: data.sessions.map((s) => {
      const topicId = fixTopic(s.topicId)
      return topicId === s.topicId ? s : { ...s, topicId }
    }),
    cards: data.cards.filter((card) => {
      const keep = noteIds.has(card.noteId)
      if (!keep) report.removedCards += 1
      return keep
    }),
  }
  return { data: next, report }
}

export type ImportParse =
  | {
      ok: true
      data: AppData
      fromVersion: number
      exportedAt: ISODateTime | null
      counts: Counts
      sanitized: SanitizeReport
      /** Ảnh kèm file (id → data URL); được ghi vào kho trước dữ liệu khi xác nhận nhập. */
      assets: Record<ID, string>
    }
  | { ok: false; errors: string[] }

/** Đọc file nhập: JSON hợp lệ → đúng định dạng sao lưu → chuyển đổi nếu là v1 → kiểm tra schema v2. */
export function parseImportText(text: string, now: ISODateTime, maxBytes = MAX_IMPORT_BYTES): ImportParse {
  const limitLabel = maxBytes === MAX_IMPORT_BYTES ? MAX_IMPORT_LABEL : `${Math.round(maxBytes / 1024 / 1024)} MB`
  // Mỗi ký tự chiếm 1–3 byte UTF-8 (≤ 4 với cặp surrogate = 2 ký tự): chỉ đếm byte khi cần.
  if (text.length * 3 > maxBytes && new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, errors: [`File lớn hơn ${limitLabel}.`] }
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    return { ok: false, errors: [`File không phải JSON hợp lệ: ${error instanceof Error ? error.message : String(error)}`] }
  }
  let payload: unknown = json
  let exportedAt: ISODateTime | null = null
  let assets: Record<ID, string> = {}
  if (json !== null && typeof json === 'object' && !Array.isArray(json) && 'app' in json) {
    const envelope = BackupEnvelopeSchema.safeParse(json)
    if (!envelope.success) return { ok: false, errors: formatIssues(envelope.error) }
    payload = envelope.data.data
    exportedAt = envelope.data.exportedAt
    assets = envelope.data.assets ?? {}
  }
  const parsed = parseAppData(payload, now)
  if (!parsed.ok) return { ok: false, errors: parsed.errors }
  const { data, report } = sanitizeRefs(parsed.data)
  return { ok: true, data, fromVersion: parsed.fromVersion, exportedAt, counts: countData(data), sanitized: report, assets }
}

export interface MergeCounts {
  added: number
  updated: number
  unchanged: number
}

export interface MergeResult {
  data: AppData
  counts: Record<CollectionName, MergeCounts>
  activityAdded: number
  sanitized: SanitizeReport
}

function mergeCollection<T extends { id: ID; updatedAt: ISODateTime }>(
  current: T[],
  incoming: T[],
): { items: T[]; counts: MergeCounts } {
  const incomingById = new Map(incoming.map((item) => [item.id, item]))
  const currentIds = new Set(current.map((item) => item.id))
  const counts: MergeCounts = { added: 0, updated: 0, unchanged: 0 }
  const items = current.map((item) => {
    const other = incomingById.get(item.id)
    if (!other) return item
    if (Date.parse(other.updatedAt) > Date.parse(item.updatedAt)) {
      counts.updated += 1
      return other
    }
    counts.unchanged += 1
    return item
  })
  for (const other of incoming) {
    if (!currentIds.has(other.id)) {
      items.push(other)
      counts.added += 1
    }
  }
  return { items, counts }
}

/**
 * Hợp nhất theo id: mục có ở cả hai bên giữ bản updatedAt mới hơn (bằng nhau thì giữ bản hiện tại);
 * mục chỉ có trong file được thêm; chủ đề mới nối cuối lộ trình; nhật ký gộp theo id.
 * Hợp nhất không xóa mục nào.
 */
/**
 * Phiên "đang chạy" trong file sao lưu được bấm ở máy/lúc khác: không cho chạy tiếp ở đây (dừng nó sẽ ghi số phút
 * không có thật). Chỉ giữ phiên đang chạy trùng id với phiên đang chạy của kho hiện tại.
 */
export function dropForeignRunning(sessions: StudySession[], local: StudySession[]): StudySession[] {
  const localRunning = new Set(local.filter((s) => s.endedAt === null).map((s) => s.id))
  return sessions.filter((s) => s.endedAt !== null || localRunning.has(s.id))
}

/** Hợp nhất thống kê ôn theo ngày: lấy số lớn hơn của mỗi ngày (hai bản có thể cùng chứa một lần ôn). */
function mergeReviewCounts(current: AppMeta, incoming: AppMeta): AppMeta {
  if (!incoming.reviewsByDay) return current
  const counts = { ...current.reviewsByDay }
  for (const [day, n] of Object.entries(incoming.reviewsByDay)) counts[day] = Math.max(counts[day] ?? 0, n)
  const days = Object.keys(counts).sort()
  for (const day of days.slice(0, Math.max(0, days.length - REVIEW_DAYS_KEPT))) delete counts[day]
  return { ...current, reviewsByDay: counts }
}

export function mergeData(current: AppData, incoming: AppData): MergeResult {
  const topics = mergeCollection(current.topics, incoming.topics)
  const notes = mergeCollection(current.notes, incoming.notes)
  const skills = mergeCollection(current.skills, incoming.skills)
  const workflows = mergeCollection(current.workflows, incoming.workflows)
  const resources = mergeCollection(current.resources, incoming.resources)
  const sessions = mergeCollection(current.sessions, dropForeignRunning(incoming.sessions, current.sessions))
  const cards = mergeCollection(current.cards, incoming.cards)
  const activityIds = new Set(current.activity.map((a) => a.id))
  const newActivity = incoming.activity.filter((a) => !activityIds.has(a.id))
  const activity = [...current.activity, ...newActivity]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, MAX_ACTIVITY)
  const { data, report } = sanitizeRefs({
    ...current,
    meta: mergeReviewCounts(current.meta, incoming.meta),
    topics: topics.items,
    notes: notes.items,
    skills: skills.items,
    workflows: workflows.items,
    resources: resources.items,
    sessions: sessions.items,
    cards: cards.items,
    activity,
  })
  return {
    data,
    counts: {
      topics: topics.counts,
      notes: notes.counts,
      skills: skills.counts,
      workflows: workflows.counts,
      resources: resources.counts,
      sessions: sessions.counts,
      cards: cards.counts,
    },
    activityAdded: newActivity.length,
    sanitized: report,
  }
}
