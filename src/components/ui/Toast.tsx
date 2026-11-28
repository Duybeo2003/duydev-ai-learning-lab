import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'

type ToastTone = 'success' | 'error' | 'info'
interface ToastItem {
  id: number
  tone: ToastTone
  message: string
}

interface ToastApi {
  success(message: string): void
  error(message: string): void
  info(message: string): void
}

const ToastContext = createContext<ToastApi | null>(null)

const style: Record<ToastTone, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  info: 'border-line bg-white text-ink',
}

/** Thông báo ngắn. "Đã lưu" chỉ được gọi sau khi commit trả về ok. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)
  const remove = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current++
      setItems((list) => [...list.slice(-3), { id, tone, message }])
      window.setTimeout(() => remove(id), tone === 'error' ? 9000 : 4500)
    },
    [remove],
  )
  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      info: (m) => push('info', m),
    }),
    [push],
  )
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex flex-col items-end gap-2 print:hidden sm:left-auto sm:right-4 sm:w-96 lg:bottom-3">
        <div aria-live="polite" role="status" className="contents">
          {items
            .filter((t) => t.tone !== 'error')
            .map((t) => (
              <ToastView key={t.id} item={t} onClose={() => remove(t.id)} />
            ))}
        </div>
        <div aria-live="assertive" role="alert" className="contents">
          {items
            .filter((t) => t.tone === 'error')
            .map((t) => (
              <ToastView key={t.id} item={t} onClose={() => remove(t.id)} />
            ))}
        </div>
      </div>
    </ToastContext.Provider>
  )
}

function ToastView({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const Icon = item.tone === 'success' ? CircleCheck : item.tone === 'error' ? CircleAlert : Info
  return (
    <div
      data-toast={item.tone}
      className={`pointer-events-auto flex w-full items-start gap-2 rounded-lg border px-3 py-2.5 text-sm shadow-md ${style[item.tone]}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <p className="flex-1 break-anywhere">{item.message}</p>
      <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="rounded p-0.5 opacity-70 hover:opacity-100">
        <X size={16} />
      </button>
    </div>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast phải nằm trong ToastProvider')
  return ctx
}
