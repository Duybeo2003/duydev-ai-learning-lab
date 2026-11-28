import type { ISODateTime, LocalDate } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** Ngày theo giờ địa phương của một thời điểm ISO (không dùng toISOString vì lệch ngày ở UTC+7). */
export function localDateOfIso(iso: ISODateTime): LocalDate {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Cộng (hoặc trừ) số ngày vào một ngày "YYYY-MM-DD" (tính theo lịch, không lệch vì giờ mùa hè). */
export function addDays(date: LocalDate, days: number): LocalDate {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + days))
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`
}

/** Số ngày từ a tới b (b − a). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  const toUtc = (s: LocalDate) => {
    const [y, m, d] = s.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000)
}

/** Thứ trong tuần, thứ Hai = 0 … Chủ nhật = 6. */
export function weekdayMondayFirst(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

/** "HH:MM" theo giờ địa phương của một thời điểm ISO. */
export function localTimeOfIso(iso: ISODateTime): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Ghép ngày + giờ địa phương thành thời điểm ISO (UTC). Trả null nếu ngày/giờ không hợp lệ. */
export function isoFromLocal(date: LocalDate, time: string): ISODateTime | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const value = new Date(y, m - 1, d, hh, mm)
  if (Number.isNaN(value.getTime()) || value.getDate() !== d || value.getMonth() !== m - 1) return null
  return value.toISOString()
}
