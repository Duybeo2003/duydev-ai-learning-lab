import { describe, expect, it } from 'vitest'
import { parseCards } from './cards'
import { addDays } from './dates'
import { newNote, newSession } from './factories'
import { journalFor, newJournal } from './journal'
import { reviewForStatus, scheduleNext, startReview } from './review'
import { createInitialData } from './seed'
import { statsByDay } from './streak'
import { REVIEW_DAYS_KEPT, type AppData } from './types'
import { reducer } from '../state/reducer'
import { actions } from '../state/actions'
import { dropForeignRunning, mergeData } from '../storage/backup'

/** Các lỗi do code-review mốc M3 phát hiện (đánh số theo nhật ký docs/skill-usage.md). */
const NOW = '2026-11-27T03:00:00.000Z'
const seeded = (): AppData => createInitialData(NOW, '2026-11-27', () => crypto.randomUUID())

describe('sửa lỗi code-review M3', () => {
  it('#1 số lần ôn đếm trong meta.reviewsByDay (không phụ thuộc nhật ký hoạt động bị cắt), giữ tối đa REVIEW_DAYS_KEPT ngày', () => {
    const note = newNote({ id: 'n', title: 'N', body: 'A? :: 1', review: startReview('2026-11-27') })
    let data: AppData = { ...seeded(), notes: [note] }
    const card = parseCards('n', note.body)[0]
    const state = { id: card.id, noteId: 'n', step: 1, dueOn: '2026-11-28', lastReviewedOn: '2026-11-27', updatedAt: NOW }
    data = reducer(data, { type: 'review/card', state, reviewedOn: '2026-11-27', activity: null })
    data = reducer(data, {
      type: 'review/note',
      noteId: 'n',
      review: scheduleNext(note.review, 'forgot', '2026-11-27'),
      reviewedOn: '2026-11-27',
      at: NOW,
      activity: null,
    })
    // Vào/bỏ hàng ôn không phải một lần ôn.
    data = reducer(data, { type: 'review/note', noteId: 'n', review: null, reviewedOn: null, at: NOW, activity: null })
    expect(data.meta.reviewsByDay).toEqual({ '2026-11-27': 2 })
    expect(data.activity).toHaveLength(0)
    expect(statsByDay(data).get('2026-11-27')?.reviews).toBe(2)

    const many: Record<string, number> = {}
    for (let i = 0; i < REVIEW_DAYS_KEPT; i++) many[addDays('2025-01-01', i)] = 1
    data = reducer({ ...data, meta: { ...data.meta, reviewsByDay: many } }, { type: 'review/card', state, reviewedOn: '2026-11-27', activity: null })
    const days = Object.keys(data.meta.reviewsByDay!)
    expect(days).toHaveLength(REVIEW_DAYS_KEPT)
    expect(days).not.toContain('2025-01-01')
    expect(data.meta.reviewsByDay!['2026-11-27']).toBe(1)
  })

  it('#1 hợp nhất sao lưu lấy số lớn hơn mỗi ngày; thay thế lấy thống kê của bản sao lưu; xóa hết thì xóa thống kê', () => {
    const base = seeded()
    const local: AppData = { ...base, meta: { ...base.meta, revision: 7, reviewsByDay: { '2026-11-26': 3, '2026-11-27': 1 } } }
    const incoming: AppData = { ...base, meta: { ...base.meta, reviewsByDay: { '2026-11-27': 4, '2026-11-20': 2 } } }
    expect(mergeData(local, incoming).data.meta.reviewsByDay).toEqual({ '2026-11-20': 2, '2026-11-26': 3, '2026-11-27': 4 })
    const replaced = reducer(local, actions.replaceData(incoming, 'thử'))
    expect(replaced.meta.reviewsByDay).toEqual({ '2026-11-27': 4, '2026-11-20': 2 })
    expect(replaced.meta.revision).toBe(7)
    expect(reducer(local, { type: 'data/clearAll' }).meta.reviewsByDay).toBeUndefined()
  })

  it('#2/#9 hai nhật ký cùng ngày có sẵn (sau hợp nhất) vẫn sửa được; tạo thêm hay đổi ngày trùng thì bị chặn; nhật ký mẫu không tính', () => {
    const a = newJournal('2026-11-27', NOW)
    const b = newJournal('2026-11-27', NOW)
    const data: AppData = { ...seeded(), notes: [a, b] }
    const edited = reducer(data, { type: 'note/update', note: { ...a, body: 'sửa được' }, activity: null })
    expect(edited.notes[0].body).toBe('sửa được')
    expect(() => reducer(data, { type: 'note/create', note: newJournal('2026-11-27', NOW), activity: null })).toThrow(/đã có nhật ký/)
    const c = newJournal('2026-11-28', NOW)
    const withC = reducer(data, { type: 'note/create', note: c, activity: null })
    expect(() => reducer(withC, { type: 'note/update', note: { ...c, journalDate: '2026-11-27' }, activity: null })).toThrow(/đã có nhật ký/)

    const sample = { ...newJournal('2026-11-27', NOW), isSample: true }
    const onlySample: AppData = { ...seeded(), notes: [sample] }
    expect(journalFor(onlySample.notes, '2026-11-27')).toBeNull()
    expect(reducer(onlySample, { type: 'note/create', note: a, activity: null }).notes).toHaveLength(2)
  })

  it('#3 phiên "đang chạy" trong file sao lưu không chạy tiếp khi hợp nhất hay thay thế; phiên đang chạy của kho này được giữ', () => {
    const mine = newSession({ id: 'mine' })
    const foreign = newSession({ id: 'foreign' })
    const ended = newSession({ id: 'ended', startedAt: NOW, endedAt: NOW, minutes: 20 })
    const local: AppData = { ...seeded(), sessions: [mine] }
    const incoming: AppData = { ...seeded(), sessions: [foreign, ended, { ...mine }] }
    expect(dropForeignRunning(incoming.sessions, local.sessions).map((s) => s.id)).toEqual(['ended', 'mine'])
    const merged = mergeData(local, incoming).data
    expect(merged.sessions.filter((s) => s.endedAt === null).map((s) => s.id)).toEqual(['mine'])
    expect(merged.sessions.map((s) => s.id).sort()).toEqual(['ended', 'mine'])
    const replaced = reducer({ ...seeded(), sessions: [] }, actions.replaceData(incoming, 'thử'))
    expect(replaced.sessions.map((s) => s.id)).toEqual(['ended'])
  })

  it('#4 hàng ôn đi cùng trạng thái "Cần ôn lại"; bỏ khỏi hàng ôn thì chuyển sang "Đã hiểu"', () => {
    const due = startReview('2026-11-27')
    expect(reviewForStatus('review', null, '2026-11-27')).toEqual(due)
    const kept = { step: 3, dueOn: '2026-12-01', lastReviewedOn: '2026-11-24' }
    expect(reviewForStatus('review', kept, '2026-11-27')).toBe(kept)
    expect(reviewForStatus('understood', kept, '2026-11-27')).toBeNull()
    expect(reviewForStatus('draft', null, '2026-11-27')).toBeNull()

    const note = newNote({ id: 'n', title: 'N', status: 'review', review: due })
    const data = reducer({ ...seeded(), notes: [note] }, actions.removeFromReview(note))
    expect(data.notes[0]).toMatchObject({ review: null, status: 'understood' })
    expect(data.meta.reviewsByDay).toBeUndefined()
  })

  it('#5/#6 dừng phiên quên quá 24 giờ: ghi 24 giờ và kết thúc đúng lúc đó; dưới 1 phút thì không ghi hoạt động', () => {
    const old = newSession({ startedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() })
    const stop = actions.stopSession(old, null)
    if (stop.type !== 'session/stop') throw new Error('sai loại lệnh')
    expect(stop.minutes).toBe(1440)
    expect(Date.parse(stop.endedAt) - Date.parse(old.startedAt)).toBe(1440 * 60_000)
    expect(stop.activity?.kind).toBe('session_recorded')
    const quick = actions.stopSession(newSession({ startedAt: new Date(Date.now() - 20_000).toISOString() }), null)
    if (quick.type !== 'session/stop') throw new Error('sai loại lệnh')
    expect(quick.minutes).toBe(0)
    expect(quick.activity).toBeNull()
  })

  it('#8 không tạo thẻ giả: tiêu đề, "::" trong code `…`; bỏ ô checklist và số thứ tự khỏi câu hỏi', () => {
    const body = [
      '## Q :: A',
      'Trong Haskell dùng `x :: Int` để khai báo kiểu',
      '- [ ] Webhook là gì? :: Lời gọi ngược',
      '1. JWT gồm mấy phần? :: Ba phần',
      'Lệnh `ls -la` làm gì? :: Liệt kê cả file ẩn',
    ].join('\n')
    expect(parseCards('n', body).map((c) => [c.question, c.answer])).toEqual([
      ['Webhook là gì?', 'Lời gọi ngược'],
      ['JWT gồm mấy phần?', 'Ba phần'],
      ['Lệnh `ls -la` làm gì?', 'Liệt kê cả file ẩn'],
    ])
  })
})
