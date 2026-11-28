import type { ReactNode } from 'react'
import { CircleAlert, Info, TriangleAlert } from 'lucide-react'


/** Đầu trang/mục: level 1 = tiêu đề trang (mặc định), level 2 = mục bên trong trang. */
export function SectionHeader({ title, description, actions, id, level = 1 }: { title: string; description?: ReactNode; actions?: ReactNode; id?: string; level?: 1 | 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2'
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <Heading id={id} className={level === 1 ? 'text-[1.75rem] font-bold tracking-tight sm:text-3xl' : 'text-xl font-semibold tracking-tight sm:text-2xl'}>
          {title}
        </Heading>
        {description ? <p className="mt-1.5 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

/** Trạng thái trống: nói rõ việc nên làm tiếp. */
export function EmptyState({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-white/60 px-5 py-8 text-center">
      <p className="font-medium">{title}</p>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-sm text-muted">{children}</div> : null}
      {actions ? <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  )
}

const alertStyle = {
  info: { box: 'border-line bg-white', icon: Info, iconClass: 'text-accent' },
  warning: { box: 'border-amber-200 bg-amber-50', icon: TriangleAlert, iconClass: 'text-amber-700' },
  error: { box: 'border-rose-200 bg-rose-50', icon: CircleAlert, iconClass: 'text-rose-700' },
}

export function Alert({ tone = 'info', title, children, actions }: { tone?: keyof typeof alertStyle; title?: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  const { box, icon: Icon, iconClass } = alertStyle[tone]
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={`flex gap-3 rounded-lg border px-4 py-3 text-sm ${box}`}>
      <Icon size={18} className={`mt-0.5 shrink-0 ${iconClass}`} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-medium text-ink">{title}</p> : null}
        {children ? <div className="text-ink/90 break-anywhere">{children}</div> : null}
        {actions ? <div className="flex flex-wrap gap-2 pt-1">{actions}</div> : null}
      </div>
    </div>
  )
}

/** Khối nội dung có tiêu đề nhỏ trên trang chi tiết. */
export function DetailBlock({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="border-t border-line pt-5">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}
