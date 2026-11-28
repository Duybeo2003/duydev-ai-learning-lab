import { describe, expect, it } from 'vitest'
import { parseHash } from './hashRouter'

describe('parseHash', () => {
  it('nhận đúng các trang chính và trang chi tiết', () => {
    expect(parseHash('#/')).toMatchObject({ name: 'page', page: 'today' })
    expect(parseHash('#/skills')).toMatchObject({ name: 'page', page: 'skills' })
    expect(parseHash('#/trash')).toMatchObject({ name: 'page', page: 'trash' })
    // Đường dẫn cũ của trang chính một cuộn vẫn mở được.
    expect(parseHash('#/overview')).toMatchObject({ name: 'page', page: 'today' })
    expect(parseHash('#/constructor')).toMatchObject({ name: 'not-found' })
    expect(parseHash('#/notes/abc/edit')).toEqual({ name: 'note-edit', id: 'abc' })
    expect(parseHash('#/workflows/new')).toEqual({ name: 'workflow-new' })
  })
  it('mã % không hợp lệ trong đường dẫn: trả về "không tìm thấy", không ném lỗi', () => {
    expect(() => parseHash('#/notes/%E0%A4%A')).not.toThrow()
    expect(parseHash('#/notes/%E0%A4%A')).toMatchObject({ name: 'not-found' })
    expect(parseHash('#/%')).toMatchObject({ name: 'not-found' })
  })
})
