import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button, IconButton } from './Button'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}

/** Hộp thoại dùng <dialog> gốc: tự giữ focus, Esc để đóng. */
export function Dialog({ open, onClose, title, children, footer, wide }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-white p-0 text-ink shadow-xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      {open ? (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <h2 id={titleId} className="text-lg font-semibold leading-snug">
              {title}
            </h2>
            <IconButton label="Đóng" icon={<X size={18} />} onClick={onClose} className="-mr-2 -mt-1" />
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  )
}

interface ConfirmOptions {
  title: string
  body: ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
}
interface ChoiceOption {
  value: string
  label: string
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
}
interface ChooseOptions {
  title: string
  body: ReactNode
  options: ChoiceOption[]
}

type Request =
  | ({ kind: 'confirm'; resolve: (value: boolean) => void } & ConfirmOptions)
  | ({ kind: 'choose'; resolve: (value: string | null) => void } & ChooseOptions)

interface DialogApi {
  confirm(options: ConfirmOptions): Promise<boolean>
  choose(options: ChooseOptions): Promise<string | null>
}

const DialogContext = createContext<DialogApi | null>(null)

/** Hộp thoại xác nhận / lựa chọn dùng chung (trả về Promise). */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null)
  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ kind: 'confirm', resolve, ...options })),
    [],
  )
  const choose = useCallback(
    (options: ChooseOptions) => new Promise<string | null>((resolve) => setRequest({ kind: 'choose', resolve, ...options })),
    [],
  )
  const close = (value: boolean | string | null) => {
    if (!request) return
    if (request.kind === 'confirm') request.resolve(value === true)
    else request.resolve(typeof value === 'string' ? value : null)
    setRequest(null)
  }
  return (
    <DialogContext.Provider value={{ confirm, choose }}>
      {children}
      <Dialog
        open={request !== null}
        onClose={() => close(request?.kind === 'confirm' ? false : null)}
        title={request?.title ?? ''}
        footer={
          request?.kind === 'confirm' ? (
            <>
              <Button variant="ghost" onClick={() => close(false)}>
                {request.cancelLabel ?? 'Hủy'}
              </Button>
              <Button variant={request.tone === 'danger' ? 'danger' : 'primary'} onClick={() => close(true)}>
                {request.confirmLabel}
              </Button>
            </>
          ) : request?.kind === 'choose' ? (
            request.options.map((option) => (
              <Button key={option.value} variant={option.variant ?? 'secondary'} onClick={() => close(option.value)}>
                {option.label}
              </Button>
            ))
          ) : null
        }
      >
        <div className="space-y-3 text-[0.95rem] leading-relaxed">{request?.body}</div>
      </Dialog>
    </DialogContext.Provider>
  )
}

export function useDialogs(): DialogApi {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error('useDialogs phải nằm trong DialogProvider')
  return ctx
}
