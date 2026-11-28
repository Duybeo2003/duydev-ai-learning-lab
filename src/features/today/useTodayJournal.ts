import { useState } from 'react'
import { useToast } from '../../components/ui/Toast'
import { nowIso, todayLocal } from '../../domain/factories'
import { journalFor, newJournal } from '../../domain/journal'
import { navigate } from '../../router/hashRouter'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { useToday } from '../shared/useToday'

/** Mở nhật ký hôm nay; chưa có thì tạo (chỉ khi người dùng bấm) rồi mở trình soạn. */
export function useTodayJournal() {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const shownDay = useToday()
  const existing = journalFor(data.notes, shownDay)

  async function open() {
    // Tính ngày lúc bấm (tab có thể mở qua nửa đêm).
    const today = todayLocal()
    const found = journalFor(data.notes, today)
    if (found) {
      navigate(`#/notes/${found.id}`)
      return
    }
    if (busy || !writable) return
    setBusy(true)
    const note = newJournal(today, nowIso())
    const result = await run(actions.createNote(note))
    setBusy(false)
    if (result.ok) {
      toast.success('Đã tạo nhật ký hôm nay.')
      navigate(`#/notes/${note.id}/edit`)
      return
    }
    // Ví dụ tab khác vừa tạo nhật ký cùng ngày: báo lỗi; dữ liệu mới về thì nút đổi thành "Mở nhật ký hôm nay".
    toast.error(describeFailure(result.failure))
  }

  return { existing, open, busy, writable }
}
