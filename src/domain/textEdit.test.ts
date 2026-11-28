import { describe, expect, it } from 'vitest'
import { newNote } from './factories'
import { backlinks, linkedNoteIds } from './links'
import { applyCompletion, continueList, findTrigger, insertBlock, noteLink, toggleLinePrefix, wordCount, wrapSelection, type TextState } from './textEdit'

const at = (value: string, start: number, end = start): TextState => ({ value, start, end })

describe('phép sửa văn bản của trình soạn', () => {
  it('bọc vùng chọn, bọc lại thì bỏ bọc; không chọn gì thì chèn chữ mẫu và chọn nó', () => {
    const bold = wrapSelection(at('học AI', 0, 3), '**', '**', 'chữ đậm')
    expect(bold).toEqual({ value: '**học** AI', start: 2, end: 5 })
    expect(wrapSelection(bold, '**', '**', 'chữ đậm')).toEqual({ value: 'học AI', start: 0, end: 3 })
    expect(wrapSelection(at('a ', 2), '`', '`', 'code')).toEqual({ value: 'a `code`', start: 3, end: 7 })
  })
  it('tiền tố đầu dòng cho nhiều dòng; mọi dòng đã có thì bỏ', () => {
    const list = toggleLinePrefix(at('một\nhai\nba', 0, 7), '- ')
    expect(list.value).toBe('- một\n- hai\nba')
    expect(toggleLinePrefix({ ...list, start: 0, end: 11 }, '- ').value).toBe('một\nhai\nba')
    expect(toggleLinePrefix(at('Tiêu đề', 3), '## ').value).toBe('## Tiêu đề')
  })
  it('chèn khối ở dòng riêng, con trỏ đặt đúng chỗ', () => {
    const r = insertBlock(at('Đoạn văn', 8), '```\n\n```', 4)
    expect(r.value).toBe('Đoạn văn\n\n```\n\n```')
    expect(r.start).toBe('Đoạn văn\n\n```\n'.length)
  })
  it('Enter trong danh sách: mục mới cùng kiểu, số tăng, checklist mới chưa tick; mục trống thì thoát', () => {
    expect(continueList(at('- một', 5))?.value).toBe('- một\n- ')
    expect(continueList(at('1. một', 6))?.value).toBe('1. một\n2. ')
    expect(continueList(at('- [x] xong', 10))?.value).toBe('- [x] xong\n- [ ] ')
    expect(continueList(at('- một\n- ', 8))?.value).toBe('- một\n')
    expect(continueList(at('văn bản', 7))).toBeNull()
  })
  it('nhận diện "/lệnh" ở đầu dòng và "[[tìm" chưa đóng', () => {
    expect(findTrigger('Dòng 1\n/bang', 12)).toEqual({ kind: 'slash', start: 7, query: 'bang' })
    expect(findTrigger('a /x', 4)).toBeNull()
    expect(findTrigger('Xem [[webh', 10)).toEqual({ kind: 'link', start: 4, query: 'webh' })
    expect(findTrigger('Xem [[a]] tiếp', 14)).toBeNull()
  })
  it('thay lệnh đang gõ bằng nội dung chọn', () => {
    const value = 'Xem [[webh'
    const trigger = findTrigger(value, value.length)!
    expect(applyCompletion(at(value, value.length), trigger, noteLink('Webhook', 'n1')).value).toBe('Xem [Webhook](#/notes/n1)')
  })
  it('đếm từ bỏ ký hiệu Markdown đứng riêng', () => {
    expect(wordCount('## Tiêu đề\n\n- một hai\n---')).toBe(4)
  })
})

describe('liên kết giữa các ghi chú', () => {
  it('đọc id từ link #/notes/<id>; backlinks bỏ chính nó và ghi chú trong thùng rác', () => {
    expect(linkedNoteIds('Xem [A](#/notes/a1) và [B](#/notes/b2), lại [A](#/notes/a1)')).toEqual(['a1', 'b2'])
    const target = newNote({ id: 't', title: 'Đích' })
    const from = newNote({ id: 'f', title: 'Nguồn', body: 'Xem [Đích](#/notes/t)' })
    const trashed = newNote({ id: 'x', title: 'Đã xóa', body: '[Đích](#/notes/t)', deletedAt: '2026-11-27T00:00:00.000Z' })
    const self = { ...target, body: '[Đích](#/notes/t)' }
    expect(backlinks([self, from, trashed], 't').map((n) => n.id)).toEqual(['f'])
  })
})

describe('xuất Markdown', () => {
  it('ghi chú → .md có frontmatter an toàn, thân bài nguyên văn; tên file bỏ dấu', async () => {
    const { noteToMarkdown, noteFileName, notesToFiles } = await import('./exportMd')
    const note = newNote({ id: 'abcdef123456', title: 'Học "HTTP" cơ bản', body: '## Mục\n\n```js\nx\n```', tags: ['api'], studyDate: '2026-11-27' })
    const md = noteToMarkdown(note, null)
    expect(md).toContain('title: "Học \\"HTTP\\" cơ bản"')
    expect(md).toContain('tags: ["api"]')
    expect(md.endsWith('## Mục\n\n```js\nx\n```\n')).toBe(true)
    expect(noteFileName(note)).toBe('hoc-http-co-ban.md')
    const twin = { ...note, id: 'zzzzzzzz9999' }
    const trashed = { ...note, id: 'trash', deletedAt: '2026-11-27T00:00:00.000Z' }
    const files = notesToFiles([note, twin, trashed], [])
    expect(Object.keys(files)).toEqual(['chua-phan-loai/hoc-http-co-ban.md', 'chua-phan-loai/hoc-http-co-ban-zzzzzzzz.md'])
  })
})
