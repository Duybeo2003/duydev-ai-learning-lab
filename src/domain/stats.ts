import { isAlive } from './trash'
import type { ActivityEvent, AppData, ID, Note, Topic } from './types'

/** Số liệu Tổng quan — chỉ tính dữ liệu thật (isSample = false) và còn dùng (không nằm trong thùng rác). */
export interface OverviewStats {
  notesCount: number
  notesToReview: number
  topicsDone: number
  /** Mẫu số tiến độ = tổng số chủ đề hiện có (không cố định). */
  topicsTotal: number
  topicsInProgress: number
  skillsVerified: number
  skillsTotal: number
  workflowsTestedOk: number
  workflowsTotal: number
}

export function computeOverview(data: AppData): OverviewStats {
  const notes = data.notes.filter((n) => !n.isSample && isAlive(n))
  const skills = data.skills.filter((s) => !s.isSample && isAlive(s))
  const workflows = data.workflows.filter((w) => !w.isSample && isAlive(w))
  return {
    notesCount: notes.length,
    notesToReview: notes.filter((n) => n.status === 'review').length,
    topicsDone: data.topics.filter((t) => t.status === 'done').length,
    topicsTotal: data.topics.length,
    topicsInProgress: data.topics.filter((t) => t.status === 'in_progress').length,
    skillsVerified: skills.filter((s) => s.status === 'verified').length,
    skillsTotal: skills.length,
    workflowsTestedOk: workflows.filter((w) => w.testRuns.some((r) => r.outcome === 'success')).length,
    workflowsTotal: workflows.length,
  }
}

/** Tỉ lệ hoàn thành 0..1, hoặc null khi chưa có chủ đề nào (tránh chia cho 0). */
export function progressRatio(done: number, total: number): number | null {
  if (total <= 0) return null
  return Math.min(1, Math.max(0, done / total))
}

/** Chủ đề "Đang học" đầu tiên theo thứ tự lộ trình. */
export function currentTopic(topics: Topic[]): Topic | null {
  return topics.find((t) => t.status === 'in_progress') ?? null
}

/** Chủ đề "Chưa bắt đầu" đầu tiên — gợi ý khi chưa có chủ đề đang học. */
export function nextTopicToStart(topics: Topic[]): Topic | null {
  return topics.find((t) => t.status === 'not_started') ?? null
}

/** Bài học thật được cập nhật gần nhất của một chủ đề. */
export function latestNoteForTopic(notes: Note[], topicId: ID): Note | null {
  let best: Note | null = null
  for (const note of notes) {
    if (note.isSample || !isAlive(note) || note.topicId !== topicId) continue
    if (!best || note.updatedAt > best.updatedAt) best = note
  }
  return best
}

export function recentActivity(activity: ActivityEvent[], limit = 8): ActivityEvent[] {
  return [...activity].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, limit)
}

/** Số bài học và skill thật gắn với chủ đề. */
export function topicCounts(data: AppData, topicId: ID): { notes: number; skills: number } {
  return {
    notes: data.notes.filter((n) => !n.isSample && isAlive(n) && n.topicId === topicId).length,
    skills: data.skills.filter((s) => !s.isSample && isAlive(s) && s.topicId === topicId).length,
  }
}

export function sampleCounts(data: AppData): { notes: number; skills: number; workflows: number; resources: number } {
  return {
    notes: data.notes.filter((n) => n.isSample).length,
    skills: data.skills.filter((s) => s.isSample).length,
    workflows: data.workflows.filter((w) => w.isSample).length,
    resources: data.resources.filter((r) => r.isSample).length,
  }
}
