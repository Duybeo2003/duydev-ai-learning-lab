/**
 * Lớp AI — MVP CHƯA KẾT NỐI AI. Không có request mạng nào được tạo từ đây.
 *
 * Khi triển khai AI thật (xem README, mục "Bước tiếp theo"): đặt việc gọi dịch vụ và API key ở SERVER,
 * frontend chỉ gọi các endpoint của server (GET /api/ai/status, POST /api/ai/summarize, POST /api/ai/study-aids)
 * khi người dùng bấm nút; kết quả AI luôn là "đề xuất" cần người dùng kiểm tra trước khi lưu.
 */
export interface AiStatus {
  connected: boolean
  label: string
  detail: string
}

export interface StudyAids {
  terms: Array<{ term: string; definition: string }>
  questions: string[]
}

export interface LearningAi {
  summarize(text: string): Promise<string>
  extractStudyAids(text: string, summary: string): Promise<StudyAids>
}

export const AI_STATUS: AiStatus = {
  connected: false,
  label: 'Chưa kết nối AI',
  detail: 'Ứng dụng không gọi dịch vụ AI nào và không tạo kết quả AI giả. Các bước AI cần bạn tự viết.',
}

/** MVP: luôn trả về null (chưa có server AI). */
export function getLearningAi(): LearningAi | null {
  return null
}
