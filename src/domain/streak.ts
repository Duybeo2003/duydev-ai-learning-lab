import { addDays, daysBetween, localDateOfIso, weekdayMondayFirst } from './dates'
import { isAlive } from './trash'
import type { AppData, LocalDate } from './types'

/**
 * Hoạt động học theo ngày — chỉ dữ liệu thật do người dùng tạo:
 * - phút học: phiên học đã dừng (tính vào ngày bắt đầu);
 * - số việc học: ghi chú tạo mới (không phải mẫu, còn dùng), việc trong chủ đề đã xong, lần ôn (meta.reviewsByDay).
 */
export interface DayStats {
  minutes: number
  notes: number
  tasks: number
  reviews: number
}

const empty = (): DayStats => ({ minutes: 0, notes: 0, tasks: 0, reviews: 0 })

export function statsByDay(data: AppData): Map<LocalDate, DayStats> {
  const map = new Map<LocalDate, DayStats>()
  const at = (date: LocalDate) => {
    let s = map.get(date)
    if (!s) {
      s = empty()
      map.set(date, s)
    }
    return s
  }
  for (const s of data.sessions) if (s.endedAt !== null && s.minutes > 0) at(localDateOfIso(s.startedAt)).minutes += s.minutes
  for (const n of data.notes) if (!n.isSample && isAlive(n)) at(localDateOfIso(n.createdAt)).notes += 1
  for (const t of data.topics) for (const task of t.tasks) if (task.done && task.doneAt) at(localDateOfIso(task.doneAt)).tasks += 1
  // Lần ôn: bộ đếm theo ngày trong meta (không lấy từ nhật ký hoạt động vì nhật ký bị cắt bớt).
  for (const [day, n] of Object.entries(data.meta.reviewsByDay ?? {})) if (n > 0) at(day).reviews += n
  return map
}

export function isActive(s: DayStats | undefined): boolean {
  return Boolean(s && (s.minutes > 0 || s.notes > 0 || s.tasks > 0 || s.reviews > 0))
}

/** Chuỗi ngày học liên tiếp tính tới hôm nay (hôm nay chưa học thì tính tới hôm qua, chưa đứt chuỗi). */
export function currentStreak(byDay: Map<LocalDate, DayStats>, today: LocalDate): number {
  let day = isActive(byDay.get(today)) ? today : addDays(today, -1)
  let count = 0
  while (isActive(byDay.get(day))) {
    count += 1
    day = addDays(day, -1)
  }
  return count
}

/** Cộng dồn 7 ngày gần nhất (gồm hôm nay). */
export function lastDays(byDay: Map<LocalDate, DayStats>, today: LocalDate, days = 7): DayStats & { activeDays: number } {
  const sum = { ...empty(), activeDays: 0 }
  for (let i = 0; i < days; i++) {
    const s = byDay.get(addDays(today, -i))
    if (!s) continue
    sum.minutes += s.minutes
    sum.notes += s.notes
    sum.tasks += s.tasks
    sum.reviews += s.reviews
    if (isActive(s)) sum.activeDays += 1
  }
  return sum
}

export interface HeatCell {
  date: LocalDate
  /** 0 = không học; 1..4 = mức đậm dần (theo phút học, hoặc có hoạt động mà chưa ghi phút = mức 1). */
  level: 0 | 1 | 2 | 3 | 4
  stats: DayStats
  future: boolean
}

/** Mức đậm theo phút: 1–29 → 1 (hoặc có hoạt động khác), 30–59 → 2, 60–119 → 3, ≥120 → 4. */
export function levelOf(s: DayStats | undefined): HeatCell['level'] {
  if (!s || !isActive(s)) return 0
  if (s.minutes >= 120) return 4
  if (s.minutes >= 60) return 3
  if (s.minutes >= 30) return 2
  return 1
}

/** Lưới lịch nhiệt: `weeks` cột (tuần, thứ Hai đầu cột), cột cuối chứa hôm nay. */
export function heatmap(byDay: Map<LocalDate, DayStats>, today: LocalDate, weeks = 12): HeatCell[][] {
  const lastMonday = addDays(today, -weekdayMondayFirst(today))
  const firstMonday = addDays(lastMonday, -(weeks - 1) * 7)
  const columns: HeatCell[][] = []
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = []
    for (let d = 0; d < 7; d++) {
      const date = addDays(firstMonday, w * 7 + d)
      const stats = byDay.get(date) ?? empty()
      const future = daysBetween(today, date) > 0
      col.push({ date, level: future ? 0 : levelOf(stats), stats, future })
    }
    columns.push(col)
  }
  return columns
}
