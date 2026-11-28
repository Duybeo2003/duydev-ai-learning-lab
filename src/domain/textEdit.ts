/**
 * Phép sửa văn bản cho trình soạn Markdown (hàm thuần, có unit test).
 * Mỗi phép nhận nội dung + vùng chọn, trả về nội dung mới + vùng chọn mới.
 */
export interface TextState {
  value: string
  start: number
  end: number
}

function lineStartOf(value: string, index: number): number {
  return value.lastIndexOf('\n', index - 1) + 1
}

/** Bọc vùng chọn (vd. **đậm**); không chọn gì thì chèn chữ mẫu và chọn chữ mẫu đó. Bọc lại lần nữa thì bỏ bọc. */
export function wrapSelection(state: TextState, before: string, after: string, placeholder: string): TextState {
  const { value, start, end } = state
  const selected = value.slice(start, end)
  // Đã bọc sẵn ngay quanh vùng chọn → bỏ bọc.
  if (selected && value.slice(start - before.length, start) === before && value.slice(end, end + after.length) === after) {
    const next = value.slice(0, start - before.length) + selected + value.slice(end + after.length)
    return { value: next, start: start - before.length, end: end - before.length }
  }
  const text = selected || placeholder
  const next = value.slice(0, start) + before + text + after + value.slice(end)
  return { value: next, start: start + before.length, end: start + before.length + text.length }
}

/** Thêm (hoặc bỏ, nếu mọi dòng đã có) tiền tố đầu dòng cho các dòng trong vùng chọn: "- ", "> ", "## ", "- [ ] ". */
export function toggleLinePrefix(state: TextState, prefix: string): TextState {
  const { value, start, end } = state
  const from = lineStartOf(value, start)
  const toBreak = value.indexOf('\n', end > start && value[end - 1] === '\n' ? end - 1 : end)
  const to = toBreak === -1 ? value.length : toBreak
  const lines = value.slice(from, to).split('\n')
  const all = lines.every((l) => l.startsWith(prefix))
  const changed = lines.map((l) => (all ? l.slice(prefix.length) : l.startsWith(prefix) ? l : prefix + l))
  const block = changed.join('\n')
  const delta = block.length - (to - from)
  const firstDelta = all ? -prefix.length : lines[0].startsWith(prefix) ? 0 : prefix.length
  return {
    value: value.slice(0, from) + block + value.slice(to),
    start: Math.max(from, start + firstDelta),
    end: Math.max(from, end + delta),
  }
}

/** Chèn một khối (bảng, khối code…) ở dòng riêng; con trỏ đặt tại `cursorOffset` trong khối (mặc định cuối khối). */
export function insertBlock(state: TextState, block: string, cursorOffset = block.length): TextState {
  const { value, start, end } = state
  const before = value.slice(0, start)
  const after = value.slice(end)
  const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const trail = after === '' || after.startsWith('\n') ? '' : '\n'
  const next = before + lead + block + trail + after
  const caret = before.length + lead.length + cursorOffset
  return { value: next, start: caret, end: caret }
}

const LIST_ITEM = /^(\s*)(- \[[ xX]\] |[-*+] |(\d+)\. )(.*)$/

/**
 * Enter trong danh sách: tạo mục mới cùng kiểu (checklist mới luôn chưa tick, số thứ tự tăng);
 * Enter trên mục trống thì bỏ ký hiệu (thoát danh sách). Không phải danh sách → null (để trình duyệt xử lý).
 */
export function continueList(state: TextState): TextState | null {
  const { value, start, end } = state
  if (start !== end) return null
  const from = lineStartOf(value, start)
  const line = value.slice(from, start)
  const match = LIST_ITEM.exec(line)
  if (!match) return null
  const [, indent, marker, num, rest] = match
  if (rest.trim() === '' && value.slice(start, value.indexOf('\n', start) === -1 ? value.length : value.indexOf('\n', start)).trim() === '') {
    // Mục trống → thoát danh sách.
    const next = value.slice(0, from) + value.slice(start)
    return { value: next, start: from, end: from }
  }
  const nextMarker = marker.startsWith('- [') ? '- [ ] ' : num ? `${Number(num) + 1}. ` : marker
  const insert = `\n${indent}${nextMarker}`
  return { value: value.slice(0, start) + insert + value.slice(end), start: start + insert.length, end: start + insert.length }
}

export type Trigger = { kind: 'slash' | 'link'; start: number; query: string }

/**
 * Tìm "lệnh đang gõ" ngay trước con trỏ:
 * - "/từ-khóa" ở đầu dòng (chỉ có khoảng trắng phía trước) → menu chèn nhanh;
 * - "[[từ khóa" chưa đóng → chọn ghi chú để liên kết.
 */
export function findTrigger(value: string, caret: number): Trigger | null {
  const from = lineStartOf(value, caret)
  const line = value.slice(from, caret)
  const link = line.lastIndexOf('[[')
  if (link !== -1 && !line.slice(link).includes(']]')) {
    const query = line.slice(link + 2)
    if (query.length <= 60) return { kind: 'link', start: from + link, query }
  }
  const slash = /^(\s*)\/([^\s/]{0,20})$/.exec(line)
  if (slash) return { kind: 'slash', start: from + slash[1].length, query: slash[2] }
  return null
}

/** Thay "lệnh đang gõ" (từ trigger.start tới con trỏ) bằng nội dung chọn; con trỏ đặt tại `cursorOffset` trong nội dung. */
export function applyCompletion(state: TextState, trigger: Trigger, text: string, cursorOffset = text.length): TextState {
  const caret = state.start
  const next = state.value.slice(0, trigger.start) + text + state.value.slice(caret)
  const pos = trigger.start + cursorOffset
  return { value: next, start: pos, end: pos }
}

/** Số từ (tách theo khoảng trắng, bỏ ký hiệu Markdown đứng riêng). */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter((w) => w && !/^[#>*\-+|`=_~]+$/.test(w)).length
}

/** Liên kết Markdown tới một ghi chú — link nội bộ chuẩn, đi qua bộ lọc URL hiện có; đổi tên ghi chú không làm gãy link. */
export function noteLink(title: string, id: string): string {
  const safeTitle = title.replace(/[[\]\n]/g, ' ').trim() || 'Ghi chú'
  return `[${safeTitle}](#/notes/${id})`
}
