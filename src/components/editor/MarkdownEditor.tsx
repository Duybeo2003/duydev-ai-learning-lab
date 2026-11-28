import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  Bold,
  Code,
  Columns2,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  MessageSquareQuote,
  SquareCode,
  Table,
  type LucideIcon,
} from 'lucide-react'
import { inputClass } from '../ui/Field'
import { MarkdownView } from '../markdown/Markdown'
import { normalizeVi, tokenize, matchesTokens } from '../../domain/search'
import {
  applyCompletion,
  continueList,
  findTrigger,
  insertBlock,
  noteLink,
  toggleLinePrefix,
  wordCount,
  wrapSelection,
  type TextState,
  type Trigger,
} from '../../domain/textEdit'
import { NOTE_TEMPLATES } from '../../domain/templates'
import type { Note } from '../../domain/types'

const TABLE = '| Cột 1 | Cột 2 |\n|---|---|\n|  |  |'
const CARD = 'Câu hỏi :: Trả lời'

interface SlashItem {
  id: string
  label: string
  hint: string
  keywords: string
  text: string
  cursor?: number
}

const SLASH_ITEMS: SlashItem[] = [
  { id: 'h2', label: 'Tiêu đề mục', hint: '##', keywords: 'tieu de heading muc h2', text: '## ' },
  { id: 'h3', label: 'Tiêu đề nhỏ', hint: '###', keywords: 'tieu de nho h3', text: '### ' },
  { id: 'ul', label: 'Danh sách', hint: '-', keywords: 'danh sach list gach', text: '- ' },
  { id: 'ol', label: 'Danh sách đánh số', hint: '1.', keywords: 'danh sach so thu tu number', text: '1. ' },
  { id: 'todo', label: 'Checklist', hint: '- [ ]', keywords: 'checklist viec can lam todo', text: '- [ ] ' },
  { id: 'quote', label: 'Trích dẫn', hint: '>', keywords: 'trich dan quote', text: '> ' },
  { id: 'code', label: 'Khối code', hint: '```', keywords: 'khoi code ma lenh', text: '```\n\n```', cursor: 4 },
  { id: 'table', label: 'Bảng', hint: '| |', keywords: 'bang table', text: TABLE, cursor: 2 },
  { id: 'card', label: 'Thẻ ôn tập', hint: '::', keywords: 'the on tap flashcard cau hoi', text: CARD, cursor: 0 },
  ...NOTE_TEMPLATES.filter((t) => t.id !== 'journal').map((t) => ({
    id: `tpl-${t.id}`,
    label: `Mẫu: ${t.label}`,
    hint: 'mẫu',
    keywords: `mau template ${normalizeVi(t.label)}`,
    text: t.body,
  })),
]

type MenuItem = { key: string; label: string; hint: string; text: string; cursor?: number }

function ToolButton({ label, icon: Icon, onClick, pressed }: { label: string; icon: LucideIcon; onClick: () => void; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-md ${pressed ? 'bg-accent-soft text-accent-strong' : 'text-muted hover:bg-ink/5 hover:text-ink'}`}
    >
      <Icon size={16} aria-hidden />
    </button>
  )
}

/**
 * Trình soạn Markdown của ghi chú: thanh công cụ, Ctrl+B/I, Enter tiếp danh sách, menu "/" ở đầu dòng,
 * gõ "[[" để chèn liên kết tới ghi chú khác, xem trước song song (máy tính) hoặc theo tab (điện thoại), đếm từ.
 */
export function MarkdownEditor({
  id,
  label,
  value,
  onChange,
  notes = [],
  currentNoteId = null,
  hint,
  status,
  onInsertImages,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  notes?: Note[]
  currentNoteId?: string | null
  hint?: ReactNode
  status?: ReactNode
  /** Có thì cho dán/kéo-thả/chọn ảnh: lưu ảnh vào kho rồi trả về id + mô tả để chèn `![mô tả](asset:<id>)`. */
  onInsertImages?: (files: File[]) => Promise<Array<{ id: string; alt: string }>>
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const pendingSelection = useRef<{ start: number; end: number } | null>(null)
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const [split, setSplit] = useState(false)
  const [trigger, setTrigger] = useState<Trigger | null>(null)
  const [active, setActive] = useState(0)
  const listId = `${id}-menu`
  const fileRef = useRef<HTMLInputElement>(null)
  const [inserting, setInserting] = useState(false)
  // Nội dung mới nhất (ảnh được chèn sau một thao tác bất đồng bộ, khi người dùng có thể đã gõ tiếp).
  const valueRef = useRef(value)
  useLayoutEffect(() => {
    valueRef.current = value
  }, [value])

  useLayoutEffect(() => {
    const sel = pendingSelection.current
    if (sel && ref.current) {
      ref.current.focus()
      ref.current.setSelectionRange(sel.start, sel.end)
      pendingSelection.current = null
    }
  })

  const menu: MenuItem[] = useMemo(() => {
    if (!trigger) return []
    if (trigger.kind === 'slash') {
      const q = normalizeVi(trigger.query)
      return SLASH_ITEMS.filter((item) => !q || normalizeVi(item.label).includes(q) || item.keywords.includes(q))
        .slice(0, 10)
        .map((item) => ({ key: item.id, label: item.label, hint: item.hint, text: item.text, cursor: item.cursor }))
    }
    const tokens = tokenize(trigger.query)
    return notes
      .filter((n) => n.deletedAt === null && n.id !== currentNoteId && (tokens.length === 0 || matchesTokens(normalizeVi(n.title), tokens)))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
      .slice(0, 8)
      .map((n) => ({ key: n.id, label: n.title, hint: 'ghi chú', text: noteLink(n.title, n.id) }))
  }, [trigger, notes, currentNoteId])

  const current = (): TextState => {
    const el = ref.current
    return { value, start: el?.selectionStart ?? value.length, end: el?.selectionEnd ?? value.length }
  }

  function commit(next: TextState) {
    pendingSelection.current = { start: next.start, end: next.end }
    onChange(next.value)
    updateTrigger(next.value, next.start, next.end)
  }

  function updateTrigger(text: string, start: number, end: number) {
    const found = start === end ? findTrigger(text, start) : null
    setTrigger(found)
    setActive(0)
  }

  function choose(item: MenuItem) {
    if (!trigger) return
    const state = current()
    // Con trỏ phải còn ở sau lệnh đang gõ, cùng dòng; nếu đã di chuyển đi chỗ khác thì đóng menu, không thay nhầm chữ.
    if (state.start !== state.end || state.start < trigger.start || state.value.slice(trigger.start, state.start).includes('\n')) {
      setTrigger(null)
      return
    }
    commit(applyCompletion(state, trigger, item.text, item.cursor))
    setTrigger(null)
  }

  // Ảnh dán/thả trong lúc ảnh trước còn đang nén được xếp hàng, không bị bỏ.
  const imageQueue = useRef<Array<{ files: File[]; at: number; prefix: string }>>([])
  const imageBusy = useRef(false)

  async function insertImages(files: File[]) {
    if (!onInsertImages || files.length === 0) return
    const at = current().start
    imageQueue.current.push({ files, at, prefix: valueRef.current.slice(0, at) })
    if (imageBusy.current) return
    imageBusy.current = true
    setInserting(true)
    try {
      while (imageQueue.current.length > 0) {
        const job = imageQueue.current.shift()!
        const inserted = await onInsertImages(job.files)
        if (inserted.length === 0) continue
        const text = inserted.map((img) => `![${img.alt}](asset:${img.id})`).join('\n\n')
        const latest = valueRef.current
        // Chèn đúng chỗ đã dán nếu phần chữ phía trước chưa đổi; người dùng đã sửa phía trước thì chèn ở con trỏ hiện tại.
        const pos = latest.startsWith(job.prefix) ? job.at : Math.min(current().start, latest.length)
        const next = insertBlock({ value: latest, start: pos, end: pos }, text)
        commit(next)
        valueRef.current = next.value
      }
    } finally {
      imageBusy.current = false
      setInserting(false)
    }
  }

  const imageFiles = (list: FileList | null) => [...(list ?? [])].filter((file) => file.type.startsWith('image/'))

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (trigger && menu.length > 0 && !e.nativeEvent.isComposing) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActive((i) => (i + 1) % menu.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((i) => (i - 1 + menu.length) % menu.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        choose(menu[Math.min(active, menu.length - 1)])
        return
      }
    }
    if (e.key === 'Escape' && trigger) {
      e.preventDefault()
      setTrigger(null)
      return
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      const key = e.key.toLowerCase()
      if (key === 'b') {
        e.preventDefault()
        commit(wrapSelection(current(), '**', '**', 'chữ đậm'))
        return
      }
      if (key === 'i') {
        e.preventDefault()
        commit(wrapSelection(current(), '_', '_', 'chữ nghiêng'))
        return
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
      const next = continueList(current())
      if (next) {
        e.preventDefault()
        commit(next)
      }
    }
  }

  const tools: Array<{ label: string; icon: LucideIcon; run: () => TextState }> = [
    { label: 'Đậm (Ctrl+B)', icon: Bold, run: () => wrapSelection(current(), '**', '**', 'chữ đậm') },
    { label: 'Nghiêng (Ctrl+I)', icon: Italic, run: () => wrapSelection(current(), '_', '_', 'chữ nghiêng') },
    { label: 'Đề mục (##)', icon: Heading2, run: () => toggleLinePrefix(current(), '## ') },
    { label: 'Danh sách', icon: List, run: () => toggleLinePrefix(current(), '- ') },
    { label: 'Danh sách đánh số', icon: ListOrdered, run: () => toggleLinePrefix(current(), '1. ') },
    { label: 'Checklist', icon: ListChecks, run: () => toggleLinePrefix(current(), '- [ ] ') },
    { label: 'Trích dẫn', icon: MessageSquareQuote, run: () => toggleLinePrefix(current(), '> ') },
    { label: 'Code trong dòng', icon: Code, run: () => wrapSelection(current(), '`', '`', 'code') },
    { label: 'Khối code', icon: SquareCode, run: () => insertBlock(current(), '```\n\n```', 4) },
    { label: 'Bảng', icon: Table, run: () => insertBlock(current(), TABLE, 2) },
    {
      label: 'Liên kết',
      icon: Link2,
      run: () => {
        const s = current()
        const text = s.value.slice(s.start, s.end) || 'chữ hiển thị'
        const next = s.value.slice(0, s.start) + `[${text}](https://)` + s.value.slice(s.end)
        const urlStart = s.start + text.length + 3
        return { value: next, start: urlStart, end: urlStart + 8 }
      },
    },
  ]

  const words = wordCount(value)
  const preview = (
    <div className="min-h-40 rounded-md border border-line bg-white px-4 py-3" data-testid={`${id}-preview`}>
      {value.trim() ? <MarkdownView text={value} /> : <p className="text-sm text-muted">Chưa có nội dung để xem trước.</p>}
    </div>
  )

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSplit((v) => !v)}
            aria-pressed={split}
            className={`hidden items-center gap-1.5 rounded-md px-2 py-1 text-xs lg:inline-flex ${split ? 'bg-accent-soft text-accent-strong' : 'text-muted hover:bg-ink/5'}`}
          >
            <Columns2 size={14} aria-hidden />
            Xem trước bên cạnh
          </button>
          <div role="tablist" aria-label={`${label}: chế độ`} className={`flex rounded-md border border-line bg-white p-0.5 text-xs ${split ? 'lg:hidden' : ''}`}>
            {(['write', 'preview'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={mode === t}
                onClick={() => setMode(t)}
                className={`rounded px-2 py-1 ${mode === t ? 'bg-accent-soft font-medium text-accent-strong' : 'text-muted hover:text-ink'}`}
              >
                {t === 'write' ? 'Viết' : 'Xem trước'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={split ? 'grid gap-3 lg:grid-cols-2' : ''}>
        <div className={!split && mode === 'preview' ? 'hidden' : 'relative'}>
          <div role="toolbar" aria-label="Định dạng" className="flex flex-wrap gap-0.5 rounded-t-md border border-b-0 border-line bg-white px-1 py-1">
            {tools.map((tool) => (
              <ToolButton key={tool.label} label={tool.label} icon={tool.icon} onClick={() => commit(tool.run())} />
            ))}
            {onInsertImages ? (
              <>
                <ToolButton label="Chèn ảnh (hoặc dán, kéo thả ảnh vào ô soạn)" icon={ImagePlus} onClick={() => fileRef.current?.click()} />
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  aria-label="Chọn ảnh để chèn"
                  data-testid={`${id}-image-input`}
                  onChange={(e) => {
                    const files = imageFiles(e.target.files)
                    e.target.value = ''
                    void insertImages(files)
                  }}
                />
              </>
            ) : null}
          </div>
          <textarea
            ref={ref}
            id={id}
            value={value}
            rows={16}
            spellCheck
            aria-autocomplete="list"
            aria-controls={trigger && menu.length > 0 ? listId : undefined}
            aria-expanded={Boolean(trigger && menu.length > 0)}
            aria-activedescendant={trigger && menu.length > 0 ? `${listId}-${active}` : undefined}
            placeholder={'Viết theo cách bạn hiểu. Gõ "/" ở đầu dòng để chèn nhanh, "[[" để liên kết ghi chú khác.'}
            onChange={(e) => {
              onChange(e.target.value)
              updateTrigger(e.target.value, e.target.selectionStart, e.target.selectionEnd)
            }}
            onKeyDown={onKeyDown}
            onPaste={(e) => {
              const files = imageFiles(e.clipboardData.files)
              if (files.length > 0 && onInsertImages) {
                e.preventDefault()
                void insertImages(files)
              }
            }}
            onDrop={(e) => {
              const files = imageFiles(e.dataTransfer.files)
              if (files.length > 0 && onInsertImages) {
                e.preventDefault()
                void insertImages(files)
              }
            }}
            onClick={(e) => updateTrigger(value, e.currentTarget.selectionStart, e.currentTarget.selectionEnd)}
            onKeyUp={(e) => {
              // Di chuyển con trỏ bằng phím (Home, End, mũi tên trái/phải…): cập nhật hoặc đóng menu.
              if (!['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
                updateTrigger(e.currentTarget.value, e.currentTarget.selectionStart, e.currentTarget.selectionEnd)
              }
            }}
            onBlur={() => window.setTimeout(() => setTrigger(null), 150)}
            className={`${inputClass} block min-h-72 resize-y rounded-t-none font-mono text-[0.9rem] leading-relaxed [field-sizing:content]`}
          />
          {trigger && menu.length > 0 ? (
            <ul
              id={listId}
              role="listbox"
              aria-label={trigger.kind === 'slash' ? 'Chèn nhanh' : 'Liên kết tới ghi chú'}
              className="absolute inset-x-2 top-11 z-20 max-h-72 overflow-y-auto rounded-lg border border-line bg-white p-1 shadow-lg"
              data-testid={trigger.kind === 'slash' ? 'slash-menu' : 'link-menu'}
            >
              {menu.map((item, index) => (
                <li
                  key={item.key}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    choose(item)
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${index === active ? 'bg-accent-soft text-accent-strong' : ''}`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 font-mono text-xs text-muted">{item.hint}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {split ? <div className="hidden lg:block">{preview}</div> : null}
        {!split && mode === 'preview' ? preview : null}
        {split ? <div className="lg:hidden">{mode === 'preview' ? preview : null}</div> : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>{hint}</span>
        <span className="flex items-center gap-3">
          {inserting ? <span role="status">Đang nén và lưu ảnh…</span> : null}
          {status}
          <span data-testid={`${id}-words`}>{words} từ</span>
        </span>
      </div>
    </div>
  )
}
