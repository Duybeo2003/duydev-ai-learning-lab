/** Mẫu ghi chú dựng sẵn — chèn vào thân bài (Markdown). Không có nội dung giả, chỉ là khung tiêu đề. */
export interface NoteTemplate {
  id: 'lesson' | 'summary' | 'lab' | 'bug' | 'journal'
  label: string
  description: string
  body: string
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'lesson',
    label: 'Bài học',
    description: 'Kiến thức, ví dụ, điều đã hiểu, thắc mắc, thực hành, việc tiếp theo.',
    body: [
      '## Nội dung kiến thức',
      '',
      '',
      '## Ví dụ hoặc đoạn mã',
      '',
      '',
      '## Điều tôi đã hiểu',
      '',
      '- ',
      '',
      '## Điều còn thắc mắc',
      '',
      '- ',
      '',
      '## Bài thực hành và kết quả',
      '',
      '',
      '## Việc cần làm tiếp theo',
      '',
      '- ',
    ].join('\n'),
  },
  {
    id: 'summary',
    label: 'Tóm tắt tài liệu',
    description: 'Ý chính, thuật ngữ, câu hỏi ôn tập từ một bài viết hoặc video.',
    body: ['## Ý chính', '', '- ', '', '## Thuật ngữ', '', '- ', '', '## Câu hỏi ôn tập', '', 'Câu hỏi :: Trả lời', '', '## Trích dẫn đáng nhớ', '', '> '].join('\n'),
  },
  {
    id: 'lab',
    label: 'Thực hành / Lab',
    description: 'Mục tiêu, các bước đã làm, kết quả thật, bài học rút ra.',
    body: ['## Mục tiêu', '', '', '## Các bước đã làm', '', '1. ', '', '## Kết quả thật', '', '', '## Bài học rút ra', '', '- '].join('\n'),
  },
  {
    id: 'bug',
    label: 'Lỗi và cách sửa',
    description: 'Triệu chứng, nguyên nhân, cách sửa, cách phòng tránh.',
    body: ['## Triệu chứng', '', '```', '', '```', '', '## Nguyên nhân', '', '', '## Cách sửa', '', '', '## Cách phòng tránh lần sau', '', '- '].join('\n'),
  },
  {
    id: 'journal',
    label: 'Nhật ký ngày',
    description: 'Hôm nay học gì, vướng gì, ngày mai làm gì.',
    body: ['## Hôm nay học gì', '', '- ', '', '## Vướng ở đâu', '', '- ', '', '## Ngày mai', '', '- '].join('\n'),
  },
]
