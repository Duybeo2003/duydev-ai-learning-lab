import { useMemo, useState } from 'react'
import { alive } from '../../domain/trash'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { inputClass } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { normalizeVi } from '../../domain/search'
import type { ID, Skill } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

/** Liên kết bài học với skill từ phía trang skill (liên kết vẫn lưu ở bài học: note.skillIds). */
export function LinkNotesDialog({ skill, onClose }: { skill: Skill; onClose: () => void }) {
  const { data, run } = useAppData()
  const toast = useToast()
  const [selected, setSelected] = useState<Set<ID>>(() => new Set(data.notes.filter((n) => n.skillIds.includes(skill.id)).map((n) => n.id)))
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const notes = useMemo(() => {
    const term = normalizeVi(q.trim())
    return alive(data.notes).filter((n) => !term || normalizeVi(n.title).includes(term))
  }, [data.notes, q])

  async function save() {
    const result = await run(actions.setLinkedNotes(skill, [...selected]))
    if (result.ok) {
      toast.success('Đã lưu liên kết bài học.')
      onClose()
    } else {
      setError(describeFailure(result.failure))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Liên kết bài học với "${skill.name}"`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" onClick={save}>
            Lưu liên kết
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <input type="search" aria-label="Tìm bài học" placeholder="Tìm bài học…" value={q} onChange={(e) => setQ(e.target.value)} className={inputClass} />
        {alive(data.notes).length === 0 ? (
          <p className="text-sm text-muted">Chưa có bài học nào để liên kết.</p>
        ) : (
          <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-md border border-line">
            {notes.map((n) => (
              <li key={n.id}>
                <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-paper">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-[var(--color-accent)]"
                    checked={selected.has(n.id)}
                    onChange={(e) =>
                      setSelected((s) => {
                        const next = new Set(s)
                        if (e.target.checked) next.add(n.id)
                        else next.delete(n.id)
                        return next
                      })
                    }
                  />
                  <span className="break-anywhere">
                    {n.title}
                    {n.isSample ? <span className="text-sm text-muted"> (ví dụ minh họa)</span> : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted">Đã chọn {selected.size} bài học.</p>
      </div>
    </Dialog>
  )
}
