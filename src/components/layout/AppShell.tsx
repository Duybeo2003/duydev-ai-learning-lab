import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Ellipsis,
  Library,
  FlaskConical,
  HardDrive,
  Map as MapIcon,
  NotebookPen,
  Plus,
  PlugZap,
  Repeat,
  Search,
  Settings,
  Sun,
  Trash2,
  Workflow as WorkflowIcon,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { PageId, Route } from '../../router/hashRouter'
import { useAppData } from '../../state/AppDataProvider'
import { QuickCaptureDialog } from '../../features/capture/QuickCapture'
import { CommandPalette, ShortcutsDialog, baseCommands } from './CommandPalette'
import { SessionIndicator } from '../../features/sessions/SessionControls'
import { useSessionControls } from '../../features/sessions/useSessions'
import { useTodayJournal } from '../../features/today/useTodayJournal'
import { currentTopic } from '../../domain/stats'

/** Đang gõ trong ô nhập/vùng soạn thảo → phím tắt một chữ (N, /, ?) không được kích hoạt. */
function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

interface NavItem {
  id: PageId
  href: string
  label: string
  icon: LucideIcon
}

const TODAY: NavItem = { id: 'today', href: '#/', label: 'Hôm nay', icon: Sun }
const NOTES: NavItem = { id: 'notes', href: '#/notes', label: 'Ghi chú', icon: NotebookPen }
const RESOURCES: NavItem = { id: 'resources', href: '#/resources', label: 'Tài liệu', icon: Library }
const REVIEW: NavItem = { id: 'review', href: '#/review', label: 'Ôn tập', icon: Repeat }
const ROADMAP: NavItem = { id: 'roadmap', href: '#/roadmap', label: 'Lộ trình', icon: MapIcon }
const PRIMARY: NavItem[] = [TODAY, NOTES, RESOURCES, REVIEW, ROADMAP]
/** Điện thoại: Tài liệu và Lộ trình nằm trong "Thêm" (tab dưới chỉ có Hôm nay · Ghi chú · [+] · Ôn tập · Thêm). */
const MORE_LEARN: NavItem[] = [RESOURCES, ROADMAP]
const LAB: NavItem[] = [
  { id: 'skills', href: '#/skills', label: 'Skills', icon: FlaskConical },
  { id: 'workflows', href: '#/workflows', label: 'Workflow', icon: WorkflowIcon },
]
const SYSTEM: NavItem[] = [
  { id: 'trash', href: '#/trash', label: 'Thùng rác', icon: Trash2 },
  { id: 'data', href: '#/data', label: 'Dữ liệu và cài đặt', icon: Settings },
]

/** Trang nào đang được chọn trên thanh điều hướng. */
export function activePage(route: Route): PageId | null {
  switch (route.name) {
    case 'page':
      return route.page
    case 'note':
    case 'note-new':
    case 'note-edit':
    case 'capture':
      return 'notes'
    case 'topic':
      return 'roadmap'
    case 'skill':
    case 'skill-new':
    case 'skill-edit':
      return 'skills'
    case 'workflow':
    case 'workflow-new':
    case 'workflow-edit':
      return 'workflows'
    default:
      return null
  }
}

function Brand() {
  return (
    <a href="#/" className="flex min-w-0 items-center gap-2.5 font-semibold">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-white" aria-hidden>
        <FlaskConical size={17} />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-xs font-normal text-muted">Duy Dev</span>
        <span className="block truncate">AI Learning Lab</span>
      </span>
    </a>
  )
}

function NavLink({ item, active, compact = false }: { item: NavItem; active: boolean; compact?: boolean }) {
  const Icon = item.icon
  return (
    <a
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 ${compact ? 'py-2.5' : 'py-2'} text-[0.95rem] ${
        active ? 'bg-accent-soft font-medium text-accent-strong' : 'text-ink hover:bg-ink/5'
      }`}
    >
      <Icon size={18} aria-hidden className={active ? 'text-accent-strong' : 'text-muted'} />
      {item.label}
    </a>
  )
}

/** Hai trạng thái nền tảng — tách riêng, không ghép chuỗi. */
export function StorageStatus({ writable }: { writable: boolean }) {
  return (
    <div className="flex flex-col gap-1 text-sm text-muted" data-testid="storage-status">
      <span className="inline-flex items-center gap-1.5">
        <HardDrive size={15} aria-hidden />
        {writable ? 'Lưu trong trình duyệt này' : 'Chế độ chỉ đọc'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <PlugZap size={15} aria-hidden />
        Chưa kết nối AI
      </span>
    </div>
  )
}

function SearchButton({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Tìm nhanh (Ctrl+K)"
      className={
        compact
          ? 'grid size-10 place-items-center rounded-lg text-muted hover:bg-ink/5 hover:text-ink'
          : 'flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm text-muted hover:border-accent hover:text-ink'
      }
    >
      <Search size={compact ? 20 : 16} aria-hidden />
      {compact ? null : (
        <>
          <span className="flex-1 text-left">Tìm nhanh</span>
          <kbd className="font-mono text-xs">Ctrl K</kbd>
        </>
      )}
    </button>
  )
}

function Sidebar({ active, onCapture, onSearch }: { active: PageId | null; onCapture: () => void; onSearch: () => void }) {
  const { writable } = useAppData()
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-line bg-paper px-4 py-5 print:!hidden lg:flex">
      <Brand />
      <button
        type="button"
        onClick={onCapture}
        disabled={!writable}
        className="flex items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2.5 font-medium text-white hover:bg-accent-strong disabled:opacity-50"
      >
        <Plus size={18} aria-hidden />
        Ghi nhanh
      </button>
      <SearchButton onClick={onSearch} />
      <SessionIndicator />
      <nav aria-label="Điều hướng chính" className="flex flex-1 flex-col gap-6">
        <ul className="space-y-0.5">
          {PRIMARY.map((item) => (
            <li key={item.id}>
              <NavLink item={item} active={active === item.id} />
            </li>
          ))}
        </ul>
        <div>
          <p className="px-3 pb-1 text-sm text-muted">AI Lab</p>
          <ul className="space-y-0.5">
            {LAB.map((item) => (
              <li key={item.id}>
                <NavLink item={item} active={active === item.id} />
              </li>
            ))}
          </ul>
        </div>
        <ul className="mt-auto space-y-0.5">
          {SYSTEM.map((item) => (
            <li key={item.id}>
              <NavLink item={item} active={active === item.id} />
            </li>
          ))}
        </ul>
      </nav>
      <StorageStatus writable={writable} />
    </aside>
  )
}

/** Điện thoại: tab dưới cùng (Hôm nay · Ghi chú · Ghi nhanh · Ôn tập · Thêm). */
function MobileTabBar({ active, onCapture, onMore, moreOpen }: { active: PageId | null; onCapture: () => void; onMore: () => void; moreOpen: boolean }) {
  const { writable } = useAppData()
  const tab = (item: NavItem) => {
    const Icon = item.icon
    const on = active === item.id
    return (
      <a
        key={item.id}
        href={item.href}
        aria-current={on ? 'page' : undefined}
        className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${on ? 'font-medium text-accent-strong' : 'text-muted'}`}
      >
        <Icon size={20} aria-hidden />
        {item.label}
      </a>
    )
  }
  const moreActive = active !== null && [...MORE_LEARN, ...LAB, ...SYSTEM].some((i) => i.id === active)
  return (
    <nav
      aria-label="Điều hướng"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden lg:hidden"
    >
      {tab(TODAY)}
      {tab(NOTES)}
      <div className="flex flex-1 items-center justify-center">
        <button
          type="button"
          onClick={onCapture}
          disabled={!writable}
          aria-label="Ghi nhanh"
          className="grid size-11 place-items-center rounded-full bg-accent text-white shadow-sm disabled:opacity-50"
        >
          <Plus size={22} aria-hidden />
        </button>
      </div>
      {tab(REVIEW)}
      <button
        type="button"
        onClick={onMore}
        aria-expanded={moreOpen}
        className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${moreActive ? 'font-medium text-accent-strong' : 'text-muted'}`}
      >
        <Ellipsis size={20} aria-hidden />
        Thêm
      </button>
    </nav>
  )
}

function MoreSheet({ open, onClose, active }: { open: boolean; onClose: () => void; active: PageId | null }) {
  const { writable } = useAppData()
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="presentation" onClick={onClose}>
      <div className="absolute inset-0 bg-ink/40" aria-hidden />
      <div
        role="dialog"
        aria-label="Các mục khác"
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-paper px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2">
          <p className="font-semibold">Các mục khác</p>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-md p-2 text-muted hover:bg-ink/5">
            <X size={18} aria-hidden />
          </button>
        </div>
        <ul>
          {MORE_LEARN.map((item) => (
            <li key={item.id}>
              <NavLink item={item} active={active === item.id} compact />
            </li>
          ))}
        </ul>
        <p className="mt-2 border-t border-line px-3 pt-3 text-sm text-muted">AI Lab</p>
        <ul>
          {LAB.map((item) => (
            <li key={item.id}>
              <NavLink item={item} active={active === item.id} compact />
            </li>
          ))}
        </ul>
        <ul className="mt-2 border-t border-line pt-2">
          {SYSTEM.map((item) => (
            <li key={item.id}>
              <NavLink item={item} active={active === item.id} compact />
            </li>
          ))}
        </ul>
        <div className="mt-3 border-t border-line px-3 pt-3">
          <StorageStatus writable={writable} />
        </div>
      </div>
    </div>
  )
}

export function AppShell({ route, notices, children }: { route: Route; notices: ReactNode; children: ReactNode }) {
  const active = activePage(route)
  const { data, writable } = useAppData()
  const [capture, setCapture] = useState(false)
  const [more, setMore] = useState(false)
  const [palette, setPalette] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  useEffect(() => setMore(false), [route])
  // Lệnh trong bảng Ctrl+K gọi bản mới nhất của các hook (ref cập nhật sau mỗi lần vẽ).
  const journal = useTodayJournal()
  const session = useSessionControls()
  const latest = useRef({ journal, session, topicId: null as string | null })
  useEffect(() => {
    latest.current = { journal, session, topicId: currentTopic(data.topics)?.id ?? null }
  })
  const commands = useMemo(
    () =>
      baseCommands({
        openCapture: () => setCapture(true),
        openJournal: () => latest.current.journal.open(),
        toggleSession: () => {
          const s = latest.current.session
          if (s.running) s.stop()
          else s.start(latest.current.topicId)
        },
      }),
    [],
  )

  // Phím tắt toàn cục: Ctrl/⌘+K (mọi lúc), "/" và "N" và "?" (khi không gõ trong ô nhập).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        // Mở khi không có hộp thoại khác (ghi nhanh, xung đột…); đang mở thì đóng.
        setPalette((v) => (v ? false : !document.querySelector('dialog[open]')))
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector('dialog[open]')) return
      if (e.key === '/') {
        e.preventDefault()
        setPalette(true)
      } else if (e.key === 'n' || e.key === 'N') {
        if (!writable) return
        e.preventDefault()
        setCapture(true)
      } else if (e.key === '?') {
        e.preventDefault()
        setShortcuts(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [writable])

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] print:block">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="sr-only z-50 rounded-md bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Bỏ qua đến nội dung chính
      </a>
      <Sidebar active={active} onCapture={() => setCapture(true)} onSearch={() => setPalette(true)} />
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center border-b border-line bg-paper/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden lg:hidden">
          <Brand />
          <div className="ml-auto flex items-center gap-1">
            <SessionIndicator compact />
            <SearchButton compact onClick={() => setPalette(true)} />
          </div>
        </header>
        {notices}
        <main id="main" tabIndex={-1} className="flex-1 pb-24 outline-none lg:pb-16">
          {children}
        </main>
      </div>
      <MobileTabBar active={active} onCapture={() => setCapture(true)} onMore={() => setMore((v) => !v)} moreOpen={more} />
      <MoreSheet open={more} onClose={() => setMore(false)} active={active} />
      <QuickCaptureDialog open={capture} onClose={() => setCapture(false)} />
      <CommandPalette open={palette} onClose={() => setPalette(false)} data={data} commands={commands} />
      <ShortcutsDialog open={shortcuts} onClose={() => setShortcuts(false)} />
    </div>
  )
}
