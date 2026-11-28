import { Play, Square, Timer } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { formatElapsed } from '../../domain/sessions'
import type { ID } from '../../domain/types'
import { useNow, useSessionControls } from './useSessions'

/** Đồng hồ phiên đang chạy, hiện trên thanh bên (máy tính) và đầu trang (điện thoại). */
export function SessionIndicator({ compact = false }: { compact?: boolean }) {
  const { running, runningTopicTitle, stop, busy, writable } = useSessionControls()
  const now = useNow(running !== null)
  if (!running) return null
  const elapsed = formatElapsed(now - Date.parse(running.startedAt))
  const label = runningTopicTitle ?? 'Phiên học'
  const href = running.topicId ? `#/roadmap/${running.topicId}` : '#/'

  if (compact) {
    return (
      <div className="ml-auto flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft py-0.5 pl-2.5 pr-0.5 text-sm" data-testid="session-indicator">
        <a href={href} className="flex items-center gap-1 font-medium tabular-nums text-accent-strong" aria-label={`Phiên học đang chạy: ${label}, ${elapsed}`}>
          <Timer size={15} aria-hidden />
          {elapsed}
        </a>
        <button
          type="button"
          onClick={stop}
          disabled={busy || !writable}
          aria-label="Dừng phiên học"
          className="grid size-8 place-items-center rounded-full text-accent-strong hover:bg-accent/15 disabled:opacity-50"
        >
          <Square size={14} aria-hidden fill="currentColor" />
        </button>
      </div>
    )
  }

  return (
    <section aria-label="Phiên học đang chạy" className="rounded-lg border border-accent/40 bg-accent-soft p-3 text-sm" data-testid="session-indicator">
      <p className="flex items-center gap-1.5 text-accent-strong">
        <Timer size={15} aria-hidden />
        <span className="font-semibold tabular-nums">{elapsed}</span>
      </p>
      <a href={href} className="mt-0.5 block truncate text-ink hover:text-accent-strong" title={label}>
        {label}
      </a>
      <Button size="sm" className="mt-2 w-full" onClick={stop} disabled={busy || !writable} icon={<Square size={14} aria-hidden />}>
        Dừng phiên học
      </Button>
    </section>
  )
}

/** Nút "Bắt đầu học" / "Dừng phiên học" cho một chủ đề (hoặc không gắn chủ đề). */
export function SessionButton({ topicId, size = 'md' }: { topicId: ID | null; size?: 'sm' | 'md' }) {
  const { running, runningTopicTitle, start, stop, busy, writable } = useSessionControls()
  if (running && running.topicId === topicId) {
    return (
      <Button size={size} onClick={stop} disabled={busy || !writable} icon={<Square size={15} aria-hidden />}>
        Dừng phiên học
      </Button>
    )
  }
  return (
    <Button
      size={size}
      variant="primary"
      onClick={() => start(topicId)}
      disabled={busy || !writable || running !== null}
      title={running ? `Đang có phiên học chạy${runningTopicTitle ? ` (${runningTopicTitle})` : ''}. Dừng phiên đó trước.` : undefined}
      icon={<Play size={15} aria-hidden />}
    >
      Bắt đầu học
    </Button>
  )
}
