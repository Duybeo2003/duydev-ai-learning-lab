import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { formatLocalDate } from '../../domain/format'
import { formatMinutes } from '../../domain/sessions'
import { currentStreak, heatmap, lastDays, statsByDay, type DayStats, type HeatCell } from '../../domain/streak'
import { useAppData } from '../../state/AppDataProvider'
import { SessionList } from '../sessions/SessionList'
import { useToday } from '../shared/useToday'

/**
 * "Tuần này" — áp dụng skill dataviz:
 * - con số đứng một mình là ô số (nhãn viết thường, giá trị semibold, chữ số tỉ lệ), không vẽ biểu đồ;
 * - lịch nhiệt 12 tuần: thang ordinal MỘT sắc (xanh ngọc của hệ màu), đậm dần theo phút học; thang sáng và tối
 *   chọn riêng, đã chạy validate_palette.js --ordinal (đều PASS); ô có khe 3px màu nền;
 * - có chú giải thang màu, dòng chỉ số theo ô đang rê/chọn (chuột và phím mũi tên như nhau), và bảng dữ liệu thay thế;
 * - chữ luôn dùng màu chữ, không dùng màu dữ liệu.
 */
const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']
const ROW_LABELS = ['T2', '', 'T4', '', 'T6', '', '']

function describeDay(cell: HeatCell): string {
  const s = cell.stats
  const parts = [s.minutes > 0 ? formatMinutes(s.minutes) : 'chưa ghi phút học']
  if (s.notes) parts.push(`${s.notes} ghi chú mới`)
  if (s.tasks) parts.push(`${s.tasks} việc xong`)
  if (s.reviews) parts.push(`${s.reviews} lần ôn`)
  return parts.join(' · ')
}

function StatTile({ label, value, testId, children }: { label: string; value: ReactNode; testId: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-3" data-testid={testId}>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-semibold tracking-tight tabular-nums" data-testid={`${testId}-value`}>
        {value}
      </p>
      {children ? <p className="text-sm text-muted">{children}</p> : null}
    </div>
  )
}

export function WeekStats() {
  const { data } = useAppData()
  const today = useToday()
  const byDay = useMemo(() => statsByDay(data), [data])
  const week = lastDays(byDay, today, 7)
  const streak = currentStreak(byDay, today)
  const grid = useMemo(() => heatmap(byDay, today, 12), [byDay, today])

  return (
    <section aria-labelledby="week-title" className="mt-10" data-testid="week-stats">
      <h2 id="week-title" className="text-xl font-semibold tracking-tight sm:text-2xl">
        Tuần này
      </h2>
      <p className="mt-1 text-sm text-muted">7 ngày gần nhất, chỉ tính phiên học, ghi chú, việc và lần ôn do bạn ghi. Nội dung minh họa không được tính.</p>
      <div className="mt-3 grid grid-cols-2 gap-x-6 border-y border-line sm:grid-cols-3 lg:grid-cols-6">
        <StatTile label="Thời gian học" value={formatMinutes(week.minutes)} testId="week-minutes" />
        <StatTile label="Ngày có học" value={`${week.activeDays}/7`} testId="week-days" />
        <StatTile label="Chuỗi ngày học" value={`${streak} ngày`} testId="week-streak" />
        <StatTile label="Ghi chú mới" value={week.notes} testId="week-notes" />
        <StatTile label="Việc đã xong" value={week.tasks} testId="week-tasks" />
        <StatTile label="Lần ôn" value={week.reviews} testId="week-reviews" />
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
        <Heatmap grid={grid} today={today} />
        <div>
          <h3 className="mb-2 font-semibold">Phiên học gần đây</h3>
          <SessionList limit={3} />
        </div>
      </div>
    </section>
  )
}

function Heatmap({ grid, today }: { grid: HeatCell[][]; today: string }) {
  const weeks = grid.length
  const todayPos = useMemo(() => {
    const w = grid.findIndex((col) => col.some((c) => c.date === today))
    return { w: Math.max(0, w), d: Math.max(0, grid[Math.max(0, w)].findIndex((c) => c.date === today)) }
  }, [grid, today])
  const [active, setActive] = useState<{ w: number; d: number } | null>(null)
  const pos = active ?? todayPos
  const cell = grid[pos.w]?.[pos.d] ?? grid[todayPos.w][todayPos.d]
  const activeDays = grid.flat().filter((c) => !c.future && c.level > 0).length
  const totalMinutes = grid.flat().reduce((sum, c) => sum + c.stats.minutes, 0)

  // Nhãn tháng ở cột có ngày đầu tháng (hoặc cột đầu tiên).
  const monthLabels = grid.map((col, w) => {
    const first = col.find((c) => c.date.endsWith('-01'))
    if (w === 0) return `Th${Number(col[0].date.slice(5, 7))}`
    return first ? `Th${Number(first.date.slice(5, 7))}` : ''
  })

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const delta = move[e.key]
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      setActive(e.key === 'End' ? todayPos : { w: 0, d: 0 })
      return
    }
    if (!delta) return
    e.preventDefault()
    const w = Math.min(weeks - 1, Math.max(0, pos.w + delta[0]))
    const d = Math.min(6, Math.max(0, pos.d + delta[1]))
    if (grid[w][d].future) return
    setActive({ w, d })
  }

  const weekday = WEEKDAYS[pos.d]
  return (
    <div>
      <div
        role="group"
        tabIndex={0}
        aria-label={`Lịch học 12 tuần: ${activeDays} ngày có học, tổng ${formatMinutes(totalMinutes)}. Dùng phím mũi tên để xem từng ngày.`}
        aria-describedby="heatmap-readout"
        onKeyDown={onKey}
        onPointerLeave={() => setActive(null)}
        className="rounded-md p-1 focus-visible:outline-2"
        data-testid="heatmap"
      >
        <div className="grid gap-[3px]" style={{ gridTemplateColumns: `1.5rem repeat(${weeks}, minmax(0, 1fr))` }} aria-hidden>
          <span />
          {monthLabels.map((m, w) => (
            <span key={w} className="h-4 overflow-visible whitespace-nowrap text-[0.7rem] leading-4 text-muted">
              {m}
            </span>
          ))}
          {Array.from({ length: 7 }, (_, d) => (
            <Row key={d} d={d} grid={grid} pos={pos} today={today} onHover={(w) => setActive({ w, d })} />
          ))}
        </div>
      </div>
      <p id="heatmap-readout" className="mt-2 min-h-[1.5rem] text-sm" aria-live="polite" data-testid="heatmap-readout">
        <span className="font-medium">
          {weekday}, {formatLocalDate(cell.date)}
          {cell.date === today ? ' (hôm nay)' : ''}:
        </span>{' '}
        <span className="text-muted">{describeDay(cell)}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>Ít</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <span key={l} className={`heat-cell heat-${l} inline-block size-3`} aria-hidden />
        ))}
        <span>Nhiều</span>
        <span className="basis-full sm:basis-auto">Màu theo phút học: dưới 30, 30–59, 60–119, từ 120 phút. Ngày có hoạt động mà chưa ghi phút: mức nhạt nhất.</span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted hover:text-ink">Xem dạng bảng</summary>
        <WeekTable grid={grid} />
      </details>
    </div>
  )
}

function Row({ d, grid, pos, today, onHover }: { d: number; grid: HeatCell[][]; pos: { w: number; d: number }; today: string; onHover: (w: number) => void }) {
  return (
    <>
      <span className="text-[0.7rem] leading-none text-muted self-center">{ROW_LABELS[d]}</span>
      {grid.map((col, w) => {
        const c = col[d]
        const selected = pos.w === w && pos.d === d
        return (
          <span
            key={c.date}
            data-date={c.date}
            data-level={c.level}
            onPointerEnter={c.future ? undefined : () => onHover(w)}
            className={`heat-cell aspect-square ${c.future ? 'heat-future' : `heat-${c.level}`} ${selected ? 'heat-selected' : ''} ${c.date === today ? 'heat-today' : ''}`}
          />
        )
      })}
    </>
  )
}

function WeekTable({ grid }: { grid: HeatCell[][] }) {
  const rows = [...grid].reverse().map((col) => {
    const past = col.filter((c) => !c.future)
    const sum = past.reduce<DayStats>(
      (s, c) => ({ minutes: s.minutes + c.stats.minutes, notes: s.notes + c.stats.notes, tasks: s.tasks + c.stats.tasks, reviews: s.reviews + c.stats.reviews }),
      { minutes: 0, notes: 0, tasks: 0, reviews: 0 },
    )
    return { start: col[0].date, active: past.filter((c) => c.level > 0).length, ...sum }
  })
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full min-w-[28rem] text-left text-sm tabular-nums" data-testid="heatmap-table">
        <caption className="sr-only">Hoạt động học theo tuần, 12 tuần gần nhất</caption>
        <thead className="text-muted">
          <tr className="border-b border-line">
            <th className="py-1.5 pr-3 font-medium">Tuần từ</th>
            <th className="py-1.5 pr-3 font-medium">Phút học</th>
            <th className="py-1.5 pr-3 font-medium">Ngày có học</th>
            <th className="py-1.5 pr-3 font-medium">Ghi chú</th>
            <th className="py-1.5 pr-3 font-medium">Việc xong</th>
            <th className="py-1.5 font-medium">Lần ôn</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.start} className="border-b border-line/60">
              <td className="py-1.5 pr-3">{formatLocalDate(r.start)}</td>
              <td className="py-1.5 pr-3">{r.minutes}</td>
              <td className="py-1.5 pr-3">{r.active}</td>
              <td className="py-1.5 pr-3">{r.notes}</td>
              <td className="py-1.5 pr-3">{r.tasks}</td>
              <td className="py-1.5">{r.reviews}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
