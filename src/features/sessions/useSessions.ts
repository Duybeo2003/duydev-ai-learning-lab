import { useEffect, useState } from 'react'
import { useToast } from '../../components/ui/Toast'
import { formatMinutes, runningSession } from '../../domain/sessions'
import type { ID } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

/** Thời điểm hiện tại, cập nhật mỗi `intervalMs` khi active (đồng hồ phiên học). */
export function useNow(active: boolean, intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [active, intervalMs])
  return now
}

/**
 * Bắt đầu / dừng phiên học. Phiên đang chạy được lưu qua commit() nên tải lại trang không mất,
 * tab khác cũng thấy. Giao diện chỉ đổi sau khi ghi thành công.
 */
export function useSessionControls() {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const running = runningSession(data.sessions)
  const topicTitle = (id: ID | null) => (id ? (data.topics.find((t) => t.id === id)?.title ?? null) : null)

  async function start(topicId: ID | null) {
    if (busy) return
    setBusy(true)
    const result = await run(actions.startSession(topicId))
    setBusy(false)
    const title = topicTitle(topicId)
    if (result.ok) toast.success(title ? `Đã bắt đầu phiên học: ${title}.` : 'Đã bắt đầu phiên học.')
    else toast.error(describeFailure(result.failure))
  }

  async function stop() {
    if (!running || busy) return
    setBusy(true)
    const action = actions.stopSession(running, topicTitle(running.topicId))
    const result = await run(action)
    setBusy(false)
    if (!result.ok) {
      toast.error(describeFailure(result.failure))
      return
    }
    const minutes = action.type === 'session/stop' ? action.minutes : 0
    toast.success(minutes > 0 ? `Đã ghi ${formatMinutes(minutes)} học.` : 'Đã dừng phiên học (dưới 1 phút nên không tính vào thống kê).')
  }

  return { running, runningTopicTitle: running ? topicTitle(running.topicId) : null, start, stop, busy, writable }
}
