import { lazy, Suspense, useId, useState } from 'react'
import { inputClass } from '../ui/Field'

const MarkdownViewImpl = lazy(() => import('./MarkdownViewImpl'))

/** Hiển thị Markdown (tải trình hiển thị khi cần để trang chính nhẹ hơn). */
export function MarkdownView({ text, className }: { text: string; className?: string }) {
  return (
    <Suspense fallback={<p className="whitespace-pre-wrap break-anywhere text-ink/90">{text}</p>}>
      <MarkdownViewImpl text={text} className={className} />
    </Suspense>
  )
}

interface MarkdownFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  placeholder?: string
  rows?: number
  mono?: boolean
  name?: string
}

/** Ô soạn Markdown có tab Viết / Xem trước. */
export function MarkdownField({ label, value, onChange, hint, placeholder, rows = 5, mono, name }: MarkdownFieldProps) {
  const id = useId()
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <div role="tablist" aria-label={`${label}: chế độ`} className="flex rounded-md border border-line bg-white p-0.5 text-xs">
          {(['write', 'preview'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded px-2 py-1 ${tab === t ? 'bg-accent-soft font-medium text-accent-strong' : 'text-muted hover:text-ink'}`}
            >
              {t === 'write' ? 'Viết' : 'Xem trước'}
            </button>
          ))}
        </div>
      </div>
      {tab === 'write' ? (
        <textarea
          id={id}
          name={name}
          value={value}
          rows={rows}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} min-h-28 resize-y [field-sizing:content] ${mono ? 'font-mono text-sm' : ''}`}
        />
      ) : (
        <div className="min-h-28 rounded-md border border-line bg-white px-4 py-3">
          {value.trim() ? <MarkdownView text={value} /> : <p className="text-sm text-muted">Chưa có nội dung để xem trước.</p>}
        </div>
      )}
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  )
}

export const MARKDOWN_HINT = 'Hỗ trợ Markdown: **đậm**, `code`, - danh sách, [liên kết](https://…), khối code bằng ``` (ví dụ ```bash).'
