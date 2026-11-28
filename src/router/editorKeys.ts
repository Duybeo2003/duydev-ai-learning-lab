/**
 * Khóa (key) React của trình soạn ghi chú.
 * Ghi chú MỚI được tạo ở lần tự lưu đầu thì URL đổi sang #/notes/<id>/edit nhưng vẫn giữ nguyên trình soạn đang mở
 * (cùng key) — không mount lại nên không mất chữ đang gõ, không mất vị trí con trỏ.
 */
let sequence = 0
let adopted: { id: string; key: string } | null = null

/** Key mới cho mỗi lần mở trang "Ghi chú mới". */
export function nextNewNoteKey(): string {
  sequence += 1
  return `new:${sequence}`
}

/** Trình soạn có key `key` vừa tạo ghi chú `id` bằng tự lưu. */
export function adoptNewNote(id: string, key: string): void {
  adopted = { id, key }
}

/** Key cho trang sửa ghi chú `id`: nếu chính trình soạn "Ghi chú mới" đang mở vừa tạo ra nó thì dùng lại key đó. */
export function editNoteKey(id: string): string {
  return adopted?.id === id ? adopted.key : `edit:${id}`
}
