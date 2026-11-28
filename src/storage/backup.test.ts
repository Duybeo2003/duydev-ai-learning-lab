import { describe, expect, it } from 'vitest'
import { newNote, newSkill, newTopic } from '../domain/factories'
import { createInitialData } from '../domain/seed'
import type { AppData } from '../domain/types'
import { V1_FIXTURE } from '../testing/fixtures'
import { MAX_IMPORT_BYTES, createBackupFile, mergeData, parseImportText, sanitizeRefs } from './backup'
import { composeV2NoteBody, migrateV1ToV2, parseAppData } from './migrations'
import { AppDataV1Schema } from './schema'
import { createMemoryStorage } from '../testing/fakes'
import { saveDraft, loadDraft, clearDraft, draftKey } from './draft'
import { quotaError } from '../testing/fakes'

const NOW = '2026-11-25T08:00:00.000Z'
const seeded = (): AppData => createInitialData(NOW, '2026-11-25', () => crypto.randomUUID())

describe('chuyển đổi v1 → v2 → v3', () => {
  it('giữ nguyên mọi trường của chủ đề, bài học, workflow; 6 trường nội dung ghép nguyên văn vào body; chỉ thêm trường mới rỗng', () => {
    const result = parseAppData(JSON.parse(JSON.stringify(V1_FIXTURE)), NOW, '2026-11-25')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.fromVersion).toBe(1)
    const data = result.data
    expect(data.schemaVersion).toBe(3)
    V1_FIXTURE.notes.forEach((v1Note, i) => {
      const { skillIds, body, kind, journalDate, favorite, review, deletedAt, ...rest } = data.notes[i]
      const { content, examples, understood, questions, practice, nextSteps, ...v1Rest } = v1Note
      expect(rest).toEqual(v1Rest)
      expect(body).toBe(composeV2NoteBody({ content, examples, understood, questions, practice, nextSteps }))
      for (const value of [content, examples, understood, questions, practice, nextSteps]) {
        if (value.trim()) expect(body).toContain(value)
      }
      expect({ skillIds, kind, journalDate, favorite, deletedAt }).toEqual({ skillIds: [], kind: 'note', journalDate: null, favorite: false, deletedAt: null })
      expect(review).toEqual(v1Note.status === 'review' ? { step: 1, dueOn: '2026-11-25', lastReviewedOn: null } : null)
    })
    V1_FIXTURE.topics.forEach((v1Topic, i) => {
      const { resources, goal, tasks, ...rest } = data.topics[i]
      expect(rest).toEqual(v1Topic)
      expect({ resources, goal, tasks }).toEqual({ resources: [], goal: '', tasks: [] })
    })
    const wf = data.workflows[0]
    const { steps, deletedAt: wfDeleted, ...wfRest } = wf
    const { steps: v1Steps, ...v1Rest } = V1_FIXTURE.workflows[0]
    expect(wfRest).toEqual(v1Rest)
    expect(wfDeleted).toBeNull()
    expect({ resources: data.resources, sessions: data.sessions, cards: data.cards }).toEqual({ resources: [], sessions: [], cards: [] })
    steps.forEach((s, i) => {
      const { skillIds, ...rest } = s
      expect(rest).toEqual(v1Steps[i])
      expect(skillIds).toEqual([])
    })
    expect(data.skills).toEqual([])
    expect(data.activity).toEqual(V1_FIXTURE.activity)
  })
  it('migrateV1ToV2 là hàm thuần trên dữ liệu đã kiểm tra', () => {
    const v1 = AppDataV1Schema.parse(V1_FIXTURE)
    expect(migrateV1ToV2(v1, NOW).meta).toEqual({ revision: 0, savedAt: NOW })
  })
  it('ghép body: mỗi mục có nội dung thành "## Tiêu đề", bỏ mục trống, giữ nguyên văn (kể cả khoảng trắng)', () => {
    const body = composeV2NoteBody({ content: '  Dòng 1\n', examples: '', understood: ' ', questions: '- Hỏi?', practice: '', nextSteps: '' })
    expect(body).toBe('## Nội dung kiến thức\n\n  Dòng 1\n\n\n## Điều còn thắc mắc\n\n- Hỏi?')
  })
  it('ghi chú v2 rất lớn (6 trường gần giới hạn) vẫn chuyển đổi được, không biến cả dữ liệu thành "hỏng"', () => {
    const v2 = migrateV1ToV2(AppDataV1Schema.parse(V1_FIXTURE), NOW)
    const big = 'x'.repeat(190_000)
    v2.notes[0] = { ...v2.notes[0], content: big, examples: big, understood: big, questions: big, practice: big, nextSteps: big }
    const result = parseAppData(JSON.parse(JSON.stringify(v2)), NOW, '2026-11-25')
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.notes[0].body.length).toBeGreaterThan(6 * 190_000)
  })
  it('báo lỗi rõ ràng với dữ liệu sai hoặc phiên bản lạ', () => {
    expect(parseAppData({ schemaVersion: 2, topics: 'x' }, NOW).ok).toBe(false)
    expect(parseAppData({ schemaVersion: 7 }, NOW)).toMatchObject({ ok: false, kind: 'newer' })
    expect(parseAppData([], NOW).ok).toBe(false)
  })
})

describe('xuất rồi nhập lại', () => {
  it('round-trip giống hệt (kể cả skill, lần thử, liên kết)', () => {
    const data = seeded()
    const skill = data.skills[0]
    const note = newNote({ title: 'Bài thật', skillIds: [skill.id], topicId: data.topics[0].id })
    const full: AppData = { ...data, notes: [...data.notes, note] }
    const text = JSON.stringify(createBackupFile(full, NOW), null, 2)
    const parsed = parseImportText(text, NOW)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.data).toEqual(full)
    expect(parsed.counts.notes).toBe(2)
    expect(parsed.sanitized).toEqual({ removedSkillLinks: 0, clearedTopicRefs: 0, removedCards: 0 })
  })
  it('nhận file sao lưu v1 và chuyển đổi', () => {
    const text = JSON.stringify({ app: 'duy-dev-ai-learning-lab', kind: 'website-backup', schemaVersion: 1, exportedAt: NOW, data: V1_FIXTURE })
    const parsed = parseImportText(text, NOW)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.fromVersion).toBe(1)
  })
  it('từ chối JSON hỏng, file của ứng dụng khác, ID trùng, skill vi phạm quy tắc kiểm chứng', () => {
    expect(parseImportText('{không phải json', NOW)).toMatchObject({ ok: false })
    // Giới hạn 100 MB (M4: file có thể kèm ảnh) tính theo byte UTF-8: 34 triệu ký tự tiếng Việt (3 byte/ký tự) ≈ 102 MB → bị từ chối.
    const big = '"' + 'ệ'.repeat(34 * 1024 * 1024) + '"'
    expect(big.length).toBeLessThan(MAX_IMPORT_BYTES)
    expect(parseImportText(big, NOW)).toEqual({ ok: false, errors: ['File lớn hơn 100 MB.'] })
    const wrongApp = parseImportText(JSON.stringify({ app: 'khac', kind: 'website-backup', schemaVersion: 2, exportedAt: NOW, data: {} }), NOW)
    expect(wrongApp.ok).toBe(false)
    const data = seeded()
    const dup = { ...data, topics: [...data.topics, data.topics[0]] }
    const dupResult = parseImportText(JSON.stringify(createBackupFile(dup, NOW)), NOW)
    expect(dupResult.ok).toBe(false)
    if (!dupResult.ok) expect(dupResult.errors.join(' ')).toContain('ID bị trùng')
    const badSkill = { ...data, skills: [{ ...data.skills[0], status: 'verified' as const }] }
    const badResult = parseImportText(JSON.stringify(createBackupFile(badSkill, NOW)), NOW)
    expect(badResult.ok).toBe(false)
    if (!badResult.ok) expect(badResult.errors.join(' ')).toContain('Đã kiểm chứng')
  })
  it('báo lỗi kèm vị trí trường', () => {
    const data = seeded()
    const bad = { ...data, notes: [{ ...data.notes[0], title: '' }] }
    const result = parseImportText(JSON.stringify(createBackupFile(bad, NOW)), NOW)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatch(/^notes\[0\]\.title:/)
  })
})

describe('hợp nhất', () => {
  it('giữ bản updatedAt mới hơn, bằng nhau giữ bản hiện tại, thêm mục mới, không xóa mục nào', () => {
    const current = seeded()
    const a = newNote({ id: 'note-a', title: 'A hiện tại', updatedAt: '2026-11-20T00:00:00.000Z' })
    const b = newNote({ id: 'note-b', title: 'B hiện tại', updatedAt: '2026-11-20T00:00:00.000Z' })
    const onlyMine = newNote({ id: 'note-mine', title: 'Chỉ ở máy này' })
    const cur: AppData = { ...current, notes: [a, b, onlyMine] }
    const incoming: AppData = {
      ...current,
      notes: [
        { ...a, title: 'A trong file (mới hơn)', updatedAt: '2026-11-21T00:00:00.000Z' },
        { ...b, title: 'B trong file (bằng giờ)' },
        newNote({ id: 'note-new', title: 'Mới từ file' }),
      ],
      topics: [...current.topics, newTopic({ id: 'topic-new', title: 'Chủ đề mới' })],
    }
    const result = mergeData(cur, incoming)
    expect(result.data.notes.map((n) => n.title)).toEqual(['A trong file (mới hơn)', 'B hiện tại', 'Chỉ ở máy này', 'Mới từ file'])
    expect(result.counts.notes).toEqual({ added: 1, updated: 1, unchanged: 1 })
    expect(result.data.topics.at(-1)?.title).toBe('Chủ đề mới')
    expect(result.counts.topics.added).toBe(1)
  })
  it('gỡ liên kết hỏng sau khi hợp nhất và báo số lượng', () => {
    const current = seeded()
    const incoming: AppData = {
      ...current,
      notes: [newNote({ id: 'n-x', title: 'Liên kết hỏng', skillIds: ['skill-khong-co'], topicId: 'topic-khong-co' })],
    }
    const result = mergeData(current, incoming)
    const note = result.data.notes.find((n) => n.id === 'n-x')
    expect(note?.skillIds).toEqual([])
    expect(note?.topicId).toBeNull()
    expect(result.sanitized).toEqual({ removedSkillLinks: 1, clearedTopicRefs: 1, removedCards: 0 })
  })
  it('skill được thay nguyên khối (giữ quy tắc kiểm chứng của bản được chọn)', () => {
    const current = seeded()
    const skill = newSkill({ id: 'sk', name: 'Cũ', updatedAt: '2026-11-01T00:00:00.000Z' })
    const newer = { ...skill, name: 'Mới', updatedAt: '2026-11-02T00:00:00.000Z' }
    const result = mergeData({ ...current, skills: [skill] }, { ...current, skills: [newer] })
    expect(result.data.skills[0].name).toBe('Mới')
  })
  it('sanitizeRefs không đổi gì khi liên kết hợp lệ', () => {
    const data = seeded()
    expect(sanitizeRefs(data).data).toEqual(data)
  })
})

describe('bản nháp trong sessionStorage', () => {
  it('lưu, đọc, xóa; lỗi lưu nháp được báo (không âm thầm bỏ qua)', () => {
    const mem = createMemoryStorage()
    const key = draftKey('notes:abc')
    expect(saveDraft(mem.storage, key, { savedAt: NOW, base: null, value: { title: 'Nháp' } }).ok).toBe(true)
    expect(loadDraft<{ title: string }>(mem.storage, key)?.value.title).toBe('Nháp')
    clearDraft(mem.storage, key)
    expect(loadDraft(mem.storage, key)).toBeNull()
    mem.failSetItem = () => quotaError()
    const failed = saveDraft(mem.storage, key, { savedAt: NOW, base: null, value: {} })
    expect(failed.ok).toBe(false)
    expect(saveDraft(null, key, { savedAt: NOW, base: null, value: {} }).ok).toBe(false)
  })
})
