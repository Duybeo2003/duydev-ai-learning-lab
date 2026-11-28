import { useEffect, useSyncExternalStore } from 'react'

/**
 * Định tuyến bằng hash (#/...) — chạy trên mọi static host không cần cấu hình server.
 * Có "chặn rời trang" khi trình soạn còn thay đổi chưa lưu.
 */
/** Các trang chính (mỗi mục một trang, có trong thanh điều hướng). */
export type PageId = 'today' | 'notes' | 'resources' | 'review' | 'roadmap' | 'skills' | 'workflows' | 'trash' | 'data'
const PAGE_PATHS: Record<string, PageId> = {
  notes: 'notes',
  resources: 'resources',
  review: 'review',
  roadmap: 'roadmap',
  skills: 'skills',
  workflows: 'workflows',
  trash: 'trash',
  data: 'data',
  // Đường dẫn cũ của trang chính một cuộn (trước bản nâng cấp) vẫn mở được.
  today: 'today',
  intro: 'today',
  overview: 'today',
}

export type Route =
  | { name: 'page'; page: PageId; query: URLSearchParams }
  | { name: 'note-new'; query: URLSearchParams }
  | { name: 'note'; id: string }
  | { name: 'note-edit'; id: string }
  | { name: 'topic'; id: string }
  | { name: 'skill-new' }
  | { name: 'skill'; id: string }
  | { name: 'skill-edit'; id: string }
  | { name: 'workflow-new' }
  | { name: 'workflow'; id: string }
  | { name: 'workflow-edit'; id: string }
  | { name: 'capture' }
  | { name: 'not-found'; path: string }


export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '')
  const [pathPart, queryPart = ''] = raw.split('?')
  const query = new URLSearchParams(queryPart)
  let parts: string[]
  try {
    parts = pathPart.split('/').filter(Boolean).map((p) => decodeURIComponent(p))
  } catch {
    // Đường dẫn có mã % không hợp lệ (vd. "#/notes/%E0%A4%A") → trang "không tìm thấy", không làm sập ứng dụng.
    return { name: 'not-found', path: pathPart }
  }
  if (parts.length === 0) return { name: 'page', page: 'today', query }
  const [first, second, third] = parts
  if (parts.length === 1 && Object.hasOwn(PAGE_PATHS, first)) return { name: 'page', page: PAGE_PATHS[first], query }
  if (parts.length === 1 && first === 'capture') return { name: 'capture' }
  if (first === 'notes') {
    if (second === 'new' && !third) return { name: 'note-new', query }
    if (second && !third) return { name: 'note', id: second }
    if (second && third === 'edit') return { name: 'note-edit', id: second }
  }
  if (first === 'roadmap' && second && !third) return { name: 'topic', id: second }
  if (first === 'skills') {
    if (second === 'new' && !third) return { name: 'skill-new' }
    if (second && !third) return { name: 'skill', id: second }
    if (second && third === 'edit') return { name: 'skill-edit', id: second }
  }
  if (first === 'workflows') {
    if (second === 'new' && !third) return { name: 'workflow-new' }
    if (second && !third) return { name: 'workflow', id: second }
    if (second && third === 'edit') return { name: 'workflow-edit', id: second }
  }
  return { name: 'not-found', path: pathPart }
}

// ---- chặn rời trang khi còn thay đổi chưa lưu ----
const leaveGuards = new Set<() => string | null>()
let lastHash = typeof window !== 'undefined' ? window.location.hash : ''
let reverting = false
/** Người dùng đã đồng ý rời trang (vd. tải lại để dùng bản mới): không hỏi lại ở beforeunload. */
let leaveConfirmed = false

function pendingLeaveMessage(): string | null {
  for (const guard of leaveGuards) {
    const message = guard()
    if (message) return message
  }
  return null
}

if (typeof window !== 'undefined') {
  // Đăng ký TRƯỚC listener của React: nếu người dùng chọn ở lại thì trả URL cũ, route không đổi.
  window.addEventListener('hashchange', (event) => {
    if (reverting) {
      reverting = false
      return
    }
    const message = pendingLeaveMessage()
    if (message && !window.confirm(message)) {
      event.stopImmediatePropagation()
      reverting = true
      window.location.replace(new URL(event.oldURL).hash || '#/')
      return
    }
    lastHash = window.location.hash
  })
  window.addEventListener('beforeunload', (event) => {
    if (!leaveConfirmed && pendingLeaveMessage()) event.preventDefault()
  })
}

/**
 * Trước khi ứng dụng tự tải lại trang (áp dụng bản mới): còn thay đổi chưa lưu thì hỏi. Đồng ý → trả true và
 * beforeunload không hỏi lần nữa; không đồng ý → false, không làm gì.
 */
export function confirmLeaveForReload(): boolean {
  const message = pendingLeaveMessage()
  if (message && !window.confirm(message)) return false
  leaveConfirmed = true
  return true
}

export const LEAVE_MESSAGE = 'Bạn có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?'

/** Đăng ký hàm kiểm tra: trả về thông báo nếu cần hỏi trước khi rời trang, null nếu được rời. */
export function registerLeaveGuard(guard: () => string | null): () => void {
  leaveGuards.add(guard)
  return () => {
    leaveGuards.delete(guard)
  }
}

/** Khi active = true: hỏi xác nhận trước khi rời trang (đổi route, tải lại, đóng tab). */
export function useLeaveGuard(active: boolean, message = LEAVE_MESSAGE) {
  useEffect(() => {
    if (!active) return
    return registerLeaveGuard(() => message)
  }, [active, message])
}

/** Người theo dõi route (useHash) — được báo cả khi đổi URL "im lặng" có notify. */
const routeListeners = new Set<() => void>()

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  routeListeners.add(callback)
  return () => {
    window.removeEventListener('hashchange', callback)
    routeListeners.delete(callback)
  }
}

function getSnapshot() {
  return window.location.hash
}

export function useHash(): string {
  return useSyncExternalStore(subscribe, getSnapshot, () => '')
}

export function navigate(to: string, options: { replace?: boolean } = {}) {
  const target = to.startsWith('#') ? to : `#${to}`
  if (options.replace) window.location.replace(target)
  else window.location.hash = target
}

/**
 * Đổi URL mà không tạo lịch sử mới và không kích hoạt hashchange (không hỏi "rời trang?").
 * notify = true: báo cho useHash để route trong React cập nhật ngay (vd. ghi chú mới vừa tự lưu → #/notes/<id>/edit).
 */
export function replaceHashSilently(hash: string, options: { notify?: boolean } = {}) {
  const url = new URL(window.location.href)
  url.hash = hash
  window.history.replaceState(window.history.state, '', url)
  lastHash = url.hash
  if (options.notify) for (const listener of routeListeners) listener()
}

export function currentHash(): string {
  return lastHash
}
