import type { LockRequester } from '../storage/commit'

/** localStorage giả cho unit test, có thể giả lập lỗi ghi. */
export interface MemoryStorageControls {
  storage: Storage
  map: Map<string, string>
  /** Trả về lỗi để ném khi setItem (ví dụ QuotaExceededError). */
  failSetItem: ((key: string) => Error | null) | null
  /** setItem không báo lỗi nhưng không lưu gì (để test bước đọc lại xác nhận). */
  dropWrites: boolean
}

export function createMemoryStorage(initial: Record<string, string> = {}): MemoryStorageControls {
  const map = new Map(Object.entries(initial))
  const controls: MemoryStorageControls = { storage: null as unknown as Storage, map, failSetItem: null, dropWrites: false }
  const storage = {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key)
    },
    setItem: (key: string, value: string) => {
      const error = controls.failSetItem?.(key) ?? null
      if (error) throw error
      if (controls.dropWrites) return
      map.set(key, String(value))
    },
  }
  controls.storage = storage as unknown as Storage
  return controls
}

export function quotaError(): DOMException {
  return new DOMException('The quota has been exceeded.', 'QuotaExceededError')
}

/** Web Locks giả: tuần tự hóa callback như khóa exclusive thật, hỗ trợ signal (hết thời gian chờ). */
export interface FakeLocks extends LockRequester {
  /** Giữ khóa từ bên ngoài (giả lập tab khác đang ghi). Gọi hàm trả về để nhả khóa. */
  hold(): Promise<() => void>
}

export function createFakeLocks(): FakeLocks {
  let tail: Promise<void> = Promise.resolve()
  const enqueue = <T,>(signal: AbortSignal | undefined, callback: () => Promise<T>): Promise<T> => {
    const previous = tail
    let release!: () => void
    tail = new Promise<void>((resolve) => {
      release = resolve
    })
    return new Promise<T>((resolve, reject) => {
      let aborted = false
      const onAbort = () => {
        aborted = true
        reject(new DOMException('Lock request aborted', 'AbortError'))
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      previous.then(() => {
        signal?.removeEventListener('abort', onAbort)
        if (aborted) {
          release()
          return
        }
        callback().then(
          (value) => {
            release()
            resolve(value)
          },
          (error) => {
            release()
            reject(error)
          },
        )
      })
    })
  }
  return {
    request: (_name, options, callback) => enqueue(options.signal, callback),
    async hold() {
      let unlock!: () => void
      const held = new Promise<void>((resolve) => {
        unlock = resolve
      })
      let acquired!: () => void
      const ready = new Promise<void>((resolve) => {
        acquired = resolve
      })
      void enqueue(undefined, async () => {
        acquired()
        await held
      })
      await ready
      return unlock
    },
  }
}
