import { BookOpen, Database, FlaskConical, Map as MapIcon, Workflow } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, SectionHeader } from '../../components/ui/Layout'
import { ACTIVITY_VERB } from '../../domain/labels'
import { computeOverview, progressRatio, recentActivity } from '../../domain/stats'
import { formatDateTime, relativeTime } from '../../domain/format'
import type { ActivityEvent, AppData } from '../../domain/types'
import { useAppData } from '../../state/AppDataProvider'

/**
 * Áp dụng dataviz: hàng KPI gồm các ô số (nhãn viết thường, giá trị sans semibold, chữ số tỉ lệ),
 * thanh tiến độ cùng dải màu (vạch nhấn trên nền nhấn nhạt), chữ luôn dùng màu chữ.
 */
function StatTile({ label, value, children, testId }: { label: string; value: ReactNode; children?: ReactNode; testId: string }) {
  return (
    <div className="flex flex-col gap-1 px-0 py-5 sm:px-6 lg:first:pl-0" data-testid={testId}>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-3xl font-semibold tracking-tight" data-testid={`${testId}-value`}>
        {value}
      </p>
      {children ? <div className="text-sm text-muted">{children}</div> : null}
    </div>
  )
}

function Meter({ done, total }: { done: number; total: number }) {
  const ratio = progressRatio(done, total)
  if (ratio === null) return null
  return (
    <div
      role="progressbar"
      aria-label="Tiến độ lộ trình"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} trên ${total} chủ đề hoàn thành`}
      className="mt-1 h-2 w-full max-w-56 overflow-hidden rounded-full bg-accent-soft"
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(ratio * 100)}%` }} />
    </div>
  )
}

function activityHref(data: AppData, event: ActivityEvent): string | null {
  const id = event.entityId
  if (!id) return null
  if (data.notes.some((n) => n.id === id)) return `#/notes/${id}`
  if (data.skills.some((s) => s.id === id)) return `#/skills/${id}`
  if (data.workflows.some((w) => w.id === id)) return `#/workflows/${id}`
  if (data.topics.some((t) => t.id === id)) return `#/roadmap/${id}`
  return null
}

function activityIcon(kind: ActivityEvent['kind']) {
  if (kind.startsWith('note')) return BookOpen
  if (kind.startsWith('topic')) return MapIcon
  if (kind.startsWith('skill')) return FlaskConical
  if (kind.startsWith('workflow')) return Workflow
  return Database
}

export function OverviewSection() {
  const { data } = useAppData()
  const stats = computeOverview(data)
  const events = recentActivity(data.activity, 8)
  const now = Date.now()

  return (
    <section id="overview" aria-labelledby="overview-title" className="mt-14">
      <SectionHeader
        level={2}
        id="overview-title"
        title="Tổng quan học tập"
        description="Số liệu tính từ dữ liệu bạn đã ghi. Nội dung minh họa không được tính."
      />
      <div className="grid grid-cols-1 divide-y divide-line border-y border-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <StatTile label="Bài học đã ghi" value={stats.notesCount} testId="stat-notes">
          {stats.notesToReview > 0 ? (
            <a href="#/notes?status=review" className="text-accent-strong underline-offset-2 hover:underline">
              Cần ôn lại: {stats.notesToReview}
            </a>
          ) : (
            'Chưa có bài cần ôn lại'
          )}
        </StatTile>
        <StatTile
          label="Chủ đề hoàn thành"
          value={stats.topicsTotal === 0 ? 'Chưa có chủ đề' : `${stats.topicsDone}/${stats.topicsTotal}`}
          testId="stat-topics"
        >
          <Meter done={stats.topicsDone} total={stats.topicsTotal} />
          <p className="mt-1.5">Trên tổng số chủ đề hiện có trong lộ trình</p>
        </StatTile>
        <StatTile label="Skill đã kiểm chứng" value={stats.skillsVerified} testId="stat-skills">
          Gắn với một lần thử Đạt trên nội dung hiện tại, trong {stats.skillsTotal} skill
        </StatTile>
        <StatTile label="Workflow thử nghiệm thành công" value={stats.workflowsTestedOk} testId="stat-workflows">
          Có ít nhất một lần chạy Thành công do bạn ghi, trong {stats.workflowsTotal} workflow
        </StatTile>
      </div>

      <div className="mt-10">
        <h3 className="text-lg font-semibold">Hoạt động gần đây</h3>
        {events.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="Chưa có hoạt động nào">
              Khi bạn ghi bài, đổi trạng thái chủ đề, thêm skill hay ghi kết quả chạy workflow, hoạt động sẽ hiện ở đây.
            </EmptyState>
          </div>
        ) : (
          <ol className="mt-3 divide-y divide-line" data-testid="activity-list">
            {events.map((event) => {
              const Icon = activityIcon(event.kind)
              const href = activityHref(data, event)
              return (
                <li key={event.id} className="flex items-start gap-3 py-3">
                  <Icon size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="break-anywhere">
                      <span className="text-muted">{ACTIVITY_VERB[event.kind]}: </span>
                      {href ? (
                        <a href={href} className="font-medium text-ink underline-offset-2 hover:underline">
                          {event.title}
                        </a>
                      ) : (
                        <span className="font-medium">{event.title}</span>
                      )}
                    </p>
                    {event.detail ? <p className="text-sm text-muted break-anywhere">{event.detail}</p> : null}
                  </div>
                  <time dateTime={event.at} title={formatDateTime(event.at)} className="shrink-0 text-sm text-muted">
                    {relativeTime(event.at, now)}
                  </time>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </section>
  )
}
