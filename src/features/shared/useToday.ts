import { useEffect, useState } from 'react'
import { todayLocal } from '../../domain/factories'
import type { LocalDate } from '../../domain/types'

/**
 * Ngày hôm nay (giờ địa phương), tự cập nhật khi qua nửa đêm hoặc khi quay lại tab —
 * tab mở qua đêm không dùng nhầm ngày hôm qua cho nhật ký, hàng ôn và thống kê.
 */
export function useToday(): LocalDate {
  const [today, setToday] = useState(todayLocal)
  useEffect(() => {
    let timer = 0
    const check = () => setToday((prev) => {
      const now = todayLocal()
      return now === prev ? prev : now
    })
    const schedule = () => {
      const now = new Date()
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5)
      timer = window.setTimeout(() => {
        check()
        schedule()
      }, next.getTime() - now.getTime())
    }
    schedule()
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
    }
  }, [])
  return today
}
