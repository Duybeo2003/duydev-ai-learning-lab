/** Lỗi nghiệp vụ: thao tác không hợp lệ với dữ liệu hiện tại (reducer ném ra, commit chuyển thành thông báo). */
export class DomainError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DomainError'
  }
}
