import { DomainError } from '../domain/errors'
import { stableStringify } from '../domain/hash'
import { setVerification, skillInvariantErrors, detachRemovedExamples } from '../domain/skillRules'
import type {
  ActivityEvent,
  AppData,
  CardState,
  ID,
  ISODateTime,
  LocalDate,
  Note,
  NoteStatus,
  Resource,
  ReviewState,
  Skill,
  SkillTestRun,
  StudySession,
  Topic,
  TopicStatus,
  TopicTask,
  TrashCollection,
  Workflow,
  WorkflowTestRun,
} from '../domain/types'
import { MAX_ACTIVITY, REVIEW_DAYS_KEPT } from '../domain/types'
import { dropForeignRunning, mergeData, sanitizeRefs } from '../storage/backup'
import { applyRemote, type SyncItem } from '../storage/syncMerge'

/**
 * Reducer thuần: id/thời gian/sự kiện hoạt động được tạo sẵn trong action (state/actions.ts).
 * Thao tác không hợp lệ → ném DomainError (commit chuyển thành thông báo, không ghi).
 */
export type Action =
  | { type: 'topic/create'; topic: Topic; activity: ActivityEvent | null }
  | { type: 'topic/update'; topic: Topic; activity: ActivityEvent | null }
  | { type: 'topic/setStatus'; id: ID; status: TopicStatus; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'topic/move'; id: ID; direction: -1 | 1; at: ISODateTime }
  | { type: 'topic/delete'; id: ID; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'topic/addMany'; topics: Topic[]; activity: ActivityEvent | null }
  | { type: 'task/add'; topicId: ID; task: TopicTask; at: ISODateTime }
  | { type: 'task/rename'; topicId: ID; taskId: ID; title: string; at: ISODateTime }
  | { type: 'task/setDone'; topicId: ID; taskId: ID; done: boolean; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'task/move'; topicId: ID; taskId: ID; direction: -1 | 1; at: ISODateTime }
  | { type: 'task/delete'; topicId: ID; taskId: ID; at: ISODateTime }
  | { type: 'note/create'; note: Note; activity: ActivityEvent | null }
  | { type: 'note/update'; note: Note; activity: ActivityEvent | null }
  | { type: 'note/setPinned'; id: ID; pinned: boolean; at: ISODateTime }
  | { type: 'note/setFavorite'; id: ID; favorite: boolean; at: ISODateTime }
  | { type: 'skill/create'; skill: Skill; activity: ActivityEvent | null }
  | { type: 'skill/update'; skill: Skill; activity: ActivityEvent | null }
  /** base: null = lần thử mới; chuỗi = bản chụp (stableStringify) của lần thử lúc mở hộp thoại sửa. */
  | { type: 'skill/saveRun'; skillId: ID; run: SkillTestRun; base: string | null; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'skill/deleteRun'; skillId: ID; runId: ID; at: ISODateTime }
  | { type: 'skill/verify'; skillId: ID; runId: ID; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'skill/setLinkedNotes'; skillId: ID; noteIds: ID[]; at: ISODateTime }
  | { type: 'workflow/create'; workflow: Workflow; activity: ActivityEvent | null }
  | { type: 'workflow/update'; workflow: Workflow; activity: ActivityEvent | null }
  | { type: 'workflow/saveRun'; workflowId: ID; run: WorkflowTestRun; base: string | null; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'workflow/deleteRun'; workflowId: ID; runId: ID; at: ISODateTime }
  | { type: 'resource/create'; resource: Resource; activity: ActivityEvent | null }
  | { type: 'resource/update'; resource: Resource; activity: ActivityEvent | null }
  /** Thùng rác: chuyển vào (xóa mềm), khôi phục, xóa vĩnh viễn (chỉ mục đang trong thùng rác). */
  | { type: 'trash/move'; collection: TrashCollection; id: ID; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'trash/restore'; collection: TrashCollection; id: ID; at: ISODateTime; activity: ActivityEvent | null }
  /** expectedDeletedAt: thời điểm xóa mà người dùng đã thấy trong thùng rác — khác đi (tab khác khôi phục rồi xóa lại) thì từ chối. */
  | { type: 'trash/purge'; collection: TrashCollection; id: ID; expectedDeletedAt: ISODateTime; at: ISODateTime; activity: ActivityEvent | null }
  /** Phiên học: bắt đầu (chỉ một phiên chạy), dừng, thêm/sửa tay (base: null = thêm mới), xóa. */
  | { type: 'session/start'; session: StudySession }
  | { type: 'session/stop'; id: ID; endedAt: ISODateTime; minutes: number; activity: ActivityEvent | null }
  | { type: 'session/save'; session: StudySession; base: string | null; activity: ActivityEvent | null }
  | { type: 'session/delete'; id: ID }
  /** Ôn tập: đặt lịch ôn của ghi chú (null = bỏ khỏi hàng ôn), ghi trạng thái một thẻ. */
  /** reviewedOn: ngày của một lần ôn thật (đếm vào thống kê); null = chỉ đổi lịch (vào/bỏ hàng ôn). status: đổi trạng thái kèm theo (bỏ khỏi hàng ôn). */
  | { type: 'review/note'; noteId: ID; review: ReviewState | null; status?: NoteStatus; reviewedOn: LocalDate | null; at: ISODateTime; activity: ActivityEvent | null }
  | { type: 'review/card'; state: CardState; reviewedOn: LocalDate; activity: ActivityEvent | null }
  /** Đồng bộ (M6): áp dụng bản ghi từ máy chủ; replace = dựng lại dữ liệu học của máy này từ máy chủ. */
  | { type: 'sync/apply'; items: SyncItem[]; replace: boolean; at: ISODateTime; keepLocalOrder?: boolean }
  /** revision: revision của dữ liệu đã nằm trong file sao lưu. */
  | { type: 'meta/recordBackup'; at: ISODateTime; revision: number }
  | { type: 'data/replace'; data: AppData; activity: ActivityEvent }
  | { type: 'data/merge'; incoming: AppData; activity: ActivityEvent }
  | { type: 'data/removeSamples' }
  | { type: 'data/clearAll' }

function withActivity(data: AppData, event: ActivityEvent | null): AppData {
  if (!event) return data
  return { ...data, activity: [event, ...data.activity].slice(0, MAX_ACTIVITY) }
}

function requireItem<T extends { id: ID }>(items: T[], id: ID, label: string): T {
  const item = items.find((i) => i.id === id)
  if (!item) throw new DomainError(`${label} không còn tồn tại (có thể đã bị xóa ở tab khác).`)
  return item
}

function replaceItem<T extends { id: ID }>(items: T[], next: T): T[] {
  return items.map((item) => (item.id === next.id ? next : item))
}

function assertNew<T extends { id: ID }>(items: T[], id: ID): void {
  if (items.some((i) => i.id === id)) throw new DomainError('ID đã tồn tại.')
}

function existingTopic(data: AppData, topicId: ID | null): ID | null {
  return topicId !== null && data.topics.some((t) => t.id === topicId) ? topicId : null
}

function existingSkills(data: AppData, ids: ID[]): ID[] {
  const set = new Set(data.skills.map((s) => s.id))
  return ids.filter((id) => set.has(id))
}

/** Liên kết trỏ tới mục đã bị xóa vĩnh viễn ở tab khác thì bỏ, không lưu liên kết hỏng. */
/**
 * Mỗi ngày nhiều nhất một nhật ký (không tính nhật ký mẫu). Chỉ kiểm tra khi nhật ký mới xuất hiện cho ngày đó
 * (tạo mới, đổi ngày, đổi loại, khôi phục từ thùng rác) — bản trùng có sẵn (ví dụ sau khi hợp nhất sao lưu từ hai máy)
 * vẫn sửa được, không bị khóa.
 */
function cleanNote(data: AppData, note: Note, previous: Note | null = null): Note {
  if (note.kind === 'journal' && note.journalDate === null) throw new DomainError('Nhật ký phải có ngày.')
  const arriving =
    previous === null || previous.kind !== note.kind || previous.journalDate !== note.journalDate || previous.deletedAt !== null
  if (note.kind === 'journal' && note.deletedAt === null && !note.isSample && arriving) {
    const clash = data.notes.find(
      (n) => n.id !== note.id && n.kind === 'journal' && !n.isSample && n.deletedAt === null && n.journalDate === note.journalDate,
    )
    if (clash) throw new DomainError(`Ngày ${note.journalDate} đã có nhật ký.`)
  }
  return { ...note, topicId: existingTopic(data, note.topicId), skillIds: existingSkills(data, note.skillIds) }
}

function cleanWorkflow(data: AppData, wf: Workflow): Workflow {
  const stepIds = new Set<ID>()
  for (const step of wf.steps) {
    if (stepIds.has(step.id)) throw new DomainError('Bước trong workflow bị trùng ID.')
    stepIds.add(step.id)
  }
  return {
    ...wf,
    topicId: existingTopic(data, wf.topicId),
    steps: wf.steps.map((s) => ({ ...s, skillIds: existingSkills(data, s.skillIds) })),
  }
}

function checkSkill(skill: Skill): Skill {
  const errors = skillInvariantErrors(skill)
  if (errors.length > 0) throw new DomainError(errors[0])
  return skill
}

/**
 * Ghi một lần thử/lần chạy: thêm mới chỉ khi id chưa có; sửa chỉ khi lần thử còn và chưa bị tab khác đổi.
 * (Không "hồi sinh" lần thử đã xóa, không ghi đè bản tab khác vừa sửa.)
 */
/** Cộng một lần ôn vào ngày `on`; chỉ giữ REVIEW_DAYS_KEPT ngày gần nhất. */
function countReview(data: AppData, on: LocalDate): AppData {
  const counts = { ...data.meta.reviewsByDay }
  counts[on] = (counts[on] ?? 0) + 1
  const days = Object.keys(counts).sort()
  for (const day of days.slice(0, Math.max(0, days.length - REVIEW_DAYS_KEPT))) delete counts[day]
  return { ...data, meta: { ...data.meta, reviewsByDay: counts } }
}

function upsertRun<T extends { id: ID }>(runs: T[], run: T, base: string | null, label: string): T[] {
  const existing = runs.find((r) => r.id === run.id)
  if (base === null) {
    if (existing) throw new DomainError(`${label} đã tồn tại.`)
    return [...runs, run]
  }
  if (!existing) throw new DomainError(`${label} không còn tồn tại (có thể đã bị xóa ở tab khác). Nội dung bạn nhập vẫn còn trong hộp thoại.`)
  if (stableStringify(existing) !== base) {
    throw new DomainError(`${label} vừa được sửa ở tab khác. Hãy đóng hộp thoại, xem bản mới rồi sửa lại.`)
  }
  return replaceItem(runs, run)
}

function updateSkill(data: AppData, skillId: ID, fn: (skill: Skill) => Skill): AppData {
  const skill = requireItem(data.skills, skillId, 'Skill')
  return { ...data, skills: replaceItem(data.skills, checkSkill(fn(skill))) }
}

function updateTopic(data: AppData, topicId: ID, fn: (topic: Topic) => Topic): AppData {
  const topic = requireItem(data.topics, topicId, 'Chủ đề')
  return { ...data, topics: replaceItem(data.topics, fn(topic)) }
}

const TRASH_LABELS: Record<TrashCollection, string> = { notes: 'Ghi chú', resources: 'Tài liệu', skills: 'Skill', workflows: 'Workflow' }

/** Đặt deletedAt cho một mục có thùng rác; kiểm tra trạng thái trước để báo lỗi rõ ràng. */
function setDeleted(data: AppData, collection: TrashCollection, id: ID, deletedAt: ISODateTime | null, at: ISODateTime): AppData {
  const items = data[collection] as Array<{ id: ID; deletedAt: ISODateTime | null; updatedAt: ISODateTime }>
  const item = requireItem(items, id, TRASH_LABELS[collection])
  if (deletedAt !== null && item.deletedAt !== null) throw new DomainError(`${TRASH_LABELS[collection]} đã nằm trong thùng rác.`)
  if (deletedAt === null && item.deletedAt === null) throw new DomainError(`${TRASH_LABELS[collection]} không nằm trong thùng rác.`)
  const next = { ...item, deletedAt, updatedAt: at }
  if (collection === 'notes' && deletedAt === null) {
    const note = next as unknown as Note
    // Khôi phục nhật ký: ngày đó có thể đã có nhật ký mới.
    cleanNote(data, note, item as unknown as Note)
  }
  return { ...data, [collection]: items.map((i) => (i.id === id ? next : i)) } as AppData
}

/** Xóa vĩnh viễn: chỉ mục đang trong thùng rác; gỡ mọi liên kết trỏ tới mục đó. */
function purge(data: AppData, collection: TrashCollection, id: ID, expectedDeletedAt: ISODateTime, at: ISODateTime): AppData {
  const items = data[collection] as Array<{ id: ID; deletedAt: ISODateTime | null }>
  const item = requireItem(items, id, TRASH_LABELS[collection])
  if (item.deletedAt === null) throw new DomainError('Chỉ xóa vĩnh viễn được mục đang nằm trong thùng rác (mục này vừa được khôi phục ở tab khác).')
  if (item.deletedAt !== expectedDeletedAt) {
    throw new DomainError('Mục này vừa được khôi phục rồi xóa lại ở tab khác, có thể đã có nội dung mới. Hãy xem lại thùng rác rồi thử lại.')
  }
  const without = { ...data, [collection]: items.filter((i) => i.id !== id) } as AppData
  if (collection === 'notes') return { ...without, cards: without.cards.filter((c) => c.noteId !== id) }
  if (collection === 'skills') {
    // Chỉ gỡ liên kết — mọi nội dung khác của ghi chú và workflow giữ nguyên.
    return {
      ...without,
      notes: without.notes.map((n) =>
        n.skillIds.includes(id) ? { ...n, skillIds: n.skillIds.filter((s) => s !== id), updatedAt: at } : n,
      ),
      workflows: without.workflows.map((w) =>
        w.steps.some((s) => s.skillIds.includes(id))
          ? {
              ...w,
              steps: w.steps.map((s) => (s.skillIds.includes(id) ? { ...s, skillIds: s.skillIds.filter((x) => x !== id) } : s)),
              updatedAt: at,
            }
          : w,
      ),
    }
  }
  return without
}

export function reducer(data: AppData, action: Action): AppData {
  switch (action.type) {
    case 'topic/create':
      assertNew(data.topics, action.topic.id)
      return withActivity({ ...data, topics: [...data.topics, action.topic] }, action.activity)
    case 'topic/update':
      requireItem(data.topics, action.topic.id, 'Chủ đề')
      return withActivity({ ...data, topics: replaceItem(data.topics, action.topic) }, action.activity)
    case 'topic/setStatus': {
      const topic = requireItem(data.topics, action.id, 'Chủ đề')
      if (topic.status === action.status) return data
      const next: Topic = { ...topic, status: action.status, updatedAt: action.at }
      if (action.status === 'done') next.completedAt = action.at
      else delete next.completedAt
      return withActivity({ ...data, topics: replaceItem(data.topics, next) }, action.activity)
    }
    case 'topic/move': {
      const index = data.topics.findIndex((t) => t.id === action.id)
      if (index < 0) throw new DomainError('Chủ đề không còn tồn tại.')
      const target = index + action.direction
      if (target < 0 || target >= data.topics.length) return data
      const topics = [...data.topics]
      ;[topics[index], topics[target]] = [topics[target], topics[index]]
      return { ...data, topics }
    }
    case 'topic/delete': {
      requireItem(data.topics, action.id, 'Chủ đề')
      const unassign = <T extends { topicId: ID | null; updatedAt: ISODateTime }>(item: T): T =>
        item.topicId === action.id ? { ...item, topicId: null, updatedAt: action.at } : item
      return withActivity(
        {
          ...data,
          topics: data.topics.filter((t) => t.id !== action.id),
          notes: data.notes.map(unassign),
          skills: data.skills.map(unassign),
          workflows: data.workflows.map(unassign),
          resources: data.resources.map(unassign),
          sessions: data.sessions.map(unassign),
        },
        action.activity,
      )
    }
    case 'topic/addMany':
      for (const t of action.topics) assertNew(data.topics, t.id)
      return withActivity({ ...data, topics: [...data.topics, ...action.topics] }, action.activity)

    case 'task/add':
      return updateTopic(data, action.topicId, (topic) => {
        assertNew(topic.tasks, action.task.id)
        if (!action.task.title.trim()) throw new DomainError('Tên việc không được để trống.')
        return { ...topic, tasks: [...topic.tasks, action.task], updatedAt: action.at }
      })
    case 'task/rename':
      return updateTopic(data, action.topicId, (topic) => {
        requireItem(topic.tasks, action.taskId, 'Việc')
        if (!action.title.trim()) throw new DomainError('Tên việc không được để trống.')
        return {
          ...topic,
          tasks: topic.tasks.map((t) => (t.id === action.taskId ? { ...t, title: action.title.trim() } : t)),
          updatedAt: action.at,
        }
      })
    case 'task/setDone': {
      const topic = requireItem(data.topics, action.topicId, 'Chủ đề')
      const task = requireItem(topic.tasks, action.taskId, 'Việc')
      if (task.done === action.done) return data
      const next = updateTopic(data, action.topicId, (t) => ({
        ...t,
        tasks: t.tasks.map((x) => (x.id === action.taskId ? { ...x, done: action.done, doneAt: action.done ? action.at : null } : x)),
        updatedAt: action.at,
      }))
      return withActivity(next, action.done ? action.activity : null)
    }
    case 'task/move':
      return updateTopic(data, action.topicId, (topic) => {
        const index = topic.tasks.findIndex((t) => t.id === action.taskId)
        if (index < 0) throw new DomainError('Việc không còn tồn tại (có thể đã bị xóa ở tab khác).')
        const target = index + action.direction
        if (target < 0 || target >= topic.tasks.length) return topic
        const tasks = [...topic.tasks]
        ;[tasks[index], tasks[target]] = [tasks[target], tasks[index]]
        return { ...topic, tasks, updatedAt: action.at }
      })
    case 'task/delete':
      return updateTopic(data, action.topicId, (topic) => {
        requireItem(topic.tasks, action.taskId, 'Việc')
        return { ...topic, tasks: topic.tasks.filter((t) => t.id !== action.taskId), updatedAt: action.at }
      })

    case 'note/create':
      assertNew(data.notes, action.note.id)
      return withActivity({ ...data, notes: [...data.notes, cleanNote(data, action.note)] }, action.activity)
    case 'note/update': {
      const previous = requireItem(data.notes, action.note.id, 'Ghi chú')
      return withActivity({ ...data, notes: replaceItem(data.notes, cleanNote(data, action.note, previous)) }, action.activity)
    }
    case 'note/setPinned': {
      const note = requireItem(data.notes, action.id, 'Ghi chú')
      if (note.pinned === action.pinned) return data
      return { ...data, notes: replaceItem(data.notes, { ...note, pinned: action.pinned, updatedAt: action.at }) }
    }
    case 'note/setFavorite': {
      const note = requireItem(data.notes, action.id, 'Ghi chú')
      if (note.favorite === action.favorite) return data
      return { ...data, notes: replaceItem(data.notes, { ...note, favorite: action.favorite, updatedAt: action.at }) }
    }

    case 'skill/create':
      assertNew(data.skills, action.skill.id)
      return withActivity(
        { ...data, skills: [...data.skills, checkSkill({ ...action.skill, topicId: existingTopic(data, action.skill.topicId) })] },
        action.activity,
      )
    case 'skill/update':
      requireItem(data.skills, action.skill.id, 'Skill')
      return withActivity(
        {
          ...data,
          skills: replaceItem(
            data.skills,
            checkSkill(detachRemovedExamples({ ...action.skill, topicId: existingTopic(data, action.skill.topicId) })),
          ),
        },
        action.activity,
      )
    case 'skill/saveRun':
      return withActivity(
        updateSkill(data, action.skillId, (skill) => {
          const existing = skill.testRuns.find((r) => r.id === action.run.id)
          if (existing && skill.status === 'verified' && skill.verifiedRunId === existing.id) {
            const changed =
              existing.mode !== action.run.mode ||
              existing.outcome !== action.run.outcome ||
              existing.revisionId !== action.run.revisionId
            if (changed) {
              throw new DomainError(
                'Lần thử này đang dùng để kiểm chứng skill. Hãy đổi trạng thái skill hoặc chọn lần thử khác trước khi đổi kết quả.',
              )
            }
          }
          const testRuns = upsertRun(skill.testRuns, action.run, action.base, 'Lần thử')
          // Ví dụ được chọn có thể vừa bị xóa ở tab khác → exampleId = null, không lưu liên kết hỏng.
          return detachRemovedExamples({ ...skill, testRuns, updatedAt: action.at })
        }),
        action.activity,
      )
    case 'skill/deleteRun':
      return updateSkill(data, action.skillId, (skill) => {
        requireItem(skill.testRuns, action.runId, 'Lần thử')
        if (skill.status === 'verified' && skill.verifiedRunId === action.runId) {
          throw new DomainError('Không xóa được lần thử đang dùng để kiểm chứng. Hãy đổi trạng thái skill hoặc chọn lần thử khác trước.')
        }
        return { ...skill, testRuns: skill.testRuns.filter((r) => r.id !== action.runId), updatedAt: action.at }
      })
    case 'skill/verify':
      return withActivity(
        updateSkill(data, action.skillId, (skill) => setVerification(skill, action.runId, action.at)),
        action.activity,
      )
    case 'skill/setLinkedNotes': {
      requireItem(data.skills, action.skillId, 'Skill')
      const wanted = new Set(action.noteIds)
      const notes = data.notes.map((n) => {
        const has = n.skillIds.includes(action.skillId)
        const should = wanted.has(n.id)
        if (has === should) return n
        return {
          ...n,
          skillIds: should ? [...n.skillIds, action.skillId] : n.skillIds.filter((id) => id !== action.skillId),
          updatedAt: action.at,
        }
      })
      return { ...data, notes }
    }

    case 'workflow/create':
      assertNew(data.workflows, action.workflow.id)
      return withActivity({ ...data, workflows: [...data.workflows, cleanWorkflow(data, action.workflow)] }, action.activity)
    case 'workflow/update':
      requireItem(data.workflows, action.workflow.id, 'Workflow')
      return withActivity(
        { ...data, workflows: replaceItem(data.workflows, cleanWorkflow(data, action.workflow)) },
        action.activity,
      )
    case 'workflow/saveRun': {
      const wf = requireItem(data.workflows, action.workflowId, 'Workflow')
      const testRuns = upsertRun(wf.testRuns, action.run, action.base, 'Lần chạy')
      return withActivity(
        { ...data, workflows: replaceItem(data.workflows, { ...wf, testRuns, updatedAt: action.at }) },
        action.activity,
      )
    }
    case 'workflow/deleteRun': {
      const wf = requireItem(data.workflows, action.workflowId, 'Workflow')
      requireItem(wf.testRuns, action.runId, 'Lần chạy')
      return {
        ...data,
        workflows: replaceItem(data.workflows, {
          ...wf,
          testRuns: wf.testRuns.filter((r) => r.id !== action.runId),
          updatedAt: action.at,
        }),
      }
    }

    case 'resource/create':
      assertNew(data.resources, action.resource.id)
      return withActivity(
        { ...data, resources: [...data.resources, { ...action.resource, topicId: existingTopic(data, action.resource.topicId) }] },
        action.activity,
      )
    case 'resource/update':
      requireItem(data.resources, action.resource.id, 'Tài liệu')
      return withActivity(
        { ...data, resources: replaceItem(data.resources, { ...action.resource, topicId: existingTopic(data, action.resource.topicId) }) },
        action.activity,
      )

    case 'trash/move':
      return withActivity(setDeleted(data, action.collection, action.id, action.at, action.at), action.activity)
    case 'trash/restore':
      return withActivity(setDeleted(data, action.collection, action.id, null, action.at), action.activity)
    case 'trash/purge':
      return withActivity(purge(data, action.collection, action.id, action.expectedDeletedAt, action.at), action.activity)

    case 'session/start': {
      const running = data.sessions.find((s) => s.endedAt === null)
      if (running) throw new DomainError('Đang có một phiên học chạy. Hãy dừng phiên đó trước.')
      assertNew(data.sessions, action.session.id)
      if (action.session.endedAt !== null) throw new DomainError('Phiên mới phải đang chạy.')
      return { ...data, sessions: [...data.sessions, { ...action.session, topicId: existingTopic(data, action.session.topicId) }] }
    }
    case 'session/stop': {
      const session = requireItem(data.sessions, action.id, 'Phiên học')
      if (session.endedAt !== null) throw new DomainError('Phiên học này đã dừng (có thể ở tab khác).')
      const stopped: StudySession = { ...session, endedAt: action.endedAt, minutes: action.minutes, updatedAt: action.endedAt }
      return withActivity({ ...data, sessions: replaceItem(data.sessions, stopped) }, action.activity)
    }
    case 'session/save': {
      if (action.session.endedAt === null) throw new DomainError('Phiên thêm tay phải có thời điểm kết thúc.')
      const session = { ...action.session, topicId: existingTopic(data, action.session.topicId) }
      const sessions = upsertRun(data.sessions, session, action.base, 'Phiên học')
      return withActivity({ ...data, sessions }, action.base === null ? action.activity : null)
    }
    case 'session/delete':
      requireItem(data.sessions, action.id, 'Phiên học')
      return { ...data, sessions: data.sessions.filter((s) => s.id !== action.id) }

    case 'review/note': {
      const note = requireItem(data.notes, action.noteId, 'Ghi chú')
      if (note.deletedAt !== null) throw new DomainError('Ghi chú đang ở thùng rác.')
      const next = { ...note, review: action.review, status: action.status ?? note.status, updatedAt: action.at }
      const counted = action.reviewedOn ? countReview(data, action.reviewedOn) : data
      return withActivity({ ...counted, notes: replaceItem(data.notes, next) }, action.activity)
    }
    case 'review/card': {
      const note = requireItem(data.notes, action.state.noteId, 'Ghi chú của thẻ')
      if (note.deletedAt !== null) throw new DomainError('Ghi chú của thẻ đang ở thùng rác.')
      const exists = data.cards.some((c) => c.id === action.state.id)
      const cards = exists ? replaceItem(data.cards, action.state) : [...data.cards, action.state]
      return withActivity({ ...countReview(data, action.reviewedOn), cards }, action.activity)
    }

    case 'meta/recordBackup':
      // commit() ghi bản này với revision + 1 → mốc sao lưu là revision của chính lần ghi này.
      // Bản xuất là bản mới nhất → mốc là revision của chính lần ghi này (revision + 1); tab khác đã ghi thêm sau khi
      // xuất → mốc là revision đã xuất, để các thay đổi đó vẫn được tính là CHƯA sao lưu.
      return {
        ...data,
        meta: {
          ...data.meta,
          lastBackupAt: action.at,
          lastBackupRevision: action.revision >= data.meta.revision ? data.meta.revision + 1 : action.revision,
        },
      }

    case 'sync/apply':
      return applyRemote(data, action.items, { replace: action.replace, now: action.at, keepLocalOrder: action.keepLocalOrder })
    case 'data/replace': {
      // Khôi phục từ sao lưu: giữ mốc revision/sao lưu của kho này, lấy thống kê ôn của bản sao lưu;
      // phiên "đang chạy" trong file (bấm ở máy/lúc khác) không được chạy tiếp ở đây.
      const meta = { ...data.meta, reviewsByDay: action.data.meta.reviewsByDay }
      if (meta.reviewsByDay === undefined) delete meta.reviewsByDay
      const { data: clean } = sanitizeRefs({ ...action.data, meta, sessions: dropForeignRunning(action.data.sessions, data.sessions) })
      return withActivity(clean, action.activity)
    }
    case 'data/merge':
      return withActivity(mergeData(data, action.incoming).data, action.activity)
    case 'data/removeSamples': {
      const kept: AppData = {
        ...data,
        notes: data.notes.filter((n) => !n.isSample),
        skills: data.skills.filter((s) => !s.isSample),
        workflows: data.workflows.filter((w) => !w.isSample),
        resources: data.resources.filter((r) => !r.isSample),
      }
      return sanitizeRefs(kept).data
    }
    case 'data/clearAll':
    {
      const meta = { ...data.meta }
      delete meta.reviewsByDay
      return { ...data, meta, topics: [], notes: [], skills: [], workflows: [], resources: [], sessions: [], cards: [], activity: [] }
    }
  }
}
