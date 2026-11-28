import { describe, expect, it } from 'vitest'
import { handle, type Env, type PulledItem } from '../src/handler.ts'
import { createSqliteD1 } from './sqliteD1.ts'

const TOKEN = 'ma-dong-bo-thu-nghiem-dai-hon-24-ky-tu'
const BASE = 'https://sync.example'

function setup(extra: Partial<Env> = {}) {
  const env: Env = { DB: createSqliteD1(), SYNC_TOKEN: TOKEN, ALLOWED_ORIGINS: 'https://duybeo2003.github.io', ...extra }
  const call = (path: string, init: RequestInit & { token?: string | null } = {}) => {
    const headers = new Headers(init.headers)
    if (init.token !== null) headers.set('authorization', `Bearer ${init.token ?? TOKEN}`)
    return handle(new Request(BASE + path, { ...init, headers }), env)
  }
  const pushItems = async (items: unknown[]) => (await call('/v1/push', { method: 'POST', body: JSON.stringify({ items }) })).json()
  const pullAll = async (since = 0) => {
    const out: PulledItem[] = []
    let cursor = { since, afterC: '', afterId: '' }
    let rev = 0
    for (;;) {
      const res = (await (await call(`/v1/pull?since=${cursor.since}&afterC=${cursor.afterC}&afterId=${cursor.afterId}&limit=2`)).json()) as {
        rev: number
        items: PulledItem[]
        more: boolean
      }
      out.push(...res.items)
      rev = res.rev
      if (!res.more) break
      const last = res.items[res.items.length - 1]
      cursor = { since: last.rev, afterC: last.c, afterId: last.id }
    }
    return { rev, items: out }
  }
  return { env, call, pushItems, pullAll }
}

const item = (id: string, u: string, b = `{"id":"${id}"}`, c = 'notes') => ({ c, id, u, d: false, b })

describe('máy chủ đồng bộ (M6)', () => {
  it('sai mã → 401; thiếu mã trên server → 503; CORS chỉ cho origin được phép', async () => {
    const { call } = setup()
    expect((await call('/v1/status', { token: 'sai' })).status).toBe(401)
    expect((await call('/v1/status', { token: null })).status).toBe(401)
    expect((await setup({ SYNC_TOKEN: 'ngan' }).call('/v1/status')).status).toBe(503)
    const ok = await call('/v1/status', { headers: { origin: 'https://duybeo2003.github.io' } })
    expect(ok.status).toBe(200)
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://duybeo2003.github.io')
    const evil = await call('/v1/status', { headers: { origin: 'https://evil.example' } })
    expect(evil.headers.get('access-control-allow-origin')).toBeNull()
    const preflight = await call('/v1/push', { method: 'OPTIONS', token: null, headers: { origin: 'https://duybeo2003.github.io' } })
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-headers')).toContain('authorization')
  })

  it('đẩy rồi kéo theo trang (cùng rev vẫn không sót); mỗi lần đẩy tăng rev một bậc', async () => {
    const { pushItems, pullAll, call } = setup()
    const first = await pushItems([item('a', '2026-11-28T01:00:00.000Z'), item('b', '2026-11-28T01:00:00.000Z'), item('c', '2026-11-28T01:00:00.000Z')])
    expect(first).toMatchObject({ rev: 1, applied: 3, newer: [] })
    const second = await pushItems([item('d', '2026-11-28T02:00:00.000Z', '{}', 'topics')])
    expect(second.rev).toBe(2)
    const all = await pullAll(0)
    expect(all.rev).toBe(2)
    expect(all.items.map((i) => `${i.c}/${i.id}@${i.rev}`)).toEqual(['notes/a@1', 'notes/b@1', 'notes/c@1', 'topics/d@2'])
    expect((await pullAll(1)).items.map((i) => i.id)).toEqual(['d'])
    expect(await (await call('/v1/status')).json()).toMatchObject({ ok: true, rev: 2, records: 4 })
  })

  it('bản mới hơn thắng: bản cũ hơn bị từ chối và server trả bản của nó; xóa vĩnh viễn là bản ghi deleted', async () => {
    const { pushItems, pullAll } = setup()
    await pushItems([item('a', '2026-11-28T05:00:00.000Z', '{"v":"moi"}')])
    const stale = await pushItems([item('a', '2026-11-28T04:00:00.000Z', '{"v":"cu"}'), item('b', '2026-11-28T04:00:00.000Z')])
    expect(stale.applied).toBe(1)
    expect(stale.newer).toEqual([{ c: 'notes', id: 'a', rev: 1, u: '2026-11-28T05:00:00.000Z', d: false, b: '{"v":"moi"}' }])
    await pushItems([{ c: 'notes', id: 'a', u: '2026-11-28T06:00:00.000Z', d: true, b: '' }])
    const all = await pullAll(0)
    expect(all.items.find((i) => i.id === 'a')).toMatchObject({ d: true, b: '', u: '2026-11-28T06:00:00.000Z' })
  })

  it('từ chối dữ liệu sai: loại lạ, id lạ, thời điểm sai, trùng, quá nhiều; không ghi gì khi lỗi', async () => {
    const { call, pullAll } = setup()
    const bad = async (items: unknown[]) => (await call('/v1/push', { method: 'POST', body: JSON.stringify({ items }) })).status
    expect(await bad([{ ...item('a', '2026-11-28T01:00:00.000Z'), c: 'users' }])).toBe(400)
    expect(await bad([item('../x', '2026-11-28T01:00:00.000Z')])).toBe(400)
    expect(await bad([item('a', 'hom qua')])).toBe(400)
    expect(await bad([item('a', '2026-11-28T01:00:00.000Z'), item('a', '2026-11-28T01:00:00.000Z')])).toBe(400)
    expect(await bad(Array.from({ length: 101 }, (_, i) => item(`n${i}`, '2026-11-28T01:00:00.000Z')))).toBe(413)
    expect((await call('/v1/push', { method: 'POST', body: '{không phải json' })).status).toBe(400)
    expect((await pullAll(0)).items).toEqual([])
  })

  it('ảnh lớn hơn một dòng D1 được chia mảnh và ghép lại đúng byte; chỉ nhận định dạng ảnh', async () => {
    const { call } = setup()
    const bytes = new Uint8Array(4_000_000).map((_, i) => (i * 31) % 251)
    const put = await call('/v1/assets/anh-1', { method: 'PUT', body: bytes, headers: { 'content-type': 'image/webp' } })
    expect(put.status).toBe(204)
    expect(await (await call('/v1/assets?ids=anh-1,khong-co')).json()).toEqual({ have: ['anh-1'] })
    const got = await call('/v1/assets/anh-1')
    expect(got.headers.get('content-type')).toBe('image/webp')
    const back = new Uint8Array(await got.arrayBuffer())
    expect(back.length).toBe(bytes.length)
    expect(back.every((v, i) => v === bytes[i])).toBe(true)
    expect((await call('/v1/assets/x', { method: 'PUT', body: '<svg/>', headers: { 'content-type': 'image/svg+xml' } })).status).toBe(415)
    expect((await call('/v1/assets/khong-co')).status).toBe(404)
  })
})
