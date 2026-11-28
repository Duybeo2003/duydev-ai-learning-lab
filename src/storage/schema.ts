import { z } from 'zod'
import vi from 'zod/v4/locales/vi.js'
import { skillInvariantErrors } from '../domain/skillRules'
import type { AppData, Skill } from '../domain/types'

// Thông báo lỗi của zod bằng tiếng Việt.
z.config(vi())
// Không dùng new Function (JIT) để tương thích CSP script-src 'self' (không có 'unsafe-eval').
z.config({ jitless: true })

const MAX_SHORT = 300
const MAX_TEXT = 200_000
const MAX_ITEMS = 5_000

const id = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_-]+$/, 'ID chỉ gồm chữ, số, "-" hoặc "_"')
const isoDateTime = z
  .string()
  .max(40)
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Thời điểm không hợp lệ')
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD')
const shortText = z.string().max(MAX_SHORT)
const title = z.string().trim().min(1, 'Không được để trống').max(MAX_SHORT)
const longText = z.string().max(MAX_TEXT)
const lineList = z.array(z.string().max(2_000)).max(200)
const idList = z.array(id).max(200)
const outcome = z.enum(['success', 'partial', 'failed'])

/* ===================== v2 (chỉ dùng để đọc và chuyển đổi) ===================== */

const TopicV2Object = z.object({
  id,
  title,
  description: longText,
  status: z.enum(['not_started', 'in_progress', 'done']),
  nextAction: longText,
  resources: lineList,
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  completedAt: isoDateTime.optional(),
})

const NoteV2Object = z.object({
  id,
  title,
  topicId: id.nullable(),
  tags: z.array(shortText).max(100),
  studyDate: localDate,
  sources: lineList,
  content: longText,
  examples: longText,
  understood: longText,
  questions: longText,
  practice: longText,
  nextSteps: longText,
  skillIds: idList,
  status: z.enum(['draft', 'review', 'understood']),
  pinned: z.boolean(),
  isSample: z.boolean(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
})

const SkillExampleObject = z.object({ id, title: shortText, input: longText, expected: longText })
const SkillRevisionObject = z.object({
  id,
  label: shortText,
  hash: z.string().max(100),
  version: shortText,
  instructions: longText,
  savedAt: isoDateTime,
})
const SkillTestRunObject = z.object({
  id,
  revisionId: id,
  testedOn: localDate,
  skillVersion: shortText,
  environment: shortText,
  model: shortText,
  mode: z.enum(['with_skill', 'baseline']),
  exampleId: id.nullable(),
  input: longText,
  actualResult: longText,
  outcome,
  notes: longText,
})

const SkillV2Object = z.object({
  id,
  name: title,
  identifier: shortText,
  description: longText,
  purpose: longText,
  platforms: z.array(shortText).max(50),
  whenToUse: longText,
  instructions: longText,
  revisions: z.array(SkillRevisionObject).min(1).max(500),
  currentRevisionId: id,
  resources: lineList,
  examples: z.array(SkillExampleObject).max(200),
  testRuns: z.array(SkillTestRunObject).max(MAX_ITEMS),
  version: shortText,
  limitations: longText,
  improvements: longText,
  status: z.enum(['idea', 'drafting', 'testing', 'verified', 'needs_fix']),
  verifiedRunId: id.nullable(),
  previousVerification: z.object({ runId: id, revisionId: id, endedAt: isoDateTime }).nullable(),
  topicId: id.nullable(),
  isSample: z.boolean(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
})

const WorkflowStepObject = z.object({
  id,
  kind: z.enum(['action', 'ai', 'human_review', 'condition']),
  title,
  tool: shortText,
  description: longText,
  prompt: longText,
  condition: longText,
  ifTrue: longText,
  ifFalse: longText,
  onError: longText,
  skillIds: idList,
})
const WorkflowTestRunObject = z.object({
  id,
  ranOn: localDate,
  environment: shortText,
  input: longText,
  result: longText,
  outcome,
  notes: longText,
})

const WorkflowV2Object = z.object({
  id,
  name: title,
  problem: longText,
  status: z.enum(['idea', 'building', 'testing', 'active', 'needs_fix']),
  topicId: id.nullable(),
  tools: z.array(shortText).max(50),
  trigger: longText,
  input: longText,
  steps: z.array(WorkflowStepObject).max(200),
  output: longText,
  errorHandling: longText,
  testData: longText,
  testRuns: z.array(WorkflowTestRunObject).max(MAX_ITEMS),
  lessons: longText,
  isSample: z.boolean(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
})

const ACTIVITY_KINDS_V2 = [
  'note_created',
  'note_updated',
  'note_deleted',
  'topic_created',
  'topic_updated',
  'topic_status_changed',
  'topic_deleted',
  'skill_created',
  'skill_updated',
  'skill_status_changed',
  'skill_test_recorded',
  'skill_deleted',
  'workflow_created',
  'workflow_updated',
  'workflow_test_recorded',
  'workflow_deleted',
  'data_imported',
  'data_migrated',
] as const

const activityObject = <K extends readonly [string, ...string[]]>(kinds: K) =>
  z.object({
    id,
    at: isoDateTime,
    kind: z.enum(kinds),
    entityId: id.optional(),
    title: z.string().max(MAX_SHORT * 2),
    detail: z.string().max(2_000).optional(),
  })
const ActivityV2Object = activityObject(ACTIVITY_KINDS_V2)

function duplicateIds(items: Array<{ id: string }>): string[] {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const item of items) {
    if (seen.has(item.id)) dup.add(item.id)
    seen.add(item.id)
  }
  return [...dup]
}

type Refinable = {
  workflows: Array<{ steps: Array<{ id: string }>; testRuns: Array<{ id: string }> }>
  skills: unknown[]
} & Record<string, unknown>

/** Kiểm tra chung: id trùng trong từng loại, bước/lần chạy trùng, bất biến kiểm chứng skill. */
function refineCollections(data: Refinable, ctx: z.RefinementCtx, collections: readonly string[]) {
  for (const collection of collections) {
    for (const dup of duplicateIds(data[collection] as Array<{ id: string }>)) {
      ctx.addIssue({ code: 'custom', message: `ID bị trùng: ${dup}`, path: [collection] })
    }
  }
  data.workflows.forEach((wf, index) => {
    if (duplicateIds(wf.steps).length > 0)
      ctx.addIssue({ code: 'custom', message: 'Bước trong workflow bị trùng ID', path: ['workflows', index, 'steps'] })
    if (duplicateIds(wf.testRuns).length > 0)
      ctx.addIssue({ code: 'custom', message: 'Lần chạy bị trùng ID', path: ['workflows', index, 'testRuns'] })
  })
  data.skills.forEach((skill, index) => {
    for (const message of skillInvariantErrors(skill as Skill)) {
      ctx.addIssue({ code: 'custom', message, path: ['skills', index] })
    }
  })
}

const AppDataV2Object = z.object({
  schemaVersion: z.literal(2),
  meta: z.object({ revision: z.number().int().nonnegative(), savedAt: isoDateTime }),
  topics: z.array(TopicV2Object).max(MAX_ITEMS),
  notes: z.array(NoteV2Object).max(MAX_ITEMS),
  skills: z.array(SkillV2Object).max(MAX_ITEMS),
  workflows: z.array(WorkflowV2Object).max(MAX_ITEMS),
  activity: z.array(ActivityV2Object).max(MAX_ITEMS),
})
export const AppDataV2Schema = AppDataV2Object.superRefine((data, ctx) =>
  refineCollections(data as unknown as Refinable, ctx, ['topics', 'notes', 'skills', 'workflows', 'activity']),
)
export type AppDataV2 = z.infer<typeof AppDataV2Object>
export type NoteV2 = z.infer<typeof NoteV2Object>

/** Định dạng v1 (kế hoạch đầu, chưa có skills) — chỉ dùng để chuyển đổi. */
export const AppDataV1Schema = z.object({
  schemaVersion: z.literal(1),
  topics: z.array(TopicV2Object.omit({ resources: true })).max(MAX_ITEMS),
  notes: z.array(NoteV2Object.omit({ skillIds: true })).max(MAX_ITEMS),
  workflows: z
    .array(WorkflowV2Object.extend({ steps: z.array(WorkflowStepObject.omit({ skillIds: true })).max(200) }))
    .max(MAX_ITEMS),
  activity: z.array(ActivityV2Object).max(MAX_ITEMS).default([]),
})
export type AppDataV1 = z.infer<typeof AppDataV1Schema>

/* ===================== v3 (hiện tại) ===================== */

const deletedAt = isoDateTime.nullable()
const reviewState = z.object({ step: z.number().int().min(1).max(5), dueOn: localDate, lastReviewedOn: localDate.nullable() })

export const TopicObject = TopicV2Object.extend({
  goal: longText,
  tasks: z.array(z.object({ id, title, done: z.boolean(), doneAt: isoDateTime.nullable() })).max(500),
})

export const NoteObject = z.object({
  id,
  title,
  kind: z.enum(['note', 'journal']),
  journalDate: localDate.nullable(),
  topicId: id.nullable(),
  tags: z.array(shortText).max(100),
  studyDate: localDate,
  sources: lineList,
  body: z.string().max(MAX_TEXT * 6 + 1_000),
  skillIds: idList,
  status: z.enum(['draft', 'review', 'understood']),
  pinned: z.boolean(),
  favorite: z.boolean(),
  review: reviewState.nullable(),
  deletedAt,
  isSample: z.boolean(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
})

export const SkillObject = SkillV2Object.extend({ deletedAt })
export const WorkflowObject = WorkflowV2Object.extend({ deletedAt })

export const ResourceObject = z.object({
  id,
  title,
  url: z
    .string()
    .max(2_000)
    .refine((u) => u === '' || /^https?:\/\//i.test(u), 'URL phải bắt đầu bằng http:// hoặc https://'),
  kind: z.enum(['article', 'video', 'course', 'book', 'docs', 'other']),
  status: z.enum(['to_read', 'reading', 'done']),
  topicId: id.nullable(),
  rating: z.number().int().min(0).max(5),
  notes: longText,
  highlights: z.array(z.string().max(5_000)).max(500),
  deletedAt,
  isSample: z.boolean(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
})

export const SessionObject = z.object({
  id,
  topicId: id.nullable(),
  startedAt: isoDateTime,
  endedAt: isoDateTime.nullable(),
  minutes: z.number().int().min(0).max(24 * 60),
  note: z.string().max(2_000),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
})

export const CardObject = z.object({
  id,
  noteId: id,
  step: z.number().int().min(1).max(5),
  dueOn: localDate,
  lastReviewedOn: localDate.nullable(),
  updatedAt: isoDateTime,
})

const ACTIVITY_KINDS = [
  ...ACTIVITY_KINDS_V2,
  'note_restored',
  'note_reviewed',
  'journal_created',
  'task_done',
  'skill_restored',
  'workflow_restored',
  'resource_created',
  'resource_updated',
  'resource_deleted',
  'resource_restored',
  'session_recorded',
  'item_purged',
] as const
export const ActivityObject = activityObject(ACTIVITY_KINDS)

export const MetaObject = z.object({
  revision: z.number().int().nonnegative(),
  savedAt: isoDateTime,
  lastBackupAt: isoDateTime.nullable(),
  lastBackupRevision: z.number().int().nonnegative().nullable(),
  reviewsByDay: z
    .record(localDate, z.number().int().min(0).max(1_000_000))
    .refine((r) => Object.keys(r).length <= 1_000, 'Quá nhiều ngày trong thống kê ôn tập.')
    .optional(),
})

const AppDataObject = z.object({
  schemaVersion: z.literal(3),
  meta: MetaObject,
  topics: z.array(TopicObject).max(MAX_ITEMS),
  notes: z.array(NoteObject).max(MAX_ITEMS * 4),
  skills: z.array(SkillObject).max(MAX_ITEMS),
  workflows: z.array(WorkflowObject).max(MAX_ITEMS),
  resources: z.array(ResourceObject).max(MAX_ITEMS * 4),
  sessions: z.array(SessionObject).max(MAX_ITEMS * 10),
  cards: z.array(CardObject).max(MAX_ITEMS * 10),
  activity: z.array(ActivityObject).max(MAX_ITEMS),
})

export const AppDataSchema = AppDataObject.superRefine((data, ctx) => {
  refineCollections(data as unknown as Refinable, ctx, [
    'topics',
    'notes',
    'skills',
    'workflows',
    'resources',
    'sessions',
    'cards',
    'activity',
  ])
  data.topics.forEach((topic, index) => {
    if (duplicateIds(topic.tasks).length > 0)
      ctx.addIssue({ code: 'custom', message: 'Việc trong chủ đề bị trùng ID', path: ['topics', index, 'tasks'] })
  })
})

/** Schema của từng loại bản ghi — kho IndexedDB kiểm tra từng bản ghi khi đọc. */
export const RECORD_SCHEMAS = {
  topics: TopicObject,
  notes: NoteObject,
  skills: SkillObject,
  workflows: WorkflowObject,
  resources: ResourceObject,
  sessions: SessionObject,
  cards: CardObject,
  activity: ActivityObject,
} as const

export const BackupEnvelopeSchema = z.object({
  app: z.literal('duy-dev-ai-learning-lab', 'File không phải bản sao lưu của AI Learning Lab'),
  kind: z.literal('website-backup', 'File không phải bản sao lưu website'),
  schemaVersion: z.number().int().positive(),
  exportedAt: isoDateTime,
  data: z.unknown(),
  assets: z.record(id, z.string().max(20_000_000)).optional(),
})

/** Kiểm tra hai chiều: kiểu suy ra từ schema khớp với kiểu khai báo ở domain/types.ts. */
type SchemaData = z.infer<typeof AppDataObject>
function assertType<T>(value: T): T {
  return value
}
export const _schemaMatchesTypes = (a: SchemaData, b: AppData) => [assertType<AppData>(a), assertType<SchemaData>(b)]

export function formatPath(path: ReadonlyArray<PropertyKey>): string {
  let out = ''
  for (const part of path) {
    if (typeof part === 'number') out += `[${part}]`
    else out += out ? `.${String(part)}` : String(part)
  }
  return out || '(gốc)'
}

export function formatIssues(error: z.ZodError, max = 6): string[] {
  const lines = error.issues.slice(0, max).map((issue) => `${formatPath(issue.path)}: ${issue.message}`)
  if (error.issues.length > max) lines.push(`… và ${error.issues.length - max} lỗi khác`)
  return lines
}
