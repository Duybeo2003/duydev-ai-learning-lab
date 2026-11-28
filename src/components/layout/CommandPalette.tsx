import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { Search } from 'lucide-react'
import { Dialog } from '../ui/Dialog'
import { inputClass } from '../ui/Field'
import { excerpt } from '../../domain/format'
import { matchesTokens, normalizeVi, noteSearchText, skillSearchText, tokenize, workflowSearchText } from '../../domain/search'
import { isAlive } from '../../domain/trash'
import { resourceSearchText } from '../../domain/library'
import type { AppData } from '../../domain/types'
import { navigate } from '../../router/hashRouter'
import { applyTheme, readThemePref, systemPrefersDark, writeThemePref } from '../../storage/prefs'

export interface PaletteItem {
  key: string
  group: 'Lệnh' | 'Ghi chú' | 'Tài liệu' | 'Chủ đề' | 'Skill' | 'Workflow'
  label: string
  detail?: string
  run: () => void
}

function toggleTheme() {
  const pref = readThemePref()
  const dark = pref === 'dark' || (pref === 'system' && systemPrefersDark())
  const next = dark ? 'light' : 'dark'
  applyTheme(next)
  writeThemePref(next)
}

/** Tìm trên dữ liệu thật (không gồm mục trong thùng rác), không cần gõ dấu; mọi từ khóa phải khớp. */
export function searchPalette(data: AppData, query: string, commands: PaletteItem[]): PaletteItem[] {
  const tokens = tokenize(query)
  const hit = (text: string) => tokens.length === 0 || matchesTokens(text, tokens)
  const cmds = commands.filter((c) => hit(normalizeVi(c.label)))
  if (tokens.length === 0) return cmds
  const notes = data.notes
    .filter((n) => isAlive(n) && hit(noteSearchText(n)))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
    .slice(0, 8)
    .map<PaletteItem>((n) => ({ key: `n:${n.id}`, group: 'Ghi chú', label: n.title, detail: excerpt(n.body, 90), run: () => navigate(`#/notes/${n.id}`) }))
  const topics = data.topics
    .filter((t) => hit(normalizeVi(`${t.title} ${t.description}`)))
    .slice(0, 4)
    .map<PaletteItem>((t) => ({ key: `t:${t.id}`, group: 'Chủ đề', label: t.title, run: () => navigate(`#/roadmap/${t.id}`) }))
  const resources = data.resources
    .filter((r) => isAlive(r) && hit(resourceSearchText(r)))
    .slice(0, 4)
    .map<PaletteItem>((r) => ({ key: `r:${r.id}`, group: 'Tài liệu', label: r.title, run: () => navigate(`#/resources?q=${encodeURIComponent(r.title)}`) }))
  const skills = data.skills
    .filter((s) => isAlive(s) && hit(skillSearchText(s)))
    .slice(0, 4)
    .map<PaletteItem>((s) => ({ key: `s:${s.id}`, group: 'Skill', label: s.name, run: () => navigate(`#/skills/${s.id}`) }))
  const workflows = data.workflows
    .filter((w) => isAlive(w) && hit(workflowSearchText(w)))
    .slice(0, 4)
    .map<PaletteItem>((w) => ({ key: `w:${w.id}`, group: 'Workflow', label: w.name, run: () => navigate(`#/workflows/${w.id}`) }))
  return [...cmds.slice(0, 4), ...notes, ...resources, ...topics, ...skills, ...workflows]
}

export function baseCommands({
  openCapture,
  openJournal,
  toggleSession,
}: {
  openCapture: () => void
  openJournal: () => void
  toggleSession: () => void
}): PaletteItem[] {
  const go = (key: string, label: string, href: string): PaletteItem => ({ key, group: 'Lệnh', label, run: () => navigate(href) })
  return [
    { key: 'c:capture', group: 'Lệnh', label: 'Ghi nhanh', detail: 'Phím N', run: openCapture },
    go('c:new-note', 'Ghi chú mới', '#/notes/new'),
    { key: 'c:journal', group: 'Lệnh', label: 'Nhật ký hôm nay', detail: 'Mở, hoặc tạo nếu chưa có', run: openJournal },
    { key: 'c:session', group: 'Lệnh', label: 'Bắt đầu / dừng phiên học', detail: 'Gắn với chủ đề đang học', run: toggleSession },
    go('c:review', 'Ôn tập', '#/review'),
    go('c:resources', 'Mở Tài liệu', '#/resources'),
    go('c:today', 'Mở Hôm nay', '#/'),
    go('c:notes', 'Mở Ghi chú', '#/notes'),
    go('c:roadmap', 'Mở Lộ trình', '#/roadmap'),
    go('c:skills', 'Mở Skills', '#/skills'),
    go('c:workflows', 'Mở Workflow', '#/workflows'),
    go('c:trash', 'Mở Thùng rác', '#/trash'),
    go('c:data', 'Mở Dữ liệu và cài đặt (xuất sao lưu)', '#/data'),
    { key: 'c:theme', group: 'Lệnh', label: 'Đổi giao diện sáng/tối', run: toggleTheme },
  ]
}

export function CommandPalette({ open, onClose, data, commands }: { open: boolean; onClose: () => void; data: AppData; commands: PaletteItem[] }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const items = useMemo(() => (open ? searchPalette(data, query, commands) : []), [open, data, query, commands])
  // Mỗi lần mở là một lần tìm mới (kể cả khi đóng bằng Ctrl+K).
  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
    }
  }, [open])

  function close() {
    setQuery('')
    setActive(0)
    onClose()
  }
  function choose(item: PaletteItem) {
    close()
    item.run()
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (items.length ? (i + 1) % items.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0))
    } else if (e.key === 'Enter' && items[active]) {
      e.preventDefault()
      choose(items[active])
    }
  }

  return (
    <Dialog open={open} onClose={close} title="Tìm nhanh" wide>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-label="Tìm ghi chú, chủ đề, skill, workflow hoặc lệnh"
          aria-expanded={items.length > 0}
          aria-controls="palette-results"
          aria-activedescendant={items[active] ? `palette-${active}` : undefined}
          placeholder="Tìm không cần gõ dấu, hoặc gõ tên lệnh…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          className={`${inputClass} pl-9`}
        />
      </div>
      {items.length > 0 ? (
        <ul id="palette-results" role="listbox" aria-label="Kết quả" className="mt-3 max-h-[55vh] space-y-0.5 overflow-y-auto" data-testid="palette-results">
          {items.map((item, index) => {
            const showGroup = index === 0 || items[index - 1].group !== item.group
            return (
              <li key={item.key} role="presentation">
                {showGroup ? <p className="px-3 pb-1 pt-2 text-xs text-muted">{item.group}</p> : null}
                <div
                  id={`palette-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(item)}
                  className={`cursor-pointer rounded-md px-3 py-2 ${index === active ? 'bg-accent-soft text-accent-strong' : ''}`}
                >
                  <span className="block truncate font-medium">{item.label}</span>
                  {item.detail ? <span className="block truncate text-sm text-muted">{item.detail}</span> : null}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">Không có kết quả cho "{query}". Thử từ khóa khác.</p>
      )}
    </Dialog>
  )
}

export const SHORTCUTS: Array<[string, string]> = [
  ['Ctrl/⌘ + K hoặc /', 'Mở tìm nhanh'],
  ['N', 'Ghi nhanh'],
  ['Ctrl/⌘ + S', 'Lưu (trong trình soạn)'],
  ['Ctrl/⌘ + B, Ctrl/⌘ + I', 'Đậm, nghiêng (trong trình soạn ghi chú)'],
  ['/ ở đầu dòng', 'Chèn nhanh: tiêu đề, danh sách, khối code, bảng, thẻ ôn, mẫu'],
  ['[[', 'Liên kết tới một ghi chú khác'],
  ['?', 'Xem danh sách phím tắt'],
]

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Phím tắt">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={keys} className="contents">
            <dt className="font-mono text-ink">{keys}</dt>
            <dd className="text-muted">{label}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
