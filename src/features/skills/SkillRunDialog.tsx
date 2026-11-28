import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { OUTCOME, PLATFORM_SUGGESTIONS, RUN_MODE } from '../../domain/labels'
import { newSkillRun } from '../../domain/factories'
import { stableStringify } from '../../domain/hash'
import type { Outcome, Skill, SkillRunMode, SkillTestRun } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

/**
 * Ghi kết quả một lần thử skill DO NGƯỜI DÙNG thực hiện ở công cụ thật (ứng dụng không chạy skill).
 * Ghi lần thử Đạt không tự đổi trạng thái skill.
 */
export function SkillRunDialog({ skill, run, onClose }: { skill: Skill; run: SkillTestRun | null; onClose: () => void }) {
  const { run: commitRun } = useAppData()
  const toast = useToast()
  const [form, setForm] = useState<SkillTestRun>(() => run ?? newSkillRun(skill))
  // Bản chụp lúc mở hộp thoại: lưu bị từ chối nếu tab khác đã sửa/xóa lần thử này trong lúc đó.
  const [base] = useState<string | null>(() => (run ? stableStringify(run) : null))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const locked = run !== null && skill.status === 'verified' && skill.verifiedRunId === run.id
  const set = <K extends keyof SkillTestRun>(key: K, value: SkillTestRun[K]) => setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    if (!form.actualResult.trim()) {
      setError('Hãy ghi kết quả thực tế của lần thử.')
      return
    }
    setSaving(true)
    setError(null)
    const result = await commitRun(actions.saveSkillRun(skill, { ...form, actualResult: form.actualResult.trim() }, base))
    setSaving(false)
    if (result.ok) {
      toast.success(run ? 'Đã lưu lần thử.' : 'Đã ghi lần thử.')
      onClose()
    } else {
      setError(describeFailure(result.failure))
    }
  }

  const currentLabel = skill.revisions.find((r) => r.id === skill.currentRevisionId)?.label
  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={run ? 'Sửa lần thử' : 'Ghi lần thử skill'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {run ? 'Lưu lần thử' : 'Ghi lần thử'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Ghi lại một lần bạn đã tự thử skill ở công cụ thật (claude.ai, Claude Code…). Ứng dụng không chạy skill và không tự đổi trạng thái kiểm chứng.
        </p>
        {error ? <Alert tone="error">{error}</Alert> : null}
        {locked ? (
          <Alert tone="info">
            Lần thử này đang dùng để kiểm chứng skill, nên không đổi được loại, bản nội dung và kết quả. Hãy đổi trạng thái skill hoặc chọn lần thử khác
            trước.
          </Alert>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ngày thử">
            {(p) => <TextInput id={p.id} type="date" value={form.testedOn} onChange={(e) => set('testedOn', e.target.value)} />}
          </Field>
          <Field label="Bản nội dung đã thử" hint={`Bản hiện tại: ${currentLabel}`}>
            {(p) => (
              <Select id={p.id} aria-describedby={p.describedBy} value={form.revisionId} disabled={locked} onChange={(e) => set('revisionId', e.target.value)}>
                {skill.revisions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} (phiên bản {r.version || 'chưa ghi'}{r.id === skill.currentRevisionId ? ', bản hiện tại' : ''})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Loại lần thử">
            {(p) => (
              <Select id={p.id} value={form.mode} disabled={locked} onChange={(e) => set('mode', e.target.value as SkillRunMode)}>
                {(Object.keys(RUN_MODE) as SkillRunMode[]).map((m) => (
                  <option key={m} value={m}>
                    {RUN_MODE[m].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Đánh giá">
            {(p) => (
              <Select id={p.id} value={form.outcome} disabled={locked} onChange={(e) => set('outcome', e.target.value as Outcome)}>
                {(Object.keys(OUTCOME) as Outcome[]).map((o) => (
                  <option key={o} value={o}>
                    {OUTCOME[o].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Môi trường thử">
            {(p) => (
              <>
                <TextInput id={p.id} list="skill-env-suggestions" value={form.environment} placeholder="Ví dụ: Claude Code" onChange={(e) => set('environment', e.target.value)} />
                <datalist id="skill-env-suggestions">
                  {PLATFORM_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Model">
            {(p) => <TextInput id={p.id} value={form.model} placeholder="Model bạn đã dùng khi thử" onChange={(e) => set('model', e.target.value)} />}
          </Field>
          <Field label="Phiên bản skill (nhãn bạn ghi)">
            {(p) => <TextInput id={p.id} value={form.skillVersion} onChange={(e) => set('skillVersion', e.target.value)} />}
          </Field>
          <Field label="Ví dụ đã dùng">
            {(p) => (
              <Select
                id={p.id}
                value={form.exampleId ?? ''}
                onChange={(e) => {
                  const example = skill.examples.find((x) => x.id === e.target.value)
                  setForm((f) => ({ ...f, exampleId: example?.id ?? null, input: f.input || example?.input || '' }))
                }}
              >
                <option value="">Không dùng ví dụ có sẵn</option>
                {skill.examples.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title || 'Ví dụ chưa đặt tên'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Đầu vào đã dùng">
          {(p) => <TextArea id={p.id} rows={3} value={form.input} onChange={(e) => set('input', e.target.value)} />}
        </Field>
        <Field label="Kết quả thực tế" required hint="Ghi đúng điều đã xảy ra khi bạn thử.">
          {(p) => <TextArea id={p.id} aria-describedby={p.describedBy} rows={4} value={form.actualResult} onChange={(e) => set('actualResult', e.target.value)} />}
        </Field>
        <Field label="Ghi chú">
          {(p) => <TextArea id={p.id} rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  )
}
