import { describe, expect, it } from 'vitest'
import { newNote, newSession, newTopic } from '../domain/factories'
import { createInitialData } from '../domain/seed'
import type { AppData } from '../domain/types'
import { reducer } from '../state/reducer'
import { actions } from '../state/actions'
import { applyRemote, bodyHash, keyOf, localItems, needsDeletionConfirm, planPush, type SyncItem, type SyncedMap } from './syncMerge'

const NOW = '2026-11-28T08:00:00.000Z'
const seeded = (): AppData => createInitialData(NOW, '2026-11-28', () => crypto.randomUUID())
const item = <T extends { id: string; updatedAt?: string; at?: string }>(c: string, value: T): SyncItem => ({
  c,
  id: value.id,
  u: (value.updatedAt ?? value.at)!,
  d: false,
  b: JSON.stringify(value),
})
const syncedFrom = (items: SyncItem[]): SyncedMap => Object.fromEntries(items.map((i) => [keyOf(i.c, i.id), bodyHash(i.b)]))

describe('đồng bộ: bản ghi cục bộ và cần đẩy gì', () => {
  it('không đồng bộ nội dung minh họa; có thứ tự chủ đề; chỉ đẩy bản đã đổi', () => {
    const data = seeded()
    const items = localItems(data, NOW)
    expect(items.some((i) => i.c === 'notes')).toBe(false) // ghi chú mẫu
    expect(items.filter((i) => i.c === 'topics')).toHaveLength(12)
    expect(items.find((i) => i.c === '_order')?.b).toBe(JSON.stringify(data.topics.map((t) => t.id)))
    const synced = syncedFrom(items)
    expect(planPush(data, synced, NOW)).toEqual({ items: [], deletions: [] })
    const edited = { ...data, topics: data.topics.map((t, i) => (i === 0 ? { ...t, title: 'Đổi tên', updatedAt: '2026-11-28T09:00:00.000Z' } : t)) }
    expect(planPush(edited, synced, NOW).items.map((i) => i.id)).toEqual([data.topics[0].id])
  })

  it('mục đã đồng bộ mà máy này không còn → bản ghi xóa; hoạt động không bao giờ bị xóa; xóa nhiều bất thường phải hỏi', () => {
    const data = seeded()
    const note = newNote({ title: 'A', updatedAt: NOW })
    const withNote = { ...data, notes: [...data.notes, note], activity: [{ id: 'ev1', at: NOW, kind: 'note_created', title: 'A', isSample: false } as AppData['activity'][number]] }
    const synced = syncedFrom(localItems(withNote, NOW))
    const after = { ...withNote, notes: data.notes, activity: [] }
    const plan = planPush(after, synced, NOW)
    expect(plan.deletions).toEqual([{ c: 'notes', id: note.id, u: NOW, d: true, b: '' }])
    expect(needsDeletionConfirm(5, 100)).toBe(false)
    expect(needsDeletionConfirm(11, 40)).toBe(true)
    expect(needsDeletionConfirm(15, 100)).toBe(false)
    expect(needsDeletionConfirm(25, 100)).toBe(true)
  })
})

describe('đồng bộ: áp dụng bản ghi từ máy chủ', () => {
  it('bản mới hơn thắng, bản cũ hơn bị bỏ qua; mục mới được thêm; xóa vĩnh viễn chỉ thắng bản cũ hơn nó', () => {
    const local = newNote({ id: 'n1', title: 'Cục bộ', updatedAt: '2026-11-28T05:00:00.000Z' })
    const keep = newNote({ id: 'n2', title: 'Sửa sau khi máy kia xóa', updatedAt: '2026-11-28T07:00:00.000Z' })
    const gone = newNote({ id: 'n3', title: 'Bị xóa', updatedAt: '2026-11-28T01:00:00.000Z' })
    const data = { ...seeded(), notes: [local, keep, gone] }
    const remote: SyncItem[] = [
      item('notes', { ...local, title: 'Cũ hơn', updatedAt: '2026-11-28T04:00:00.000Z' }),
      item('notes', newNote({ id: 'n4', title: 'Mới từ máy kia', updatedAt: NOW })),
      { c: 'notes', id: 'n2', u: '2026-11-28T06:00:00.000Z', d: true, b: '' },
      { c: 'notes', id: 'n3', u: '2026-11-28T06:00:00.000Z', d: true, b: '' },
    ]
    const out = applyRemote(data, remote, { now: NOW })
    expect(out.notes.map((n) => `${n.id}:${n.title}`)).toEqual(['n1:Cục bộ', 'n2:Sửa sau khi máy kia xóa', 'n4:Mới từ máy kia'])
    const newer = applyRemote(data, [item('notes', { ...local, title: 'Mới hơn', updatedAt: '2026-11-28T06:00:00.000Z' })], { now: NOW })
    expect(newer.notes[0].title).toBe('Mới hơn')
  })

  it('thứ tự chủ đề theo máy chủ; số lần ôn gộp theo số lớn hơn; liên kết hỏng được gỡ; dữ liệu hỏng thì báo lỗi', () => {
    const a = newTopic({ title: 'A' }, NOW)
    const b = newTopic({ title: 'B' }, NOW)
    const note = newNote({ id: 'n1', title: 'N', topicId: 'khong-co', updatedAt: NOW })
    const data = { ...seeded(), topics: [a, b], meta: { ...seeded().meta, reviewsByDay: { '2026-11-27': 2 } } }
    const out = applyRemote(
      data,
      [
        { c: '_order', id: 'topics', u: NOW, d: false, b: JSON.stringify([b.id, a.id]) },
        { c: '_meta', id: 'reviewsByDay', u: NOW, d: false, b: JSON.stringify({ '2026-11-27': 1, '2026-11-28': 3 }) },
        item('notes', note),
      ],
      { now: NOW },
    )
    expect(out.topics.map((t) => t.title)).toEqual(['B', 'A'])
    expect(out.meta.reviewsByDay).toEqual({ '2026-11-27': 2, '2026-11-28': 3 })
    expect(out.notes.find((n) => n.id === 'n1')?.topicId).toBeNull()
    expect(() => applyRemote(data, [{ c: 'notes', id: 'x', u: NOW, d: false, b: '{hỏng' }], { now: NOW })).toThrow(/không đọc được/)
    expect(() => applyRemote(data, [{ c: 'notes', id: 'x', u: NOW, d: false, b: JSON.stringify({ id: 'y' }) }], { now: NOW })).toThrow(/không đọc được/)
  })

  it('dùng dữ liệu máy chủ (replace) bỏ dữ liệu học cục bộ, giữ mốc revision; hai phiên đang chạy → giữ phiên mới nhất', () => {
    const local = seeded()
    const s1 = newSession({ id: 's1', startedAt: '2026-11-28T01:00:00.000Z' })
    const s2 = newSession({ id: 's2', startedAt: '2026-11-28T02:00:00.000Z' })
    const out = applyRemote({ ...local, sessions: [s1] }, [item('sessions', s2), item('topics', newTopic({ id: 't-remote', title: 'Từ máy chủ' }, NOW))], {
      replace: true,
      now: NOW,
    })
    expect(out.topics.map((t) => t.title)).toEqual(['Từ máy chủ'])
    // Dữ liệu học bị thay, nội dung minh họa của máy này giữ nguyên (máy chủ không có nội dung minh họa).
    expect(out.notes.length).toBeGreaterThan(0)
    expect(out.notes.every((n) => n.isSample)).toBe(true)
    expect(out.notes).toHaveLength(local.notes.filter((n) => n.isSample).length)
    expect(out.meta.revision).toBe(local.meta.revision)
    const both = applyRemote({ ...local, sessions: [s1] }, [item('sessions', s2)], { now: NOW })
    expect(both.sessions.find((s) => s.id === 's2')?.endedAt).toBeNull()
    expect(both.sessions.find((s) => s.id === 's1')).toMatchObject({ endedAt: s1.startedAt, minutes: 0, updatedAt: NOW })
  })

  it('đi qua reducer (sync/apply): kết quả hợp lệ theo schema của ứng dụng', () => {
    const data = seeded()
    const out = reducer(data, actions.applySync([item('notes', newNote({ id: 'n9', title: 'Qua reducer', updatedAt: NOW }))]))
    expect(out.notes.some((n) => n.id === 'n9')).toBe(true)
  })
})
