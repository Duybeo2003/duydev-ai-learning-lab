import { describe, expect, it } from 'vitest'
import { newNote, newSkill, newSkillRun, newStep, newWorkflow, newWorkflowRun } from '../domain/factories'
import { stableStringify } from '../domain/hash'
import { createInitialData } from '../domain/seed'
import { setVerification } from '../domain/skillRules'
import type { AppData, Skill } from '../domain/types'
import { reducer } from './reducer'

const NOW = '2026-11-25T08:00:00.000Z'
const LATER = '2026-11-26T08:00:00.000Z'
const seeded = (): AppData => createInitialData(NOW, '2026-11-25', () => crypto.randomUUID())

describe('lộ trình', () => {
  it('xóa chủ đề: bài học, skill, workflow liên quan chuyển về Chưa phân loại, nội dung giữ nguyên', () => {
    const data = seeded()
    const topic = data.topics[2]
    const note = newNote({ title: 'HTTP', topicId: topic.id, body: 'Giữ nguyên' })
    const skill = newSkill({ name: 'S', topicId: topic.id })
    const wf = newWorkflow({ name: 'W', topicId: topic.id })
    const before: AppData = { ...data, notes: [note], skills: [skill], workflows: [wf] }
    const after = reducer(before, { type: 'topic/delete', id: topic.id, at: LATER, activity: null })
    expect(after.topics).toHaveLength(11)
    expect(after.notes[0]).toMatchObject({ topicId: null, body: 'Giữ nguyên', title: 'HTTP' })
    expect(after.skills[0].topicId).toBeNull()
    expect(after.workflows[0].topicId).toBeNull()
  })
  it('đổi trạng thái: Hoàn thành ghi completedAt, đổi lại thì bỏ completedAt', () => {
    const data = seeded()
    const id = data.topics[0].id
    const done = reducer(data, { type: 'topic/setStatus', id, status: 'done', at: LATER, activity: null })
    expect(done.topics[0].completedAt).toBe(LATER)
    const again = reducer(done, { type: 'topic/setStatus', id, status: 'in_progress', at: LATER, activity: null })
    expect(again.topics[0].completedAt).toBeUndefined()
  })
  it('sắp xếp lên/xuống, không vượt biên', () => {
    const data = seeded()
    const [first, second] = data.topics
    const moved = reducer(data, { type: 'topic/move', id: second.id, direction: -1, at: LATER })
    expect(moved.topics[0].id).toBe(second.id)
    expect(moved.topics[1].id).toBe(first.id)
    expect(reducer(moved, { type: 'topic/move', id: second.id, direction: -1, at: LATER })).toBe(moved)
  })
})

describe('skill và liên kết', () => {
  function withLinks(): { data: AppData; skill: Skill } {
    const data = seeded()
    const skill = newSkill({ name: 'Viết commit message', instructions: 'Nội dung' })
    const note = newNote({ id: 'n1', title: 'Bài liên kết', skillIds: [skill.id], body: 'Nội dung bài' })
    const other = newNote({ id: 'n2', title: 'Không liên kết' })
    const step = { ...newStep('ai'), title: 'Bước AI', prompt: 'Prompt giữ nguyên', skillIds: [skill.id] }
    const wf = newWorkflow({ id: 'w1', name: 'WF', steps: [step, newStep('action')] })
    return { data: { ...data, skills: [skill], notes: [note, other], workflows: [wf] }, skill }
  }
  it('skill vào thùng rác: liên kết còn nguyên (để khôi phục); xóa vĩnh viễn chỉ gỡ skillIds, mọi nội dung khác giữ nguyên', () => {
    const { data, skill } = withLinks()
    const trashed = reducer(data, { type: 'trash/move', collection: 'skills', id: skill.id, at: LATER, activity: null })
    expect(trashed.skills[0].deletedAt).toBe(LATER)
    expect(trashed.notes[0].skillIds).toEqual([skill.id])
    expect(() => reducer(data, { type: 'trash/purge', collection: 'skills', id: skill.id, expectedDeletedAt: LATER, at: LATER, activity: null })).toThrow(/thùng rác/)
    const after = reducer(trashed, { type: 'trash/purge', collection: 'skills', id: skill.id, expectedDeletedAt: LATER, at: LATER, activity: null })
    expect(after.skills).toHaveLength(0)
    const strip = (o: object) => {
      const { skillIds: _s, updatedAt: _u, ...rest } = o as Record<string, unknown>
      return rest
    }
    expect(strip(after.notes[0])).toEqual(strip(data.notes[0]))
    expect(after.notes[0].skillIds).toEqual([])
    expect(after.notes[1]).toBe(data.notes[1])
    const { steps: stepsAfter, ...wfAfter } = after.workflows[0]
    const { steps: stepsBefore, ...wfBefore } = data.workflows[0]
    expect({ ...wfAfter, updatedAt: '' }).toEqual({ ...wfBefore, updatedAt: '' })
    expect(stepsAfter.map(strip)).toEqual(stepsBefore.map(strip))
    expect(stepsAfter[0].skillIds).toEqual([])
  })
  it('liên kết bài học từ trang skill: thêm/bớt đúng bài, cập nhật updatedAt', () => {
    const { data, skill } = withLinks()
    const after = reducer(data, { type: 'skill/setLinkedNotes', skillId: skill.id, noteIds: ['n2'], at: LATER })
    expect(after.notes.find((n) => n.id === 'n1')?.skillIds).toEqual([])
    expect(after.notes.find((n) => n.id === 'n2')?.skillIds).toEqual([skill.id])
  })
  it('không xóa và không đổi kết quả của lần thử đang dùng để kiểm chứng', () => {
    const base = newSkill({ name: 'K', instructions: 'Hướng dẫn' })
    const run = newSkillRun(base)
    const verified = setVerification({ ...base, testRuns: [run] }, run.id, NOW)
    const data = { ...seeded(), skills: [verified] }
    expect(() => reducer(data, { type: 'skill/deleteRun', skillId: verified.id, runId: run.id, at: LATER })).toThrow(/kiểm chứng/)
    expect(() =>
      reducer(data, { type: 'skill/saveRun', skillId: verified.id, run: { ...run, outcome: 'failed' }, base: stableStringify(run), at: LATER, activity: null }),
    ).toThrow(/kiểm chứng/)
    // Sửa ghi chú (không đổi kết quả/loại) vẫn được.
    const ok = reducer(data, { type: 'skill/saveRun', skillId: verified.id, run: { ...run, notes: 'thêm ghi chú' }, base: stableStringify(run), at: LATER, activity: null })
    expect(ok.skills[0].testRuns[0].notes).toBe('thêm ghi chú')
  })
  it('sửa lần thử đã bị xóa ở tab khác: báo lỗi, không "hồi sinh" lần thử', () => {
    const skill = newSkill({ name: 'K', instructions: 'Hướng dẫn' })
    const run = newSkillRun(skill)
    const data = { ...seeded(), skills: [skill] } // lần thử đã bị xóa
    expect(() =>
      reducer(data, { type: 'skill/saveRun', skillId: skill.id, run: { ...run, notes: 'sửa' }, base: stableStringify(run), at: LATER, activity: null }),
    ).toThrow(/không còn tồn tại/)
  })
  it('sửa lần thử mà tab khác vừa sửa (bản chụp khác): báo lỗi, giữ bản của tab khác', () => {
    const skill = newSkill({ name: 'K', instructions: 'Hướng dẫn' })
    const run = newSkillRun(skill)
    const otherTab = { ...run, notes: 'tab khác sửa' }
    const data = { ...seeded(), skills: [{ ...skill, testRuns: [otherTab] }] }
    expect(() =>
      reducer(data, { type: 'skill/saveRun', skillId: skill.id, run: { ...run, notes: 'của tôi' }, base: stableStringify(run), at: LATER, activity: null }),
    ).toThrow(/tab khác/)
  })
  it('lần thử mới trùng id đã có: báo lỗi, không ghi đè', () => {
    const skill = newSkill({ name: 'K', instructions: 'Hướng dẫn' })
    const run = newSkillRun(skill)
    const data = { ...seeded(), skills: [{ ...skill, testRuns: [run] }] }
    expect(() =>
      reducer(data, { type: 'skill/saveRun', skillId: skill.id, run: { ...run, notes: 'x' }, base: null, at: LATER, activity: null }),
    ).toThrow(/đã tồn tại/)
  })
  it('ghi lần thử với ví dụ vừa bị xóa ở tab khác: exampleId = null (không lưu liên kết hỏng)', () => {
    const skill = newSkill({ name: 'K', instructions: 'Hướng dẫn' })
    const run = { ...newSkillRun(skill), exampleId: 'vi-du-da-xoa' }
    const data = { ...seeded(), skills: [skill] }
    const after = reducer(data, { type: 'skill/saveRun', skillId: skill.id, run, base: null, at: LATER, activity: null })
    expect(after.skills[0].testRuns[0].exampleId).toBeNull()
  })
  it('workflow: sửa lần chạy đã bị xóa hoặc đã đổi ở tab khác đều bị từ chối', () => {
    const run = newWorkflowRun()
    const wf = newWorkflow({ name: 'W' })
    const removed = { ...seeded(), workflows: [wf] }
    expect(() =>
      reducer(removed, { type: 'workflow/saveRun', workflowId: wf.id, run, base: stableStringify(run), at: LATER, activity: null }),
    ).toThrow(/không còn tồn tại/)
    const changed = { ...seeded(), workflows: [{ ...wf, testRuns: [{ ...run, notes: 'tab khác' }] }] }
    expect(() =>
      reducer(changed, { type: 'workflow/saveRun', workflowId: wf.id, run, base: stableStringify(run), at: LATER, activity: null }),
    ).toThrow(/tab khác/)
    const added = reducer(removed, { type: 'workflow/saveRun', workflowId: wf.id, run, base: null, at: LATER, activity: null })
    expect(added.workflows[0].testRuns).toHaveLength(1)
  })
  it('kiểm chứng bằng lần thử đối chứng bị từ chối', () => {
    const base = newSkill({ name: 'K', instructions: 'Hướng dẫn' })
    const run = { ...newSkillRun(base), mode: 'baseline' as const }
    const data = { ...seeded(), skills: [{ ...base, testRuns: [run] }] }
    expect(() => reducer(data, { type: 'skill/verify', skillId: base.id, runId: run.id, at: LATER, activity: null })).toThrow()
  })
  it('tạo bài học có liên kết tới skill/chủ đề vừa bị xóa ở tab khác: bỏ liên kết hỏng', () => {
    const data = seeded()
    const note = newNote({ title: 'Mới', skillIds: ['skill-da-xoa'], topicId: 'topic-da-xoa' })
    const after = reducer(data, { type: 'note/create', note, activity: null })
    const saved = after.notes.find((n) => n.id === note.id)
    expect(saved?.skillIds).toEqual([])
    expect(saved?.topicId).toBeNull()
  })
})

describe('dữ liệu', () => {
  it('xóa nội dung minh họa chỉ xóa mục isSample, gỡ liên kết tới skill mẫu', () => {
    const data = seeded()
    const sampleSkillId = data.skills[0].id
    const real = newNote({ title: 'Bài thật', skillIds: [sampleSkillId] })
    const after = reducer({ ...data, notes: [...data.notes, real] }, { type: 'data/removeSamples' })
    expect(after.notes.map((n) => n.title)).toEqual(['Bài thật'])
    expect(after.notes[0].skillIds).toEqual([])
    expect(after.skills).toHaveLength(0)
    expect(after.workflows).toHaveLength(0)
    expect(after.topics).toHaveLength(12)
  })
  it('hoạt động được giới hạn 300 sự kiện mới nhất', () => {
    let data = seeded()
    for (let i = 0; i < 305; i++) {
      data = reducer(data, {
        type: 'note/create',
        note: newNote({ title: `B${i}` }),
        activity: { id: `a${i}`, at: NOW, kind: 'note_created', title: `B${i}` },
      })
    }
    expect(data.activity).toHaveLength(300)
    expect(data.activity[0].title).toBe('B304')
  })
})

describe('thùng rác, việc trong chủ đề, nhật ký, sao lưu (v3)', () => {
  it('ghi chú vào thùng rác rồi khôi phục nguyên vẹn; xóa vĩnh viễn gỡ cả trạng thái thẻ ôn', () => {
    const note = newNote({ id: 'n-trash', title: 'Sẽ xóa', body: 'Nội dung' })
    const data = { ...seeded(), notes: [note], cards: [{ id: 'c1', noteId: note.id, step: 1, dueOn: '2026-11-25', lastReviewedOn: null, updatedAt: NOW }] }
    const trashed = reducer(data, { type: 'trash/move', collection: 'notes', id: note.id, at: LATER, activity: null })
    expect(trashed.notes[0]).toMatchObject({ deletedAt: LATER, body: 'Nội dung' })
    expect(() => reducer(trashed, { type: 'trash/move', collection: 'notes', id: note.id, at: LATER, activity: null })).toThrow(/đã nằm trong thùng rác/)
    const restored = reducer(trashed, { type: 'trash/restore', collection: 'notes', id: note.id, at: LATER, activity: null })
    expect(restored.notes[0]).toMatchObject({ deletedAt: null, body: 'Nội dung' })
    const purged = reducer(trashed, { type: 'trash/purge', collection: 'notes', id: note.id, expectedDeletedAt: LATER, at: LATER, activity: null })
    expect(purged.notes).toHaveLength(0)
    expect(purged.cards).toHaveLength(0)
  })
  it('việc trong chủ đề: thêm, đổi tên, xong (ghi doneAt), sắp xếp, xóa; tên trống bị từ chối', () => {
    const data = seeded()
    const topic = data.topics[0]
    const added = reducer(data, { type: 'task/add', topicId: topic.id, task: { id: 'tk', title: 'Việc mới', done: false, doneAt: null }, at: LATER })
    expect(added.topics[0].tasks.at(-1)?.title).toBe('Việc mới')
    expect(() => reducer(data, { type: 'task/add', topicId: topic.id, task: { id: 'tk2', title: '  ', done: false, doneAt: null }, at: LATER })).toThrow()
    const done = reducer(added, { type: 'task/setDone', topicId: topic.id, taskId: 'tk', done: true, at: LATER, activity: null })
    expect(done.topics[0].tasks.at(-1)).toMatchObject({ done: true, doneAt: LATER })
    const undone = reducer(done, { type: 'task/setDone', topicId: topic.id, taskId: 'tk', done: false, at: LATER, activity: null })
    expect(undone.topics[0].tasks.at(-1)).toMatchObject({ done: false, doneAt: null })
    const moved = reducer(added, { type: 'task/move', topicId: topic.id, taskId: 'tk', direction: -1, at: LATER })
    expect(moved.topics[0].tasks.at(-2)?.id).toBe('tk')
    const removed = reducer(added, { type: 'task/delete', topicId: topic.id, taskId: 'tk', at: LATER })
    expect(removed.topics[0].tasks.some((t) => t.id === 'tk')).toBe(false)
    // Trạng thái chủ đề không tự đổi khi mọi việc xong.
    expect(done.topics[0].status).toBe(topic.status)
  })
  it('mỗi ngày nhiều nhất một nhật ký (không tính nhật ký trong thùng rác)', () => {
    const j1 = newNote({ id: 'j1', title: 'Nhật ký 25/11', kind: 'journal', journalDate: '2026-11-25' })
    const data = { ...seeded(), notes: [j1] }
    const j2 = newNote({ id: 'j2', title: 'Trùng ngày', kind: 'journal', journalDate: '2026-11-25' })
    expect(() => reducer(data, { type: 'note/create', note: j2, activity: null })).toThrow(/đã có nhật ký/)
    const trashed = reducer(data, { type: 'trash/move', collection: 'notes', id: 'j1', at: LATER, activity: null })
    const withJ2 = reducer(trashed, { type: 'note/create', note: j2, activity: null })
    expect(withJ2.notes).toHaveLength(2)
    // Khôi phục j1 khi ngày đó đã có j2 → từ chối, không tạo 2 nhật ký cùng ngày.
    expect(() => reducer(withJ2, { type: 'trash/restore', collection: 'notes', id: 'j1', at: LATER, activity: null })).toThrow(/đã có nhật ký/)
  })
  it('ghi mốc sao lưu bằng revision của chính lần ghi đó', () => {
    const data = { ...seeded(), meta: { revision: 7, savedAt: NOW, lastBackupAt: null, lastBackupRevision: null } }
    const after = reducer(data, { type: 'meta/recordBackup', at: LATER, revision: data.meta.revision })
    expect(after.meta).toMatchObject({ lastBackupAt: LATER, lastBackupRevision: 8 })
  })
  it('xóa chủ đề: tài liệu và phiên học của chủ đề cũng về "Chưa phân loại"', () => {
    const data = seeded()
    const topicId = data.topics[0].id
    const withItems = {
      ...data,
      resources: [{ ...data.resources[0], topicId }],
      sessions: [{ id: 's1', topicId, startedAt: NOW, endedAt: LATER, minutes: 30, note: '', createdAt: NOW, updatedAt: NOW }],
    }
    const after = reducer(withItems, { type: 'topic/delete', id: topicId, at: LATER, activity: null })
    expect(after.resources[0].topicId).toBeNull()
    expect(after.sessions[0]).toMatchObject({ topicId: null, minutes: 30 })
  })
})

describe('xóa vĩnh viễn an toàn (sau code-review M1)', () => {
  it('từ chối xóa vĩnh viễn khi mục đã được khôi phục rồi xóa lại ở tab khác (deletedAt khác bản người dùng thấy)', () => {
    const note = newNote({ id: 'n-x', title: 'X' })
    const data = { ...seeded(), notes: [note] }
    const firstTrash = reducer(data, { type: 'trash/move', collection: 'notes', id: 'n-x', at: NOW, activity: null })
    const restored = reducer(firstTrash, { type: 'trash/restore', collection: 'notes', id: 'n-x', at: LATER, activity: null })
    const edited = reducer(restored, { type: 'note/update', note: { ...restored.notes[0], body: 'Nội dung mới' }, activity: null })
    const trashedAgain = reducer(edited, { type: 'trash/move', collection: 'notes', id: 'n-x', at: LATER, activity: null })
    expect(() =>
      reducer(trashedAgain, { type: 'trash/purge', collection: 'notes', id: 'n-x', expectedDeletedAt: NOW, at: LATER, activity: null }),
    ).toThrow(/khôi phục rồi xóa lại/)
    expect(() => reducer(restored, { type: 'trash/purge', collection: 'notes', id: 'n-x', expectedDeletedAt: NOW, at: LATER, activity: null })).toThrow(
      /vừa được khôi phục/,
    )
  })
})
