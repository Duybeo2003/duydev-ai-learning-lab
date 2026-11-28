import { makeActivity, newSession, nowIso } from '../domain/factories'
import type { SyncItem } from '../storage/syncMerge'
import { minutesBetween } from '../domain/sessions'
import { scheduleNext, type ReviewOutcome } from '../domain/review'
import type { Card } from '../domain/cards'
import { OUTCOME, SKILL_STATUS, TOPIC_STATUS, WORKFLOW_OUTCOME } from '../domain/labels'
import type {
  ActivityEvent,
  ActivityKind,
  AppData,
  CardState,
  ID,
  LocalDate,
  Note,
  Resource,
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
import type { Action } from './reducer'

/**
 * Tạo action kèm id/thời gian/sự kiện hoạt động (reducer giữ thuần).
 * Nội dung minh họa (isSample) không được ghi vào hoạt động.
 */
function event(
  sample: boolean,
  kind: ActivityKind,
  title: string,
  options: { entityId?: ID; detail?: string; at?: string } = {},
): ActivityEvent | null {
  return sample ? null : makeActivity(kind, title, options)
}

const TRASH_EVENT: Record<TrashCollection, { deleted: ActivityKind; restored: ActivityKind }> = {
  notes: { deleted: 'note_deleted', restored: 'note_restored' },
  skills: { deleted: 'skill_deleted', restored: 'skill_restored' },
  workflows: { deleted: 'workflow_deleted', restored: 'workflow_restored' },
  resources: { deleted: 'resource_deleted', restored: 'resource_restored' },
}

export const actions = {
  createTopic(topic: Topic): Action {
    return { type: 'topic/create', topic, activity: event(false, 'topic_created', topic.title, { entityId: topic.id }) }
  },
  updateTopic(topic: Topic): Action {
    return { type: 'topic/update', topic, activity: event(false, 'topic_updated', topic.title, { entityId: topic.id }) }
  },
  setTopicStatus(topic: Topic, status: TopicStatus): Action {
    const at = nowIso()
    return {
      type: 'topic/setStatus',
      id: topic.id,
      status,
      at,
      activity: event(false, 'topic_status_changed', topic.title, {
        entityId: topic.id,
        detail: `${TOPIC_STATUS[topic.status].label} → ${TOPIC_STATUS[status].label}`,
        at,
      }),
    }
  },
  moveTopic(id: ID, direction: -1 | 1): Action {
    return { type: 'topic/move', id, direction, at: nowIso() }
  },
  deleteTopic(topic: Topic, affected: { notes: number; skills: number; workflows: number; resources?: number }): Action {
    const parts = [
      affected.notes && `${affected.notes} ghi chú`,
      affected.skills && `${affected.skills} skill`,
      affected.workflows && `${affected.workflows} workflow`,
      affected.resources && `${affected.resources} tài liệu`,
    ].filter(Boolean)
    return {
      type: 'topic/delete',
      id: topic.id,
      at: nowIso(),
      activity: event(false, 'topic_deleted', topic.title, {
        detail: parts.length ? `${parts.join(', ')} chuyển về "Chưa phân loại"` : undefined,
      }),
    }
  },
  addTopics(topics: Topic[]): Action {
    return {
      type: 'topic/addMany',
      topics,
      activity: topics.length ? event(false, 'topic_created', `${topics.length} chủ đề gợi ý`) : null,
    }
  },

  createNote(note: Note): Action {
    const kind = note.kind === 'journal' ? 'journal_created' : 'note_created'
    return { type: 'note/create', note, activity: event(note.isSample, kind, note.title, { entityId: note.id }) }
  },
  /** quiet: không ghi hoạt động (tự lưu liên tục không làm ngập nhật ký). */
  updateNote(note: Note, options: { quiet?: boolean } = {}): Action {
    return {
      type: 'note/update',
      note,
      activity: options.quiet ? null : event(note.isSample, 'note_updated', note.title, { entityId: note.id }),
    }
  },
  setPinned(note: Note, pinned: boolean): Action {
    return { type: 'note/setPinned', id: note.id, pinned, at: nowIso() }
  },
  setFavorite(note: Note, favorite: boolean): Action {
    return { type: 'note/setFavorite', id: note.id, favorite, at: nowIso() }
  },

  addTask(topic: Topic, task: TopicTask): Action {
    return { type: 'task/add', topicId: topic.id, task, at: nowIso() }
  },
  renameTask(topic: Topic, task: TopicTask, title: string): Action {
    return { type: 'task/rename', topicId: topic.id, taskId: task.id, title, at: nowIso() }
  },
  setTaskDone(topic: Topic, task: TopicTask, done: boolean): Action {
    const at = nowIso()
    return {
      type: 'task/setDone',
      topicId: topic.id,
      taskId: task.id,
      done,
      at,
      activity: event(false, 'task_done', task.title, { entityId: topic.id, detail: topic.title, at }),
    }
  },
  moveTask(topic: Topic, task: TopicTask, direction: -1 | 1): Action {
    return { type: 'task/move', topicId: topic.id, taskId: task.id, direction, at: nowIso() }
  },
  deleteTask(topic: Topic, task: TopicTask): Action {
    return { type: 'task/delete', topicId: topic.id, taskId: task.id, at: nowIso() }
  },

  createResource(resource: Resource): Action {
    return {
      type: 'resource/create',
      resource,
      activity: event(resource.isSample, 'resource_created', resource.title, { entityId: resource.id }),
    }
  },
  updateResource(resource: Resource): Action {
    return {
      type: 'resource/update',
      resource,
      activity: event(resource.isSample, 'resource_updated', resource.title, { entityId: resource.id }),
    }
  },

  /** Chuyển vào thùng rác (xóa mềm) — liên kết được giữ để khôi phục nguyên vẹn. */
  moveToTrash(collection: TrashCollection, item: { id: ID; isSample: boolean }, title: string): Action {
    const at = nowIso()
    return { type: 'trash/move', collection, id: item.id, at, activity: event(item.isSample, TRASH_EVENT[collection].deleted, title, { at }) }
  },
  restoreFromTrash(collection: TrashCollection, item: { id: ID; isSample: boolean }, title: string): Action {
    const at = nowIso()
    return {
      type: 'trash/restore',
      collection,
      id: item.id,
      at,
      activity: event(item.isSample, TRASH_EVENT[collection].restored, title, { entityId: item.id, at }),
    }
  },
  /** Xóa vĩnh viễn (chỉ mục trong thùng rác); detail nêu số liên kết đã gỡ. */
  purgeFromTrash(collection: TrashCollection, item: { id: ID; isSample: boolean; deletedAt: string }, title: string, detail?: string): Action {
    const at = nowIso()
    return {
      type: 'trash/purge',
      collection,
      id: item.id,
      expectedDeletedAt: item.deletedAt,
      at,
      activity: event(item.isSample, 'item_purged', title, { detail, at }),
    }
  },
  startSession(topicId: ID | null): Action {
    return { type: 'session/start', session: newSession({ topicId }) }
  },
  stopSession(session: StudySession, topicTitle: string | null): Action {
    const now = nowIso()
    const minutes = minutesBetween(session.startedAt, now)
    // Phiên quên dừng quá 24 giờ: ghi tối đa 24 giờ và kết thúc đúng tại đó, để khoảng giờ khớp số phút.
    const capped = Date.parse(session.startedAt) + minutes * 60_000 < Date.parse(now) - 60_000
    const endedAt = capped ? new Date(Date.parse(session.startedAt) + minutes * 60_000).toISOString() : now
    return {
      type: 'session/stop',
      id: session.id,
      endedAt,
      minutes,
      // Dưới 1 phút: không tính, không ghi hoạt động.
      activity: minutes > 0 ? event(false, 'session_recorded', topicTitle ?? 'Phiên học', { detail: `${minutes} phút`, at: now }) : null,
    }
  },
  /** Thêm hoặc sửa tay một phiên đã kết thúc; base = bản chụp lúc mở hộp thoại (null = thêm mới). */
  saveSession(session: StudySession, base: string | null, topicTitle: string | null): Action {
    return {
      type: 'session/save',
      session: { ...session, updatedAt: nowIso() },
      base,
      activity: event(false, 'session_recorded', topicTitle ?? 'Phiên học', { detail: `${session.minutes} phút (thêm tay)` }),
    }
  },
  deleteSession(session: StudySession): Action {
    return { type: 'session/delete', id: session.id }
  },
  reviewNote(note: Note, outcome: ReviewOutcome, today: LocalDate): Action {
    const at = nowIso()
    return {
      type: 'review/note',
      noteId: note.id,
      review: scheduleNext(note.review, outcome, today),
      reviewedOn: note.isSample ? null : today,
      at,
      activity: event(note.isSample, 'note_reviewed', note.title, {
        entityId: note.id,
        detail: outcome === 'remembered' ? 'Nhớ rồi' : 'Chưa nhớ',
        at,
      }),
    }
  },
  /**
   * Bỏ khỏi hàng ôn. Hàng ôn đi cùng trạng thái "Cần ôn lại", nên ghi chú đang "Cần ôn lại" chuyển sang "Đã hiểu"
   * (chọn lại "Cần ôn lại" trong trình soạn thì vào hàng ôn lại).
   */
  removeFromReview(note: Note): Action {
    return {
      type: 'review/note',
      noteId: note.id,
      review: null,
      ...(note.status === 'review' ? { status: 'understood' as const } : {}),
      reviewedOn: null,
      at: nowIso(),
      activity: null,
    }
  },
  reviewCard(card: Card & { noteTitle: string }, state: CardState | null, outcome: ReviewOutcome, today: LocalDate): Action {
    const at = nowIso()
    const next = scheduleNext(state, outcome, today)
    return {
      type: 'review/card',
      state: { id: card.id, noteId: card.noteId, step: next.step, dueOn: next.dueOn, lastReviewedOn: next.lastReviewedOn, updatedAt: at },
      reviewedOn: today,
      // Ôn thẻ được đếm trong meta.reviewsByDay; không ghi mỗi thẻ một dòng hoạt động (tránh đẩy các hoạt động khác ra khỏi nhật ký).
      activity: null,
    }
  },
  /** Áp dụng dữ liệu nhận từ máy chủ đồng bộ (không ghi dòng hoạt động: đồng bộ là việc của hệ thống, không phải người dùng). */
  applySync(items: SyncItem[], replace = false, keepLocalOrder = false): Action {
    return { type: 'sync/apply', items, replace, keepLocalOrder, at: nowIso() }
  },
  recordBackup(exportedRevision: number): Action {
    return { type: 'meta/recordBackup', at: nowIso(), revision: exportedRevision }
  },

  createSkill(skill: Skill): Action {
    return { type: 'skill/create', skill, activity: event(skill.isSample, 'skill_created', skill.name, { entityId: skill.id }) }
  },
  updateSkill(before: Skill, skill: Skill): Action {
    const statusChanged = before.status !== skill.status
    return {
      type: 'skill/update',
      skill,
      activity: statusChanged
        ? event(skill.isSample, 'skill_status_changed', skill.name, {
            entityId: skill.id,
            detail: `${SKILL_STATUS[before.status].label} → ${SKILL_STATUS[skill.status].label}`,
          })
        : event(skill.isSample, 'skill_updated', skill.name, { entityId: skill.id }),
    }
  },
  /** base: null khi thêm mới; khi sửa là stableStringify(lần thử lúc mở hộp thoại). */
  saveSkillRun(skill: Skill, run: SkillTestRun, base: string | null): Action {
    const at = nowIso()
    const isNew = base === null
    return {
      type: 'skill/saveRun',
      skillId: skill.id,
      run,
      base,
      at,
      activity: isNew
        ? event(skill.isSample, 'skill_test_recorded', skill.name, {
            entityId: skill.id,
            detail: `${run.mode === 'baseline' ? 'Đối chứng' : 'Có dùng skill'} · ${OUTCOME[run.outcome].label}`,
            at,
          })
        : null,
    }
  },
  deleteSkillRun(skill: Skill, runId: ID): Action {
    return { type: 'skill/deleteRun', skillId: skill.id, runId, at: nowIso() }
  },
  verifySkill(skill: Skill, run: SkillTestRun): Action {
    const at = nowIso()
    return {
      type: 'skill/verify',
      skillId: skill.id,
      runId: run.id,
      at,
      activity: event(skill.isSample, 'skill_status_changed', skill.name, {
        entityId: skill.id,
        detail: `→ Đã kiểm chứng (lần thử ${run.testedOn})`,
        at,
      }),
    }
  },
  setLinkedNotes(skill: Skill, noteIds: ID[]): Action {
    return { type: 'skill/setLinkedNotes', skillId: skill.id, noteIds, at: nowIso() }
  },

  createWorkflow(workflow: Workflow): Action {
    return {
      type: 'workflow/create',
      workflow,
      activity: event(workflow.isSample, 'workflow_created', workflow.name, { entityId: workflow.id }),
    }
  },
  updateWorkflow(workflow: Workflow): Action {
    return {
      type: 'workflow/update',
      workflow,
      activity: event(workflow.isSample, 'workflow_updated', workflow.name, { entityId: workflow.id }),
    }
  },
  saveWorkflowRun(workflow: Workflow, run: WorkflowTestRun, base: string | null): Action {
    const at = nowIso()
    const isNew = base === null
    return {
      type: 'workflow/saveRun',
      workflowId: workflow.id,
      run,
      base,
      at,
      activity: isNew
        ? event(workflow.isSample, 'workflow_test_recorded', workflow.name, {
            entityId: workflow.id,
            detail: WORKFLOW_OUTCOME[run.outcome].label,
            at,
          })
        : null,
    }
  },
  deleteWorkflowRun(workflow: Workflow, runId: ID): Action {
    return { type: 'workflow/deleteRun', workflowId: workflow.id, runId, at: nowIso() }
  },

  replaceData(incoming: AppData, summary: string): Action {
    return { type: 'data/replace', data: incoming, activity: makeActivity('data_imported', 'Thay thế toàn bộ dữ liệu', { detail: summary }) }
  },
  mergeData(incoming: AppData, summary: string): Action {
    return { type: 'data/merge', incoming, activity: makeActivity('data_imported', 'Hợp nhất dữ liệu từ file', { detail: summary }) }
  },
  removeSamples(): Action {
    return { type: 'data/removeSamples' }
  },
  clearAll(): Action {
    return { type: 'data/clearAll' }
  },
}
