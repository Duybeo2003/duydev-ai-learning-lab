import { describe, expect, it } from 'vitest'
import { contentHash, stableStringify } from './hash'
import { classifyImageSrc, markdownUrlTransform, toSafeHref } from './safeUrl'
import { collectTags, filterNotes, filterSkills, filterWorkflows, normalizeVi, EMPTY_NOTE_FILTERS } from './search'
import { computeOverview, currentTopic, latestNoteForTopic, progressRatio, recentActivity } from './stats'
import { createInitialData, missingSuggestedTopics, SUGGESTED_TOPICS } from './seed'
import { newNote, newSkill, newStep, newTopic, newWorkflow, parseCommaList, todayLocal } from './factories'
import { identifierWarnings } from './skillRules'
import { AppDataSchema } from '../storage/schema'
import type { AppData } from './types'

const NOW = '2026-11-25T08:00:00.000Z'
let counter = 0
const makeId = () => `id-${++counter}`

function seeded(): AppData {
  counter = 0
  return createInitialData(NOW, '2026-11-25', makeId)
}

describe('hash và bản chụp', () => {
  it('chỉ đổi ký tự xuống dòng/khoảng trắng cuối dòng thì hash không đổi', () => {
    expect(contentHash('a\r\nb  \n')).toBe(contentHash('a\nb'))
  })
  it('đổi nội dung thì hash đổi', () => {
    expect(contentHash('Bước 1')).not.toBe(contentHash('Bước 2'))
  })
  it('stableStringify không phụ thuộc thứ tự khóa và bỏ giá trị undefined', () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: undefined } })).toBe(stableStringify({ a: { d: 2 }, b: 1 }))
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: 2 }))
  })
})

describe('lọc URL (mục 7b)', () => {
  it('chỉ cho http, https, mailto và # ', () => {
    expect(toSafeHref('https://example.com/a')).toBe('https://example.com/a')
    expect(toSafeHref('mailto:a@b.c')).toBe('mailto:a@b.c')
    expect(toSafeHref('#/notes/1')).toBe('#/notes/1')
    expect(toSafeHref('javascript:alert(1)')).toBeNull()
    expect(toSafeHref(' java\tscript:alert(1)')).toBeNull()
    expect(toSafeHref('data:text/html,<b>x</b>')).toBeNull()
    expect(toSafeHref('/relative/path')).toBeNull()
  })
  it('ảnh ngoài không được tải: chỉ data:image hợp lệ mới hiển thị', () => {
    expect(classifyImageSrc('https://evil.example/pixel.png').kind).toBe('external')
    expect(classifyImageSrc('data:image/png;base64,iVBORw0KGgo=').kind).toBe('data')
    expect(classifyImageSrc('data:image/svg+xml;base64,PHN2Zz4=').kind).toBe('blocked')
    expect(classifyImageSrc('javascript:alert(1)').kind).toBe('blocked')
  })
  it('urlTransform của Markdown chặn link nguy hiểm', () => {
    expect(markdownUrlTransform('javascript:alert(1)', 'href')).toBe('')
    expect(markdownUrlTransform('https://a.b/', 'href')).toBe('https://a.b/')
    expect(markdownUrlTransform('https://a.b/c.png', 'cite')).toBe('')
  })
})

describe('tìm kiếm và bộ lọc', () => {
  const notes = [
    newNote({ id: 'n1', title: 'Học HTTP', tags: ['API'], topicId: 't1', status: 'review', studyDate: '2026-11-01' }),
    newNote({ id: 'n2', title: 'Webhook', body: 'Đường dẫn nhận sự kiện', tags: ['api', 'webhook'], studyDate: '2026-11-03' }),
    newNote({ id: 'n3', title: 'JSON', pinned: true, status: 'understood', studyDate: '2026-10-01', topicId: 't1' }),
  ]
  it('bỏ dấu tiếng Việt', () => {
    expect(normalizeVi('Đường Học')).toBe('duong hoc')
  })
  it('tìm có dấu và không dấu, trong tiêu đề và nội dung', () => {
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, q: 'hoc' }).map((n) => n.id)).toEqual(['n1'])
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, q: 'đường' }).map((n) => n.id)).toEqual(['n2'])
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, q: 'duong su kien' }).map((n) => n.id)).toEqual(['n2'])
  })
  it('lọc theo chủ đề, chưa phân loại, thẻ (không phân biệt hoa thường), trạng thái, ghim', () => {
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, topicId: 't1' }).map((n) => n.id)).toEqual(['n3', 'n1'])
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, topicId: 'none' }).map((n) => n.id)).toEqual(['n2'])
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, tag: 'api' }).map((n) => n.id)).toEqual(['n2', 'n1'])
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, status: 'review' }).map((n) => n.id)).toEqual(['n1'])
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTERS, pinnedOnly: true }).map((n) => n.id)).toEqual(['n3'])
  })
  it('bài ghim lên đầu, sau đó theo ngày học mới nhất', () => {
    expect(filterNotes(notes, EMPTY_NOTE_FILTERS).map((n) => n.id)).toEqual(['n3', 'n2', 'n1'])
  })
  it('gộp thẻ không phân biệt hoa thường', () => {
    expect(collectTags(notes)).toEqual([
      { tag: 'API', count: 2 },
      { tag: 'webhook', count: 1 },
    ])
  })
  it('lọc skill theo từ khóa, trạng thái, nền tảng, chủ đề', () => {
    const skills = [
      newSkill({ id: 's1', name: 'Tóm tắt tài liệu', platforms: ['Claude Code'], status: 'drafting', topicId: 't1' }),
      newSkill({ id: 's2', name: 'Review code', platforms: ['claude.ai'], status: 'idea' }),
    ]
    expect(filterSkills(skills, { q: 'tom tat', status: '', platform: '', topicId: '' }).map((s) => s.id)).toEqual(['s1'])
    expect(filterSkills(skills, { q: '', status: 'idea', platform: '', topicId: '' }).map((s) => s.id)).toEqual(['s2'])
    expect(filterSkills(skills, { q: '', status: '', platform: 'claude code', topicId: '' }).map((s) => s.id)).toEqual(['s1'])
    expect(filterSkills(skills, { q: '', status: '', platform: '', topicId: 'none' }).map((s) => s.id)).toEqual(['s2'])
  })
  it('lọc workflow theo trạng thái và nội dung bước', () => {
    const wfs = [
      newWorkflow({ id: 'w1', name: 'A', status: 'active', steps: [{ ...newStep('ai'), title: 'Tóm tắt', prompt: 'prompt đặc biệt' }] }),
      newWorkflow({ id: 'w2', name: 'B', status: 'idea' }),
    ]
    expect(filterWorkflows(wfs, { q: 'dac biet', status: '' }).map((w) => w.id)).toEqual(['w1'])
    expect(filterWorkflows(wfs, { q: '', status: 'idea' }).map((w) => w.id)).toEqual(['w2'])
  })
})

describe('số liệu tổng quan (chỉ dữ liệu thật)', () => {
  it('dữ liệu khởi đầu: 0 bài, 0/12 chủ đề, 0 skill, 0 workflow — mục minh họa không được tính', () => {
    const data = seeded()
    const stats = computeOverview(data)
    expect(stats).toMatchObject({ notesCount: 0, topicsDone: 0, topicsTotal: 12, skillsVerified: 0, skillsTotal: 0, workflowsTestedOk: 0 })
    expect(data.notes.filter((n) => n.isSample)).toHaveLength(1)
    expect(data.skills.filter((s) => s.isSample)).toHaveLength(1)
    expect(data.workflows.filter((w) => w.isSample)).toHaveLength(1)
  })
  it('mẫu số tiến độ = tổng chủ đề hiện có; 0 chủ đề không chia cho 0', () => {
    const data = seeded()
    const more = { ...data, topics: [...data.topics, newTopic({ title: 'Mới' })] }
    expect(computeOverview(more).topicsTotal).toBe(13)
    const fewer = { ...data, topics: data.topics.slice(2) }
    expect(computeOverview(fewer).topicsTotal).toBe(10)
    expect(progressRatio(0, 0)).toBeNull()
    expect(progressRatio(1, 4)).toBe(0.25)
  })
  it('workflow thật có lần chạy Thành công mới được tính; mẫu không tính', () => {
    const data = seeded()
    const run = { id: 'r', ranOn: '2026-11-25', environment: 'n8n', input: '', result: '', outcome: 'success' as const, notes: '' }
    const real = newWorkflow({ name: 'Thật', testRuns: [run] })
    const failedOnly = newWorkflow({ name: 'Lỗi', testRuns: [{ ...run, id: 'r2', outcome: 'failed' }] })
    const sample = { ...data.workflows[0], testRuns: [run] }
    const stats = computeOverview({ ...data, workflows: [sample, real, failedOnly] })
    expect(stats.workflowsTestedOk).toBe(1)
    expect(stats.workflowsTotal).toBe(2)
  })
  it('chủ đề hiện tại là chủ đề Đang học đầu tiên theo thứ tự; bài gần nhất bỏ qua bài mẫu', () => {
    const data = seeded()
    const topics = data.topics.map((t, i) => (i === 3 || i === 5 ? { ...t, status: 'in_progress' as const } : t))
    expect(currentTopic(topics)?.id).toBe(topics[3].id)
    const topicId = topics[3].id
    const notes = [
      newNote({ title: 'cũ', topicId, updatedAt: '2026-11-01T00:00:00.000Z' }),
      newNote({ title: 'mới', topicId, updatedAt: '2026-11-20T00:00:00.000Z' }),
      newNote({ title: 'mẫu', topicId, isSample: true, updatedAt: '2026-11-24T00:00:00.000Z' }),
    ]
    expect(latestNoteForTopic(notes, topicId)?.title).toBe('mới')
  })
  it('hoạt động gần đây sắp xếp mới nhất trước', () => {
    const list = recentActivity([
      { id: 'a', at: '2026-11-01T00:00:00.000Z', kind: 'note_created', title: 'A' },
      { id: 'b', at: '2026-11-05T00:00:00.000Z', kind: 'note_created', title: 'B' },
    ])
    expect(list.map((a) => a.id)).toEqual(['b', 'a'])
  })
})

describe('dữ liệu khởi đầu', () => {
  it('hợp lệ theo schema v2, có đủ 5 chủ đề Claude Skills ở trạng thái Chưa bắt đầu kèm tài liệu', () => {
    const data = seeded()
    expect(AppDataSchema.safeParse(data).success).toBe(true)
    const skillsTopics = data.topics.slice(6, 11)
    expect(skillsTopics.map((t) => t.title)).toEqual([
      'Claude Skills là gì và khi nào cần sử dụng',
      'Phân biệt Prompt, Skill, MCP và Workflow',
      'Cấu trúc và cách viết một skill',
      'Cách thử nghiệm, đánh giá và cải tiến skill',
      'Áp dụng skill vào công việc thực tế và AI Automation',
    ])
    for (const t of skillsTopics) {
      expect(t.status).toBe('not_started')
      expect(t.resources.length).toBeGreaterThan(0)
      expect(t.resources.every((r) => r.startsWith('https://'))).toBe(true)
    }
    expect(data.topics.every((t) => t.status === 'not_started')).toBe(true)
    expect(data.topics.at(-1)?.title).toBe('Dự án thực hành phục vụ công việc cá nhân')
  })
  it('skill mẫu: tên định danh hợp lệ, description trong SKILL.md ≤ 200 ký tự, 0 lần thử, chưa kiểm chứng', () => {
    const skill = seeded().skills[0]
    expect(identifierWarnings(skill.identifier)).toEqual([])
    const description = /^description: (.*)$/m.exec(skill.instructions)?.[1] ?? ''
    expect(description.length).toBeGreaterThan(0)
    expect(description.length).toBeLessThanOrEqual(200)
    expect(skill.testRuns).toHaveLength(0)
    expect(skill.status).toBe('drafting')
  })
  it('workflow mẫu: bước AI tham chiếu skill mẫu, 0 lần chạy', () => {
    const data = seeded()
    const wf = data.workflows[0]
    expect(wf.testRuns).toHaveLength(0)
    expect(wf.steps.filter((s) => s.skillIds.includes(data.skills[0].id))).toHaveLength(2)
  })
  it('thêm chủ đề gợi ý còn thiếu so tên không phân biệt dấu', () => {
    const data = seeded()
    expect(missingSuggestedTopics(data.topics)).toHaveLength(0)
    const without = data.topics.filter((t) => !t.title.startsWith('Claude Skills'))
    expect(missingSuggestedTopics(without).map((s) => s.title)).toEqual([SUGGESTED_TOPICS[6].title])
  })
})

describe('tiện ích', () => {
  it('tên định danh: cảnh báo theo quy tắc chính thức', () => {
    expect(identifierWarnings('processing-pdfs')).toEqual([])
    expect(identifierWarnings('Xử lý PDF').length).toBeGreaterThan(0)
    expect(identifierWarnings('claude-helper').join(' ')).toContain('claude')
    expect(identifierWarnings('a--b').length).toBeGreaterThan(0)
    expect(identifierWarnings('x'.repeat(65)).join(' ')).toContain('64')
  })
  it('danh sách phân cách dấu phẩy bỏ trùng không phân biệt hoa thường', () => {
    expect(parseCommaList('API, api, Webhook ,  ')).toEqual(['API', 'Webhook'])
  })
  it('ngày địa phương có dạng YYYY-MM-DD', () => {
    expect(todayLocal(new Date(2026, 10, 25, 23, 30))).toBe('2026-11-25')
  })
})
