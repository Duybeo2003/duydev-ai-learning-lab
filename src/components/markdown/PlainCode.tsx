import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { copyText } from './copyText'

/** Nút sao chép đặt trên thanh riêng phía trên khối mã (không đè lên nội dung). */
export function CopyBar({ getText, label = 'Sao chép', caption }: { getText: () => string; label?: string; caption?: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle')
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line bg-white px-3 py-1.5">
      <span className="text-xs text-muted">{caption}</span>
      <button
        type="button"
        onClick={async () => {
          const ok = await copyText(getText())
          setState(ok ? 'ok' : 'fail')
          window.setTimeout(() => setState('idle'), 1800)
        }}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-ink/5 hover:text-ink"
      >
        {state === 'ok' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
        {state === 'ok' ? 'Đã sao chép' : state === 'fail' ? 'Không sao chép được' : label}
      </button>
    </div>
  )
}

/** Văn bản nguyên văn (prompt, SKILL.md) hiển thị đúng như đã nhập, có nút sao chép. */
export function PlainCode({ text, label = 'Sao chép', caption }: { text: string; label?: string; caption?: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-code">
      <CopyBar getText={() => text} label={label} caption={caption} />
      <pre className="max-h-[28rem] overflow-auto p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap break-anywhere">{text}</pre>
    </div>
  )
}
