import { useSyncExternalStore } from 'react'
import { confirmLeaveForReload } from '../router/hashRouter'

/**
 * Đăng ký service worker (chỉ bản build) và báo khi có bản mới đang chờ. Bản mới chỉ được dùng khi người dùng bấm
 * "Tải lại" (gửi SKIP_WAITING → trình duyệt đổi service worker → trang tải lại một lần).
 */
type Listener = () => void
let applyUpdate: (() => void) | null = null
const listeners = new Set<Listener>()

function setUpdate(fn: (() => void) | null) {
  applyUpdate = fn
  for (const l of listeners) l()
}

/** Hàm áp dụng bản mới, hoặc null khi không có bản mới. */
export function usePendingUpdate(): (() => void) | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    () => applyUpdate,
    () => null,
  )
}

interface WorkerLike extends EventTarget {
  state: string
  postMessage(message: unknown): void
}
interface RegistrationLike extends EventTarget {
  waiting: WorkerLike | null
  installing: WorkerLike | null
  update?: () => Promise<unknown>
}
interface ContainerLike extends EventTarget {
  controller: unknown
}

/**
 * Theo dõi bản mới của một registration. onUpdate nhận hàm "áp dụng" (thay hàm cũ nếu gọi lại).
 * - Áp dụng: hỏi trước nếu còn thay đổi chưa lưu (confirmLeave), rồi mới gửi SKIP_WAITING; trang tải lại khi service
 *   worker mới nắm quyền.
 * - Lần cài đầu tiên cũng phát controllerchange: không tải lại, không báo gì.
 * - Tab khác đã áp dụng bản mới: trang này vẫn chạy mã cũ → đổi lời mời thành "tải lại" (vẫn hỏi nếu chưa lưu).
 */
export function watchForUpdates(
  registration: RegistrationLike,
  container: ContainerLike,
  onUpdate: (apply: () => void) => void,
  reload: () => void,
  confirmLeave: () => boolean = () => true,
): void {
  let applied = false
  let hadController = Boolean(container.controller)
  const offer = (worker: WorkerLike) =>
    onUpdate(() => {
      if (!confirmLeave()) return
      applied = true
      worker.postMessage({ type: 'SKIP_WAITING' })
    })
  // Bản mới đã cài xong khi đang có service worker điều khiển trang → mời cập nhật.
  const track = (worker: WorkerLike) => {
    const check = () => {
      if (worker.state === 'installed' && container.controller) offer(worker)
    }
    if (worker.state === 'installed') check()
    else worker.addEventListener('statechange', check)
  }
  if (registration.waiting && container.controller) offer(registration.waiting)
  // updatefound có thể đã phát trước khi gắn listener: theo dõi luôn worker đang cài.
  if (registration.installing) track(registration.installing)
  registration.addEventListener('updatefound', () => {
    if (registration.installing) track(registration.installing)
  })
  container.addEventListener('controllerchange', () => {
    if (applied) {
      reload()
      return
    }
    if (!hadController) {
      hadController = true
      return
    }
    onUpdate(() => {
      if (!confirmLeave()) return
      applied = true
      reload()
    })
  })
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        watchForUpdates(registration, navigator.serviceWorker, (apply) => setUpdate(apply), () => window.location.reload(), confirmLeaveForReload)
        // Tab mở lâu: hỏi bản mới mỗi giờ (chỉ tải sw.js cùng nguồn).
        window.setInterval(() => void registration.update().catch(() => undefined), 60 * 60 * 1000)
      })
      .catch(() => {
        // Không đăng ký được (vd. trình duyệt chặn): ứng dụng vẫn chạy bình thường, chỉ không có chế độ offline.
      })
  })
}
