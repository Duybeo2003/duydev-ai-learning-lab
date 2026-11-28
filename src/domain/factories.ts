import { contentHash } from './hash'
import type {
  ActivityEvent,
  ActivityKind,
  ID,
  ISODateTime,
  LocalDate,
  Note,
  Resource,
  Skill,
  SkillExample,
  SkillTestRun,
  StepKind,
  StudySession,
  Topic,
  TopicTask,
  Workflow,
  WorkflowStep,
  WorkflowTestRun,
} from './types'

/**
 * ID ngẫu nhiên. crypto.randomUUID chỉ có trong secure context (localhost/HTTPS),
 * nên có phương án dự phòng bằng getRandomValues (dùng được cả khi mở qua http trong mạng LAN).
 */
export function newId(): ID {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function nowIso(): ISODateTime {
  return new Date().toISOString()
}

/** Ngày theo giờ địa phương (không dùng toISOString vì sẽ lệch ngày ở UTC+7). */
export function todayLocal(date = new Date()): LocalDate {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function makeActivity(
  kind: ActivityKind,
  title: string,
  options: { entityId?: ID; detail?: string; at?: ISODateTime } = {},
): ActivityEvent {
  const event: ActivityEvent = { id: newId(), at: options.at ?? nowIso(), kind, title }
  if (options.entityId) event.entityId = options.entityId
  if (options.detail) event.detail = options.detail
  return event
}

export function newTopic(partial: Partial<Topic> & { title: string }, now = nowIso()): Topic {
  return {
    id: newId(),
    description: '',
    goal: '',
    status: 'not_started',
    nextAction: '',
    tasks: [],
    resources: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newNote(partial: Partial<Note> = {}, now = nowIso()): Note {
  return {
    id: newId(),
    title: '',
    topicId: null,
    tags: [],
    studyDate: todayLocal(),
    kind: 'note',
    journalDate: null,
    sources: [],
    body: '',
    skillIds: [],
    status: 'draft',
    pinned: false,
    favorite: false,
    review: null,
    deletedAt: null,
    isSample: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newSkill(partial: Partial<Skill> = {}, now = nowIso()): Skill {
  const instructions = partial.instructions ?? ''
  const version = partial.version ?? '0.1'
  const revisionId = newId()
  return {
    id: newId(),
    name: '',
    identifier: '',
    description: '',
    purpose: '',
    platforms: [],
    whenToUse: '',
    instructions,
    revisions: [
      { id: revisionId, label: 'r1', hash: contentHash(instructions), version, instructions, savedAt: now },
    ],
    currentRevisionId: revisionId,
    resources: [],
    examples: [],
    testRuns: [],
    version,
    limitations: '',
    improvements: '',
    status: 'idea',
    verifiedRunId: null,
    previousVerification: null,
    topicId: null,
    deletedAt: null,
    isSample: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newSkillExample(): SkillExample {
  return { id: newId(), title: '', input: '', expected: '' }
}

export function newSkillRun(skill: Skill): SkillTestRun {
  return {
    id: newId(),
    revisionId: skill.currentRevisionId,
    testedOn: todayLocal(),
    skillVersion: skill.version,
    environment: '',
    model: '',
    mode: 'with_skill',
    exampleId: null,
    input: '',
    actualResult: '',
    outcome: 'success',
    notes: '',
  }
}

export function newStep(kind: StepKind = 'action'): WorkflowStep {
  return {
    id: newId(),
    kind,
    title: '',
    tool: '',
    description: '',
    prompt: '',
    condition: '',
    ifTrue: '',
    ifFalse: '',
    onError: '',
    skillIds: [],
  }
}

export function newWorkflow(partial: Partial<Workflow> = {}, now = nowIso()): Workflow {
  return {
    id: newId(),
    name: '',
    problem: '',
    status: 'idea',
    topicId: null,
    tools: [],
    trigger: '',
    input: '',
    steps: [],
    output: '',
    errorHandling: '',
    testData: '',
    testRuns: [],
    lessons: '',
    deletedAt: null,
    isSample: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newWorkflowRun(): WorkflowTestRun {
  return {
    id: newId(),
    ranOn: todayLocal(),
    environment: '',
    input: '',
    result: '',
    outcome: 'success',
    notes: '',
  }
}

export function newTask(title: string): TopicTask {
  return { id: newId(), title, done: false, doneAt: null }
}

export function newResource(partial: Partial<Resource> & { title: string }, now = nowIso()): Resource {
  return {
    id: newId(),
    url: '',
    kind: 'article',
    status: 'to_read',
    topicId: null,
    rating: 0,
    notes: '',
    highlights: [],
    deletedAt: null,
    isSample: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newSession(partial: Partial<StudySession> = {}, now = nowIso()): StudySession {
  return {
    id: newId(),
    topicId: null,
    startedAt: now,
    endedAt: null,
    minutes: 0,
    note: '',
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

/** Tách danh sách thẻ/công cụ phân cách bằng dấu phẩy, bỏ trùng (không phân biệt hoa thường). */
export function parseCommaList(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(',')) {
    const item = raw.trim()
    const key = item.toLocaleLowerCase('vi')
    if (item && !seen.has(key)) {
      seen.add(key)
      out.push(item)
    }
  }
  return out
}
