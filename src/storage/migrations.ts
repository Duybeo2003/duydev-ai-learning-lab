import type { AppData, ISODateTime, LocalDate, Note } from '../domain/types'
import {
  AppDataSchema,
  AppDataV1Schema,
  AppDataV2Schema,
  formatIssues,
  type AppDataV1,
  type AppDataV2,
  type NoteV2,
} from './schema'

export const CURRENT_SCHEMA_VERSION = 3

export type ParseResult =
  | { ok: true; data: AppData; fromVersion: number }
  | { ok: false; kind: 'invalid'; errors: string[] }
  | { ok: false; kind: 'newer'; version: number; errors: string[] }

/** Ngày địa phương của một thời điểm ISO (theo múi giờ của máy). */
export function localDateOf(iso: ISODateTime): LocalDate {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** v1 → v2: chỉ THÊM trường mới với giá trị rỗng; mọi trường khác giữ nguyên. */
export function migrateV1ToV2(v1: AppDataV1, now: ISODateTime): AppDataV2 {
  return {
    schemaVersion: 2,
    meta: { revision: 0, savedAt: now },
    topics: v1.topics.map((t) => ({ ...t, resources: [] })),
    notes: v1.notes.map((n) => ({ ...n, skillIds: [] })),
    skills: [],
    workflows: v1.workflows.map((w) => ({ ...w, steps: w.steps.map((s) => ({ ...s, skillIds: [] })) })),
    activity: v1.activity,
  }
}

/** 6 trường nội dung của bài học v2, theo thứ tự và tiêu đề hiển thị cũ. */
export const V2_NOTE_SECTIONS: Array<{ key: keyof Pick<NoteV2, 'content' | 'examples' | 'understood' | 'questions' | 'practice' | 'nextSteps'>; heading: string }> = [
  { key: 'content', heading: 'Nội dung kiến thức' },
  { key: 'examples', heading: 'Ví dụ hoặc đoạn mã' },
  { key: 'understood', heading: 'Điều tôi đã hiểu' },
  { key: 'questions', heading: 'Điều còn thắc mắc' },
  { key: 'practice', heading: 'Bài thực hành và kết quả' },
  { key: 'nextSteps', heading: 'Việc cần làm tiếp theo' },
]

/**
 * Ghép 6 trường của v2 thành một thân bài Markdown: mỗi trường có nội dung thành một mục "## Tiêu đề".
 * Nội dung từng trường được giữ NGUYÊN VĂN (không cắt, không sửa); trường trống bị bỏ.
 */
export function composeV2NoteBody(note: Pick<NoteV2, 'content' | 'examples' | 'understood' | 'questions' | 'practice' | 'nextSteps'>): string {
  return V2_NOTE_SECTIONS.filter(({ key }) => note[key].trim() !== '')
    .map(({ key, heading }) => `## ${heading}\n\n${note[key]}`)
    .join('\n\n')
}

/** v2 → v3: ghép thân bài, thêm trường mới với giá trị rỗng; bài "Cần ôn lại" vào hàng ôn từ hôm nay. */
export function migrateV2ToV3(v2: AppDataV2, today: LocalDate): AppData {
  return {
    schemaVersion: 3,
    meta: { revision: v2.meta.revision, savedAt: v2.meta.savedAt, lastBackupAt: null, lastBackupRevision: null },
    topics: v2.topics.map((t) => ({ ...t, goal: '', tasks: [] })),
    notes: v2.notes.map((n): Note => {
      const { content: _c, examples: _e, understood: _u, questions: _q, practice: _p, nextSteps: _n, ...rest } = n
      return {
        ...rest,
        kind: 'note',
        journalDate: null,
        body: composeV2NoteBody(n),
        favorite: false,
        review: n.status === 'review' ? { step: 1, dueOn: today, lastReviewedOn: null } : null,
        deletedAt: null,
      }
    }),
    skills: v2.skills.map((s) => ({ ...s, deletedAt: null })),
    workflows: v2.workflows.map((w) => ({ ...w, deletedAt: null })),
    resources: [],
    sessions: [],
    cards: [],
    activity: v2.activity,
  }
}

function validated(data: AppData, fromVersion: number): ParseResult {
  const parsed = AppDataSchema.safeParse(data)
  return parsed.success
    ? { ok: true, data: parsed.data as AppData, fromVersion }
    : { ok: false, kind: 'invalid', errors: formatIssues(parsed.error) }
}

/** Đọc dữ liệu (đã JSON.parse) ở bất kỳ phiên bản đã biết, trả về v3 hợp lệ. */
export function parseAppData(raw: unknown, now: ISODateTime, today: LocalDate = localDateOf(now)): ParseResult {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, kind: 'invalid', errors: ['Dữ liệu không phải một đối tượng JSON'] }
  }
  const version = (raw as { schemaVersion?: unknown }).schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    return { ok: false, kind: 'invalid', errors: ['Thiếu schemaVersion'] }
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      kind: 'newer',
      version,
      errors: [`Dữ liệu thuộc phiên bản ${version}, mới hơn phiên bản ứng dụng hỗ trợ (${CURRENT_SCHEMA_VERSION})`],
    }
  }
  if (version === 3) return validated(raw as AppData, 3)
  if (version === 2) {
    const v2 = AppDataV2Schema.safeParse(raw)
    if (!v2.success) return { ok: false, kind: 'invalid', errors: formatIssues(v2.error) }
    return validated(migrateV2ToV3(v2.data, today), 2)
  }
  if (version === 1) {
    const v1 = AppDataV1Schema.safeParse(raw)
    if (!v1.success) return { ok: false, kind: 'invalid', errors: formatIssues(v1.error) }
    const v2 = AppDataV2Schema.safeParse(migrateV1ToV2(v1.data, now))
    if (!v2.success) return { ok: false, kind: 'invalid', errors: formatIssues(v2.error) }
    return validated(migrateV2ToV3(v2.data, today), 1)
  }
  return { ok: false, kind: 'invalid', errors: [`Phiên bản dữ liệu không xác định: ${version}`] }
}
