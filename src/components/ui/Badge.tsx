import type { ReactNode } from 'react'
import type { Tone } from '../../domain/labels'

const tones: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-blue-50 text-blue-800 ring-blue-200',
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-900 ring-amber-200',
  violet: 'bg-violet-50 text-violet-800 ring-violet-200',
  rose: 'bg-rose-50 text-rose-800 ring-rose-200',
  orange: 'bg-orange-50 text-orange-900 ring-orange-200',
  teal: 'bg-teal-50 text-teal-800 ring-teal-200',
}

/** Nhãn trạng thái: luôn có chữ, màu chỉ để hỗ trợ. */
export function Badge({ tone = 'slate', icon, children, className = '' }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  )
}

export function SampleBadge() {
  return (
    <Badge tone="orange" className="shrink-0">
      Ví dụ minh họa
    </Badge>
  )
}

export function TagChip({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-md bg-ink/5 px-2 py-0.5 text-xs text-muted">#{children}</span>
}
