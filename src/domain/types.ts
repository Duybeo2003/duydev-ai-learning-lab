/** Mô hình dữ liệu (schemaVersion 3). Xem docs/redesign-plan.md mục "Mô hình v3". */
export type ID = string
/** Thời điểm ISO 8601 (UTC), ví dụ "2026-11-25T08:30:00.000Z". */
export type ISODateTime = string
/** Ngày theo giờ địa phương, dạng "2026-11-25". */
export type LocalDate = string

/** Đạt / Đạt một phần / Không đạt. */
export type Outcome = 'success' | 'partial' | 'failed'

/** Lịch ôn tập ngắt quãng: bậc 1..5 tương ứng 1, 3, 7, 14, 30 ngày. */
export interface ReviewState {
  step: number
  dueOn: LocalDate
  lastReviewedOn: LocalDate | null
}

export type TopicStatus = 'not_started' | 'in_progress' | 'done'
export interface TopicTask {
  id: ID
  title: string
  done: boolean
  doneAt: ISODateTime | null
}
export interface Topic {
  id: ID
  title: string
  description: string
  /** Mục tiêu của chủ đề (người dùng tự viết). */
  goal: string
  status: TopicStatus
  /** Giữ để tương thích; giao diện ưu tiên việc chưa xong đầu tiên trong `tasks`. */
  nextAction: string
  /** Checklist việc cần làm, theo thứ tự. */
  tasks: TopicTask[]
  /** Link tài liệu tham khảo. */
  resources: string[]
  createdAt: ISODateTime
  updatedAt: ISODateTime
  completedAt?: ISODateTime
}

export type NoteStatus = 'draft' | 'review' | 'understood'
export type NoteKind = 'note' | 'journal'
export interface Note {
  id: ID
  title: string
  kind: NoteKind
  /** Chỉ dùng cho nhật ký: mỗi ngày nhiều nhất một nhật ký. */
  journalDate: LocalDate | null
  topicId: ID | null
  tags: string[]
  studyDate: LocalDate
  sources: string[]
  /** Nội dung Markdown tự do (thay cho 6 trường cố định của v2). */
  body: string
  /** Skill liên quan — liên kết chỉ lưu ở phía ghi chú. */
  skillIds: ID[]
  status: NoteStatus
  pinned: boolean
  favorite: boolean
  /** Lịch ôn của cả ghi chú; null = không nằm trong hàng ôn. */
  review: ReviewState | null
  /** Khác null = đang ở thùng rác. */
  deletedAt: ISODateTime | null
  isSample: boolean
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type SkillStatus = 'idea' | 'drafting' | 'testing' | 'verified' | 'needs_fix'
export type SkillRunMode = 'with_skill' | 'baseline'
export interface SkillExample {
  id: ID
  title: string
  input: string
  expected: string
}
/** Bản nội dung hướng dẫn (r1, r2…). Bản đã có lần thử thì chỉ đọc. */
export interface SkillRevision {
  id: ID
  label: string
  hash: string
  version: string
  instructions: string
  savedAt: ISODateTime
}
export interface SkillTestRun {
  id: ID
  /** Bản nội dung đã thử. */
  revisionId: ID
  testedOn: LocalDate
  skillVersion: string
  environment: string
  model: string
  mode: SkillRunMode
  exampleId: ID | null
  input: string
  actualResult: string
  outcome: Outcome
  notes: string
}
export interface PreviousVerification {
  runId: ID
  revisionId: ID
  endedAt: ISODateTime
}
export interface Skill {
  id: ID
  name: string
  /** Tên định danh trong SKILL.md (không bắt buộc). */
  identifier: string
  description: string
  purpose: string
  platforms: string[]
  whenToUse: string
  /** Nội dung hướng dẫn hiện tại; luôn khớp hash của bản currentRevisionId. */
  instructions: string
  revisions: SkillRevision[]
  currentRevisionId: ID
  resources: string[]
  examples: SkillExample[]
  testRuns: SkillTestRun[]
  version: string
  limitations: string
  improvements: string
  status: SkillStatus
  /** Bắt buộc khi status = 'verified'. */
  verifiedRunId: ID | null
  /** Lần kiểm chứng cũ đã hết hiệu lực (lịch sử). */
  previousVerification: PreviousVerification | null
  topicId: ID | null
  deletedAt: ISODateTime | null
  isSample: boolean
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type WorkflowStatus = 'idea' | 'building' | 'testing' | 'active' | 'needs_fix'
export type StepKind = 'action' | 'ai' | 'human_review' | 'condition'
export interface WorkflowStep {
  id: ID
  kind: StepKind
  title: string
  tool: string
  description: string
  prompt: string
  condition: string
  ifTrue: string
  ifFalse: string
  onError: string
  /** Skill liên quan tới bước — liên kết chỉ lưu ở phía bước. */
  skillIds: ID[]
}
export interface WorkflowTestRun {
  id: ID
  ranOn: LocalDate
  environment: string
  input: string
  result: string
  outcome: Outcome
  notes: string
}
export interface Workflow {
  id: ID
  name: string
  problem: string
  status: WorkflowStatus
  topicId: ID | null
  tools: string[]
  trigger: string
  input: string
  steps: WorkflowStep[]
  output: string
  errorHandling: string
  testData: string
  testRuns: WorkflowTestRun[]
  lessons: string
  deletedAt: ISODateTime | null
  isSample: boolean
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type ResourceKind = 'article' | 'video' | 'course' | 'book' | 'docs' | 'other'
export type ResourceStatus = 'to_read' | 'reading' | 'done'
/** Tài liệu cần đọc/xem. Ứng dụng không tự tải thông tin từ URL. */
export interface Resource {
  id: ID
  title: string
  /** Chỉ http/https; rỗng nếu là tài liệu offline (sách giấy…). */
  url: string
  kind: ResourceKind
  status: ResourceStatus
  topicId: ID | null
  /** 0 = chưa đánh giá, 1..5. */
  rating: number
  notes: string
  highlights: string[]
  deletedAt: ISODateTime | null
  isSample: boolean
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

/** Phiên học do người dùng bấm bắt đầu/dừng hoặc tự thêm. endedAt = null: đang chạy. */
export interface StudySession {
  id: ID
  topicId: ID | null
  startedAt: ISODateTime
  endedAt: ISODateTime | null
  minutes: number
  note: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

/** Trạng thái ôn của một thẻ hỏi–đáp (dòng `Câu hỏi :: Trả lời` trong ghi chú). id = hash(noteId + câu hỏi). */
export interface CardState {
  id: ID
  noteId: ID
  step: number
  dueOn: LocalDate
  lastReviewedOn: LocalDate | null
  updatedAt: ISODateTime
}

export type ActivityKind =
  | 'note_created'
  | 'note_updated'
  | 'note_deleted'
  | 'note_restored'
  | 'note_reviewed'
  | 'journal_created'
  | 'topic_created'
  | 'topic_updated'
  | 'topic_status_changed'
  | 'topic_deleted'
  | 'task_done'
  | 'skill_created'
  | 'skill_updated'
  | 'skill_status_changed'
  | 'skill_test_recorded'
  | 'skill_deleted'
  | 'skill_restored'
  | 'workflow_created'
  | 'workflow_updated'
  | 'workflow_test_recorded'
  | 'workflow_deleted'
  | 'workflow_restored'
  | 'resource_created'
  | 'resource_updated'
  | 'resource_deleted'
  | 'resource_restored'
  | 'session_recorded'
  | 'item_purged'
  | 'data_imported'
  | 'data_migrated'

export interface ActivityEvent {
  id: ID
  at: ISODateTime
  kind: ActivityKind
  entityId?: ID
  title: string
  detail?: string
}

export interface AppMeta {
  /** Tăng 1 sau mỗi lần ghi thành công. */
  revision: number
  savedAt: ISODateTime
  /** Lần xuất bản sao lưu gần nhất (null = chưa từng). */
  lastBackupAt: ISODateTime | null
  /** Revision tại lần sao lưu gần nhất — để biết dữ liệu đã đổi kể từ đó chưa. */
  lastBackupRevision: number | null
  /**
   * Số lần ôn (bấm "Nhớ rồi"/"Chưa nhớ") theo ngày địa phương, cho thống kê và lịch nhiệt.
   * Không lấy từ nhật ký hoạt động vì nhật ký bị cắt ở MAX_ACTIVITY dòng. Giữ tối đa REVIEW_DAYS_KEPT ngày gần nhất.
   */
  reviewsByDay?: Record<LocalDate, number>
}

/** Số ngày gần nhất giữ trong meta.reviewsByDay (đủ cho lịch nhiệt 12 tuần và thống kê dài hơn). */
export const REVIEW_DAYS_KEPT = 400

export interface AppData {
  schemaVersion: 3
  meta: AppMeta
  topics: Topic[]
  notes: Note[]
  skills: Skill[]
  workflows: Workflow[]
  resources: Resource[]
  sessions: StudySession[]
  cards: CardState[]
  activity: ActivityEvent[]
}

export interface BackupFile {
  app: 'duy-dev-ai-learning-lab'
  kind: 'website-backup'
  schemaVersion: 3
  exportedAt: ISODateTime
  data: AppData
  /** Ảnh trong ghi chú (M4): id → data URL. */
  assets?: Record<ID, string>
}

export type CollectionName = 'topics' | 'notes' | 'skills' | 'workflows' | 'resources' | 'sessions' | 'cards'
export const COLLECTIONS: CollectionName[] = ['topics', 'notes', 'skills', 'workflows', 'resources', 'sessions', 'cards']
/** Các loại có thùng rác (xóa mềm bằng deletedAt). */
export type TrashCollection = 'notes' | 'skills' | 'workflows' | 'resources'

export const MAX_ACTIVITY = 300
