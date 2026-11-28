import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { ImageOff } from 'lucide-react'
import 'highlight.js/styles/github.css'
import { classifyImageSrc, isExternalHref, markdownUrlTransform } from '../../domain/safeUrl'
import { CopyBar } from './PlainCode'
import { AssetLoaderContext } from './assetContext'

/** Ảnh trong kho: nạp Blob rồi hiển thị bằng URL blob: (CSP img-src cho phép blob:); thu hồi URL khi gỡ. */
function AssetImage({ id, alt }: { id: string; alt: string }) {
  const load = useContext(AssetLoaderContext)
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'missing' } | { kind: 'ready'; url: string }>({ kind: 'loading' })
  useEffect(() => {
    if (!load) return
    let cancelled = false
    let url: string | null = null
    load(id)
      .then((blob) => {
        if (cancelled) return
        if (!blob) return setState({ kind: 'missing' })
        url = URL.createObjectURL(blob)
        setState({ kind: 'ready', url })
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'missing' })
      })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, load])
  if (state.kind === 'ready') return <img src={state.url} alt={alt} loading="lazy" className="rounded-md" data-asset-id={id} />
  return (
    <span
      className="not-prose my-2 flex items-start gap-2 rounded-md border border-dashed border-line bg-paper px-3 py-2 text-sm text-muted"
      data-asset-missing={state.kind === 'missing' ? id : undefined}
    >
      <ImageOff size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span className="break-anywhere">
        {state.kind === 'missing' ? `Không tìm thấy ảnh trong kho${alt ? `: ${alt}` : ''} (có thể đã bị xóa hoặc chưa nhập kèm sao lưu).` : 'Đang tải ảnh…'}
      </span>
    </span>
  )
}

/**
 * Hiển thị Markdown an toàn (docs/mvp-plan.md mục 7b):
 * - HTML thô không thành phần tử (react-markdown chuyển thành chữ; không dùng rehype-raw);
 * - link chỉ http/https/mailto/# — loại khác hiện thành chữ;
 * - ảnh ngoài KHÔNG được tải, chỉ hiện link để người dùng tự mở.
 */
function languageOf(children: ReactNode): string | undefined {
  const child = Array.isArray(children) ? children[0] : children
  const className = (child as { props?: { className?: string } } | undefined)?.props?.className ?? ''
  return /language-([\w-]+)/.exec(className)?.[1]
}

/** Khối code: nút sao chép nằm trên thanh riêng (không đè lên dòng code dài). */
function CodeBlock({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null)
  return (
    <div className="not-prose my-4 overflow-hidden rounded-lg border border-line bg-code">
      <CopyBar getText={() => ref.current?.innerText ?? ''} caption={languageOf(children)} />
      <pre ref={ref} className="overflow-x-auto p-4 font-mono text-[0.85rem] leading-relaxed text-code-ink">
        {children}
      </pre>
    </div>
  )
}

const components: Components = {
  a({ href, children }) {
    if (!href) {
      return (
        <span className="text-muted" title="Liên kết không an toàn đã bị chặn">
          {children}
        </span>
      )
    }
    const external = isExternalHref(href)
    return (
      <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    )
  },
  img({ src, alt }) {
    const image = classifyImageSrc(typeof src === 'string' ? src : '')
    if (image.kind === 'data') return <img src={image.src} alt={alt ?? ''} loading="lazy" className="rounded-md" />
    if (image.kind === 'asset') return <AssetImage id={image.id} alt={alt ?? ''} />
    return (
      <span className="not-prose my-2 flex items-start gap-2 rounded-md border border-dashed border-line bg-paper px-3 py-2 text-sm text-muted" data-external-image>
        <ImageOff size={16} className="mt-0.5 shrink-0" aria-hidden />
        <span className="break-anywhere">
          {image.kind === 'external' ? (
            <>
              Ảnh bên ngoài không được tự tải.{' '}
              <a href={image.href} target="_blank" rel="noopener noreferrer" className="text-accent-strong underline">
                Mở ảnh {alt ? `"${alt}"` : ''} trong tab mới
              </a>
            </>
          ) : (
            <>Ảnh không hiển thị vì đường dẫn không hợp lệ{alt ? `: ${alt}` : ''}.</>
          )}
        </span>
      </span>
    )
  },
  pre({ children }) {
    return <CodeBlock>{children}</CodeBlock>
  },
  table({ children }) {
    return (
      <div className="overflow-x-auto">
        <table>{children}</table>
      </div>
    )
  },
}

export default function MarkdownViewImpl({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`prose prose-slate max-w-none prose-headings:font-semibold prose-pre:p-0 ${className}`}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false }]]}
        urlTransform={markdownUrlTransform}
        components={components}
      >
        {text}
      </Markdown>
    </div>
  )
}
