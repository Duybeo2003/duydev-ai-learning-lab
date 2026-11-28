import { describe, expect, it, vi } from 'vitest'
import { watchForUpdates } from './register'

class FakeWorker extends EventTarget {
  state = 'installing'
  messages: unknown[] = []
  postMessage(message: unknown) {
    this.messages.push(message)
  }
  become(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}
class FakeRegistration extends EventTarget {
  waiting: FakeWorker | null = null
  installing: FakeWorker | null = null
}
class FakeContainer extends EventTarget {
  controller: unknown = null
}

function newVersion(reg: FakeRegistration) {
  const worker = new FakeWorker()
  reg.installing = worker
  reg.dispatchEvent(new Event('updatefound'))
  worker.become('installed')
  return worker
}

describe('service worker: thông báo bản mới', () => {
  it('lần cài đầu (chưa có controller): không báo bản mới, không tải lại trang', () => {
    const reg = new FakeRegistration()
    const container = new FakeContainer()
    const onUpdate = vi.fn()
    const reload = vi.fn()
    watchForUpdates(reg, container, onUpdate, reload)
    const worker = newVersion(reg)
    container.controller = worker
    container.dispatchEvent(new Event('controllerchange'))
    expect(onUpdate).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('có bản mới: báo; chỉ khi người dùng bấm (và đồng ý rời trang nếu chưa lưu) mới gửi SKIP_WAITING và tải lại', () => {
    const reg = new FakeRegistration()
    const container = new FakeContainer()
    container.controller = {}
    let apply: (() => void) | null = null
    const reload = vi.fn()
    let agree = false
    watchForUpdates(reg, container, (fn) => (apply = fn), reload, () => agree)
    const worker = newVersion(reg)
    expect(apply).not.toBeNull()
    expect(worker.messages).toEqual([])
    // Còn thay đổi chưa lưu, người dùng chọn ở lại: không gửi gì.
    apply!()
    expect(worker.messages).toEqual([])
    agree = true
    apply!()
    expect(worker.messages).toEqual([{ type: 'SKIP_WAITING' }])
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('tab khác đã áp dụng bản mới: không tự tải lại; lời mời đổi thành "tải lại" và bấm thì tải lại', () => {
    const reg = new FakeRegistration()
    const container = new FakeContainer()
    container.controller = {}
    const offers: Array<() => void> = []
    const reload = vi.fn()
    watchForUpdates(reg, container, (fn) => offers.push(fn), reload)
    const worker = newVersion(reg)
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).not.toHaveBeenCalled()
    expect(offers).toHaveLength(2)
    offers[1]()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(worker.messages).toEqual([])
  })

  it('updatefound đã phát trước khi theo dõi, hoặc bản mới đang chờ sẵn: vẫn báo', () => {
    const container = new FakeContainer()
    container.controller = {}
    const early = new FakeRegistration()
    const installing = new FakeWorker()
    early.installing = installing
    const onEarly = vi.fn()
    watchForUpdates(early, container, onEarly, vi.fn())
    installing.become('installed')
    expect(onEarly).toHaveBeenCalledTimes(1)

    const waiting = new FakeRegistration()
    waiting.waiting = new FakeWorker()
    const onWaiting = vi.fn()
    watchForUpdates(waiting, container, onWaiting, vi.fn())
    expect(onWaiting).toHaveBeenCalledTimes(1)
  })
})
