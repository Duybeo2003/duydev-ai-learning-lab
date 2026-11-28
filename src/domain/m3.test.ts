import { describe, expect, it } from 'vitest'
import { parseCards } from './cards'
import { addDays, daysBetween, isoFromLocal, localDateOfIso, localTimeOfIso, weekdayMondayFirst } from './dates'
import { newNote, newSession, newTopic } from './factories'
import { dueCards, dueNotes, nextDueDate, openQuestions, scheduleNext, startReview } from './review'
import { formatElapsed, formatMinutes, minutesBetween, runningSession, totalMinutes } from './sessions'
import { currentStreak, heatmap, lastDays, levelOf, statsByDay } from './streak'
import { createInitialData } from './seed'
import type { AppData } from './types'
import { reducer } from '../state/reducer'
import { journalFor, newJournal } from './journal'
import { EMPTY_NOTE_FILTERS, filterNotes } from './search'

const NOW = '2026-11-27T03:00:00.000Z'
const seeded = (): AppData => createInitialData(NOW, '2026-11-27', () => crypto.randomUUID())

describe('ngày', () => {
  it('cộng ngày qua tháng/năm, khoảng cách ngày, thứ trong tuần (thứ Hai = 0)', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-11-27', '2026-12-04')).toBe(7)
    expect(weekdayMondayFirst('2026-11-30')).toBe(0) // Thứ Hai
    expect(weekdayMondayFirst('2026-11-29')).toBe(6) // Chủ nhật
    const iso = isoFromLocal('2026-11-27', '08:30')!
    expect(localDateOfIso(iso)).toBe('2026-11-27')
    expect(localTimeOfIso(iso)).toBe('08:30')
    expect(isoFromLocal('2026-02-30', '08:00')).toBeNull()
    expect(isoFromLocal('2026-11-27', '8h')).toBeNull()
  })
})

describe('lịch ôn ngắt quãng', () => {
  it('vào hàng ôn: đến hạn hôm nay; nhớ → bậc tăng, hạn 3/7/14/30 ngày; chưa nhớ → bậc 1, hạn 1 ngày; tối đa bậc 5', () => {
    expect(startReview('2026-11-27')).toEqual({ step: 1, dueOn: '2026-11-27', lastReviewedOn: null })
    let s = scheduleNext({ step: 1 }, 'remembered', '2026-11-27')
    expect(s).toEqual({ step: 2, dueOn: '2026-11-30', lastReviewedOn: '2026-11-27' })
    s = scheduleNext(s, 'remembered', '2026-11-30')
    expect(s.dueOn).toBe('2026-12-07')
    expect(scheduleNext({ step: 5 }, 'remembered', '2026-11-27')).toMatchObject({ step: 5, dueOn: '2026-12-27' })
    expect(scheduleNext({ step: 4 }, 'forgot', '2026-11-27')).toMatchObject({ step: 1, dueOn: '2026-11-28' })
    expect(scheduleNext(null, 'remembered', '2026-11-27')).toMatchObject({ step: 1, dueOn: '2026-11-28' })
  })
  it('ghi chú đến hạn: chỉ ghi chú thật, còn dùng, có lịch và hạn ≤ hôm nay', () => {
    const due = newNote({ id: 'due', title: 'Đến hạn', review: { step: 1, dueOn: '2026-11-27', lastReviewedOn: null } })
    const later = newNote({ id: 'later', title: 'Chưa', review: { step: 2, dueOn: '2026-11-30', lastReviewedOn: null } })
    const trashed = { ...due, id: 'trash', deletedAt: NOW }
    const sample = { ...due, id: 'sample', isSample: true }
    const data = { ...seeded(), notes: [due, later, trashed, sample] }
    expect(dueNotes(data, '2026-11-27').map((n) => n.id)).toEqual(['due'])
    expect(nextDueDate(data, '2026-11-27')).toBe('2026-11-30')
  })
})

describe('thẻ hỏi–đáp', () => {
  it('tách dòng "Câu hỏi :: Trả lời", bỏ khối code và dòng mẫu; id ổn định theo câu hỏi', () => {
    const body = '- 401 là gì? :: Chưa xác thực\n```\na :: b\n```\nCâu hỏi :: Trả lời\nHTTP 5xx? :: Lỗi máy chủ'
    const cards = parseCards('n1', body)
    expect(cards.map((c) => [c.question, c.answer])).toEqual([
      ['401 là gì?', 'Chưa xác thực'],
      ['HTTP 5xx?', 'Lỗi máy chủ'],
    ])
    expect(parseCards('n1', '401 là gì? :: Câu trả lời khác')[0].id).toBe(cards[0].id)
    expect(parseCards('n2', '401 là gì? :: x')[0].id).not.toBe(cards[0].id)
    expect(cards[0].id).toMatch(/^[A-Za-z0-9_-]+$/)
  })
  it('thẻ mới đến hạn ngay; thẻ đã ôn theo lịch riêng; bỏ qua ghi chú mẫu', () => {
    const note = newNote({ id: 'n1', title: 'HTTP', body: 'A? :: 1\nB? :: 2' })
    const [a] = parseCards('n1', note.body)
    const data: AppData = {
      ...seeded(),
      notes: [note, { ...note, id: 'mau', isSample: true }],
      cards: [{ id: a.id, noteId: 'n1', step: 2, dueOn: '2026-11-30', lastReviewedOn: '2026-11-27', updatedAt: NOW }],
    }
    expect(dueCards(data, '2026-11-27').map((c) => c.question)).toEqual(['B?'])
    expect(dueCards(data, '2026-11-30').map((c) => c.question)).toEqual(['A?', 'B?'])
  })
})

describe('câu hỏi còn mở', () => {
  it('lấy gạch đầu dòng trong mục "Điều còn thắc mắc" và checklist chưa tick có "?"', () => {
    const note = newNote({
      id: 'q',
      title: 'Q',
      body: '## Nội dung\n- không phải câu hỏi\n## Điều còn thắc mắc\n- 401 khác 403?\n- Khi nào dùng PATCH\n## Khác\n- [ ] Webhook ký thế nào?\n- [x] Đã xong?',
    })
    expect(openQuestions([note]).map((q) => q.text)).toEqual(['401 khác 403?', 'Khi nào dùng PATCH', 'Webhook ký thế nào?'])
    expect(openQuestions([{ ...note, isSample: true }])).toEqual([])
  })
})

describe('phiên học và thống kê', () => {
  it('phút giữa hai thời điểm (làm tròn, kẹp 0..24 giờ), định dạng', () => {
    expect(minutesBetween('2026-11-27T01:00:00.000Z', '2026-11-27T01:25:20.000Z')).toBe(25)
    expect(minutesBetween('2026-11-27T01:00:00.000Z', '2026-11-25T01:00:00.000Z')).toBe(0)
    expect(minutesBetween('2026-11-20T01:00:00.000Z', '2026-11-27T01:00:00.000Z')).toBe(1440)
    expect(formatMinutes(85)).toBe('1 giờ 25 phút')
    expect(formatMinutes(40)).toBe('40 phút')
    expect(formatElapsed(65_000)).toBe('01:05')
    expect(formatElapsed(3_725_000)).toBe('1:02:05')
  })
  it('tổng phút theo chủ đề (bỏ phiên đang chạy); phiên đang chạy', () => {
    const done = newSession({ topicId: 't', startedAt: NOW, endedAt: NOW, minutes: 30 })
    const other = newSession({ topicId: 'x', startedAt: NOW, endedAt: NOW, minutes: 10 })
    const running = newSession({ topicId: 't' })
    expect(totalMinutes([done, other, running], 't')).toBe(30)
    expect(totalMinutes([done, other, running])).toBe(40)
    expect(runningSession([done, running])?.id).toBe(running.id)
  })
  it('chuỗi ngày, 7 ngày gần nhất, lịch nhiệt — chỉ dữ liệu thật', () => {
    const today = '2026-11-27'
    const at = (date: string) => `${date}T03:00:00.000Z`
    const data: AppData = {
      ...seeded(),
      sessions: [
        newSession({ startedAt: at('2026-11-27'), endedAt: at('2026-11-27'), minutes: 45 }),
        newSession({ startedAt: at('2026-11-26'), endedAt: at('2026-11-26'), minutes: 130 }),
      ],
      notes: [newNote({ title: 'Hôm kia', createdAt: at('2026-11-25') }), newNote({ title: 'Mẫu', isSample: true, createdAt: at('2026-11-20') })],
    }
    const byDay = statsByDay(data)
    expect(currentStreak(byDay, today)).toBe(3)
    expect(currentStreak(byDay, '2026-11-28')).toBe(3) // hôm nay chưa học: chuỗi chưa đứt
    expect(currentStreak(byDay, '2026-11-29')).toBe(0)
    expect(lastDays(byDay, today)).toMatchObject({ minutes: 175, notes: 1, activeDays: 3 })
    expect(byDay.get('2026-11-20')).toBeUndefined() // ghi chú mẫu không tính
    expect(levelOf(byDay.get('2026-11-26'))).toBe(4)
    const grid = heatmap(byDay, today, 12)
    expect(grid).toHaveLength(12)
    expect(grid.every((col) => col.length === 7)).toBe(true)
    const last = grid[11]
    expect(last[0].date).toBe('2026-11-23') // thứ Hai của tuần chứa hôm nay
    expect(last.find((c) => c.date === today)?.level).toBe(2)
    expect(last.find((c) => c.date === '2026-11-29')?.future).toBe(true)
  })
})

describe('reducer: phiên học, ôn tập, nhật ký', () => {
  it('chỉ một phiên chạy; dừng ghi phút; dừng lại lần nữa bị từ chối; thêm tay phải có kết thúc', () => {
    const topic = newTopic({ title: 'T' })
    const base = { ...seeded(), topics: [topic] }
    const running = newSession({ topicId: topic.id })
    const started = reducer(base, { type: 'session/start', session: running })
    expect(() => reducer(started, { type: 'session/start', session: newSession() })).toThrow(/Đang có một phiên/)
    const stopped = reducer(started, { type: 'session/stop', id: running.id, endedAt: NOW, minutes: 25, activity: null })
    expect(stopped.sessions[0]).toMatchObject({ endedAt: NOW, minutes: 25 })
    expect(() => reducer(stopped, { type: 'session/stop', id: running.id, endedAt: NOW, minutes: 1, activity: null })).toThrow(/đã dừng/)
    expect(() => reducer(base, { type: 'session/save', session: newSession(), base: null, activity: null })).toThrow(/kết thúc/)
    const manual = newSession({ startedAt: NOW, endedAt: NOW, minutes: 40 })
    expect(reducer(stopped, { type: 'session/save', session: manual, base: null, activity: null }).sessions).toHaveLength(2)
  })
  it('ôn ghi chú cập nhật lịch; thẻ ghi trạng thái riêng; ghi chú trong thùng rác thì từ chối', () => {
    const note = newNote({ id: 'n', title: 'N', body: 'A? :: 1', review: startReview('2026-11-27') })
    const data = { ...seeded(), notes: [note] }
    const next = scheduleNext(note.review, 'remembered', '2026-11-27')
    const reviewed = reducer(data, { type: 'review/note', noteId: 'n', review: next, reviewedOn: '2026-11-27', at: NOW, activity: null })
    expect(reviewed.notes[0].review).toEqual(next)
    const card = parseCards('n', note.body)[0]
    const state = { id: card.id, noteId: 'n', step: 2, dueOn: '2026-11-30', lastReviewedOn: '2026-11-27', updatedAt: NOW }
    expect(reducer(data, { type: 'review/card', state, reviewedOn: '2026-11-27', activity: null }).cards).toEqual([state])
    const trashed = reducer(data, { type: 'trash/move', collection: 'notes', id: 'n', at: NOW, activity: null })
    expect(() => reducer(trashed, { type: 'review/note', noteId: 'n', review: null, reviewedOn: null, at: NOW, activity: null })).toThrow(/thùng rác/)
  })
})

describe('nhật ký học', () => {
  it('mỗi ngày một nhật ký: tìm theo ngày (bỏ bản trong thùng rác), tạo theo mẫu, reducer từ chối bản thứ hai', () => {
    const j = newJournal('2026-11-27', NOW)
    expect(j).toMatchObject({ kind: 'journal', journalDate: '2026-11-27', studyDate: '2026-11-27', title: 'Nhật ký 27/11/2026' })
    expect(j.body).toContain('## Hôm nay học gì')
    const data = reducer(seeded(), { type: 'note/create', note: j, activity: null })
    expect(journalFor(data.notes, '2026-11-27')?.id).toBe(j.id)
    expect(journalFor(data.notes, '2026-11-28')).toBeNull()
    expect(() => reducer(data, { type: 'note/create', note: newJournal('2026-11-27', NOW), activity: null })).toThrow(/đã có nhật ký/)
    const trashed = reducer(data, { type: 'trash/move', collection: 'notes', id: j.id, at: NOW, activity: null })
    expect(journalFor(trashed.notes, '2026-11-27')).toBeNull()
  })
  it('lọc ghi chú theo loại', () => {
    const notes = [newNote({ id: 'a', title: 'A' }), newJournal('2026-11-27', NOW)]
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, kind: 'journal' }).map((n) => n.kind)).toEqual(['journal'])
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, kind: 'note' }).map((n) => n.id)).toEqual(['a'])
  })
})
