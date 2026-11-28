import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import MarkdownViewImpl from './MarkdownViewImpl'
import { composeCaptureContent } from '../../features/capture/CapturePage'

const render = (text: string) => renderToStaticMarkup(<MarkdownViewImpl text={text} />)

describe('Markdown an toàn (mục 7b)', () => {
  it('HTML thô không thành phần tử trang, chỉ hiện thành chữ', () => {
    const html = render('Xin chào <img src=x onerror="alert(1)"> và <script>alert(2)</script>')
    expect(html).not.toMatch(/<img/i)
    expect(html).not.toMatch(/<script/i)
    expect(html).toContain('&lt;img')
  })
  it('link javascript: thành chữ, link http(s) mở tab mới an toàn', () => {
    const html = render('[bấm](javascript:alert(1)) và [MDN](https://developer.mozilla.org/)')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('title="Liên kết không an toàn đã bị chặn"')
    expect(html).toMatch(/<a href="https:\/\/developer\.mozilla\.org\/" target="_blank" rel="noopener noreferrer">MDN<\/a>/)
  })
  it('ảnh bên ngoài không tạo thẻ <img> (không tải tự động), chỉ hiện link', () => {
    const html = render('![pixel](https://tracker.example/p.png)')
    expect(html).not.toMatch(/<img/i)
    expect(html).toContain('Ảnh bên ngoài không được tự tải')
    expect(html).toContain('href="https://tracker.example/p.png"')
  })
  it('ảnh data:image hợp lệ được hiển thị', () => {
    const html = render('![logo](data:image/png;base64,iVBORw0KGgo=)')
    expect(html).toMatch(/<img src="data:image\/png;base64,iVBORw0KGgo="/)
  })
  it('khối code được tô màu và có nút sao chép', () => {
    const html = render('```bash\ncurl -i https://example.com\n```')
    expect(html).toContain('hljs')
    expect(html).toContain('Sao chép')
  })
})

describe('ghép nội dung "Ghi bài từ tài liệu"', () => {
  it('tạo các phần Tóm tắt, Thuật ngữ, Câu hỏi ôn tập; trích tài liệu gốc chỉ khi chọn', () => {
    const content = composeCaptureContent({
      summary: '- Webhook gửi HTTP POST khi có sự kiện',
      terms: 'webhook: cơ chế gọi ngược\npayload',
      questions: '1. Webhook khác polling thế nào?\nBên nhận trả về gì?',
      document: 'Tài liệu gốc',
      includeOriginal: false,
    })
    expect(content).toContain('## Tóm tắt')
    expect(content).toContain('- **webhook**: cơ chế gọi ngược')
    expect(content).toContain('- payload')
    expect(content).toContain('1. Webhook khác polling thế nào?\n2. Bên nhận trả về gì?')
    expect(content).not.toContain('Tài liệu gốc')
    expect(composeCaptureContent({ summary: '', terms: '', questions: '', document: 'Gốc', includeOriginal: true })).toContain('> Gốc')
  })
})
