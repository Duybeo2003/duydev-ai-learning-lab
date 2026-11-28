import { useMemo } from 'react'
import { dueCards, dueNotes, nextDueDate } from '../../domain/review'
import { useAppData } from '../../state/AppDataProvider'
import { useToday } from '../shared/useToday'

/** Số thẻ và ghi chú đến hạn ôn hôm nay (chỉ dữ liệu thật), cùng ngày ôn kế tiếp. */
export function useDueCounts() {
  const { data } = useAppData()
  const today = useToday()
  return useMemo(() => ({ cards: dueCards(data, today).length, notes: dueNotes(data, today).length, next: nextDueDate(data, today) }), [data, today])
}
