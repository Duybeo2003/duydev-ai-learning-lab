import type { ReactNode } from 'react'

/** Khung một trang chính (mỗi mục là một trang riêng); tiêu đề trang có id `${id}-title`. */
export function PageSection({ id, children, className = '' }: { id: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-10 ${className}`}>
      {children}
    </section>
  )
}
