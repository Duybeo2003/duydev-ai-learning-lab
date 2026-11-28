import type {
  ActivityKind,
  NoteStatus,
  Outcome,
  SkillRunMode,
  SkillStatus,
  StepKind,
  TopicStatus,
  WorkflowStatus,
} from './types'

/** Tông màu dùng chung cho Badge; luôn đi kèm chữ, không chỉ dựa vào màu. */
export type Tone = 'slate' | 'blue' | 'green' | 'amber' | 'violet' | 'rose' | 'orange' | 'teal'

interface Label {
  label: string
  tone: Tone
}

export const TOPIC_STATUS: Record<TopicStatus, Label> = {
  not_started: { label: 'Chưa bắt đầu', tone: 'slate' },
  in_progress: { label: 'Đang học', tone: 'blue' },
  done: { label: 'Hoàn thành', tone: 'green' },
}

export const NOTE_STATUS: Record<NoteStatus, Label> = {
  draft: { label: 'Nháp', tone: 'slate' },
  review: { label: 'Cần ôn lại', tone: 'amber' },
  understood: { label: 'Đã hiểu', tone: 'green' },
}

export const SKILL_STATUS: Record<SkillStatus, Label> = {
  idea: { label: 'Ý tưởng', tone: 'slate' },
  drafting: { label: 'Đang viết', tone: 'blue' },
  testing: { label: 'Đang thử', tone: 'violet' },
  verified: { label: 'Đã kiểm chứng', tone: 'green' },
  needs_fix: { label: 'Cần sửa', tone: 'rose' },
}

export const WORKFLOW_STATUS: Record<WorkflowStatus, Label> = {
  idea: { label: 'Ý tưởng', tone: 'slate' },
  building: { label: 'Đang xây dựng', tone: 'blue' },
  testing: { label: 'Đang thử nghiệm', tone: 'violet' },
  active: { label: 'Hoạt động', tone: 'green' },
  needs_fix: { label: 'Cần sửa', tone: 'rose' },
}

export const STEP_KIND: Record<StepKind, Label & { hint: string }> = {
  action: { label: 'Xử lý', tone: 'slate', hint: 'Bước xử lý thông thường (không dùng AI)' },
  ai: { label: 'AI', tone: 'violet', hint: 'Bước gọi mô hình AI, kèm prompt' },
  human_review: { label: 'Người kiểm tra', tone: 'amber', hint: 'Human-in-the-loop: con người kiểm tra, chỉnh sửa' },
  condition: { label: 'Rẽ nhánh', tone: 'orange', hint: 'Điều kiện rẽ nhánh Đúng / Sai' },
}

export const OUTCOME: Record<Outcome, Label> = {
  success: { label: 'Đạt', tone: 'green' },
  partial: { label: 'Đạt một phần', tone: 'amber' },
  failed: { label: 'Không đạt', tone: 'rose' },
}

/** Nhãn riêng cho lần chạy workflow (Thành công / Một phần / Thất bại). */
export const WORKFLOW_OUTCOME: Record<Outcome, Label> = {
  success: { label: 'Thành công', tone: 'green' },
  partial: { label: 'Một phần', tone: 'amber' },
  failed: { label: 'Thất bại', tone: 'rose' },
}

export const RUN_MODE: Record<SkillRunMode, Label> = {
  with_skill: { label: 'Có dùng skill', tone: 'teal' },
  baseline: { label: 'Đối chứng (không dùng skill)', tone: 'slate' },
}

export const ACTIVITY_VERB: Record<ActivityKind, string> = {
  note_created: 'Ghi bài học',
  note_updated: 'Cập nhật bài học',
  note_deleted: 'Chuyển bài học vào thùng rác',
  note_restored: 'Khôi phục bài học',
  note_reviewed: 'Ôn bài',
  journal_created: 'Viết nhật ký',
  task_done: 'Xong việc',
  skill_restored: 'Khôi phục skill',
  workflow_restored: 'Khôi phục workflow',
  resource_created: 'Thêm tài liệu',
  resource_updated: 'Cập nhật tài liệu',
  resource_deleted: 'Chuyển tài liệu vào thùng rác',
  resource_restored: 'Khôi phục tài liệu',
  session_recorded: 'Ghi phiên học',
  item_purged: 'Xóa vĩnh viễn',
  topic_created: 'Thêm chủ đề',
  topic_updated: 'Sửa chủ đề',
  topic_status_changed: 'Đổi trạng thái chủ đề',
  topic_deleted: 'Xóa chủ đề',
  skill_created: 'Thêm skill',
  skill_updated: 'Cập nhật skill',
  skill_status_changed: 'Đổi trạng thái skill',
  skill_test_recorded: 'Ghi lần thử skill',
  skill_deleted: 'Chuyển skill vào thùng rác',
  workflow_created: 'Thêm workflow',
  workflow_updated: 'Cập nhật workflow',
  workflow_test_recorded: 'Ghi lần chạy workflow',
  workflow_deleted: 'Chuyển workflow vào thùng rác',
  data_imported: 'Nhập dữ liệu',
  data_migrated: 'Chuyển đổi dữ liệu',
}

/** Gợi ý nền tảng theo trang Agent Skills overview (cho phép tự nhập thêm). */
export const PLATFORM_SUGGESTIONS = ['claude.ai', 'Claude Code', 'Claude API', 'Claude Managed Agents']
