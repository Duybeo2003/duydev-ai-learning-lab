import type { ID, ISODateTime, StudySession } from './types'

/** Tối đa một phiên ghi được (24 giờ) — phiên quên dừng nhiều ngày không làm sai số liệu. */
export const MAX_SESSION_MINUTES = 24 * 60

/** Số phút (làm tròn) giữa hai thời điểm, kẹp trong 0..24 giờ. */
export function minutesBetween(start: ISODateTime, end: ISODateTime): number {
  const ms = Date.parse(end) - Date.parse(start)
  if (!Number.isFinite(ms) || ms <= 0) return 0
  return Math.min(MAX_SESSION_MINUTES, Math.round(ms / 60_000))
}

export function runningSession(sessions: StudySession[]): StudySession | null {
  return sessions.find((s) => s.endedAt === null) ?? null
}

/** Tổng phút đã ghi (chỉ phiên đã dừng), có thể lọc theo chủ đề. */
export function totalMinutes(sessions: StudySession[], topicId?: ID | null): number {
  return sessions
    .filter((s) => s.endedAt !== null && (topicId === undefined || s.topicId === topicId))
    .reduce((sum, s) => sum + s.minutes, 0)
}

/** "1 giờ 25 phút", "40 phút", "0 phút". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} phút`
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`
}

/** Đồng hồ đang chạy "mm:ss" hoặc "h:mm:ss". */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`
}
